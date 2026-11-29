import { describe, it, expect } from 'vitest';
import {
  PENALTY_MS,
  createIdleState,
  gameTimeMs,
  possessionReducer,
  type PossessionEvent,
  type PossessionGameState,
} from '../../src/logic/possession-game';
import { LEVEL_SETTINGS, type Level } from '../../src/logic/possession-levels';
import { pickRiddles, pickReplacement, type SeenLists } from '../../src/logic/possession-pick';
import { firstLetterHint, patternHint } from '../../src/logic/possession-hints';

const EMPTY: SeenLists = { easy: [], medium: [], hard: [] };

function run(level: Level, events: PossessionEvent[], from?: PossessionGameState): PossessionGameState {
  const settings = LEVEL_SETTINGS[level];
  return events.reduce((s, e) => possessionReducer(s, e, settings), from ?? createIdleState(level));
}

function started(level: Level): PossessionGameState {
  const { riddles, seenLists } = pickRiddles(level, EMPTY, () => 0.3);
  return run(level, [
    { type: 'start', nowMs: 1000, riddles, demonName: 'Belphegor', fragmentOrder: [2, 0, 1], seenLists },
  ]);
}

const wrong = (nowMs: number): PossessionEvent => ({ type: 'answer', nowMs, correct: false });
const right = (nowMs: number): PossessionEvent => ({ type: 'answer', nowMs, correct: true });

function round(s: PossessionGameState) {
  if (s.phase.kind !== 'round') throw new Error(`expected round, got ${s.phase.kind}`);
  return s.phase.round;
}

/** Win three seals so the game is in the name phase. */
function inNamePhase(level: Level): PossessionGameState {
  return run(level, [right(2000), right(3000), right(4000)], started(level));
}

/** Lose one round with three wrong answers, then supply the replacement. */
function loseRoundAndReplace(level: Level, s: PossessionGameState, t: number): PossessionGameState {
  const lost = run(level, [wrong(t), wrong(t + 1), wrong(t + 2)], s);
  if (lost.phase.kind !== 'replacement') return lost;
  const pick = pickReplacement(lost.phase.tier, lost.shownRiddleIds, lost.shownCategories, lost.seenLists, () => 0.5);
  return run(level, [{ type: 'replacementChosen', nowMs: t + 3, riddle: pick.riddle, seenLists: pick.seenLists }], lost);
}

describe('possession reducer: correct answer (9.5)', () => {
  it('breaks a seal, reveals the first fragment in order and starts the next round', () => {
    const s0 = started('novice');
    const s1 = run('novice', [right(2000)], s0);
    expect(s1.seals).toBe(1);
    expect(s1.revealedFragments).toEqual([2]);
    expect(round(s1).riddle.id).toBe(s0.riddles[1]?.id);
    expect(round(s1).wrongAnswers).toBe(0);
    expect(round(s1).hint).toBeNull();
    expect(s1.shownRiddleIds).toEqual([s0.riddles[0]?.id, s0.riddles[1]?.id]);
    expect(s1.timerAnchorMs).toBe(2000);
  });

  it('starts the name phase after the third seal', () => {
    const s = inNamePhase('novice');
    expect(s.seals).toBe(3);
    expect(s.revealedFragments).toEqual([2, 0, 1]);
    expect(s.phase).toEqual({ kind: 'name', screechCount: 0 });
    expect(s.outcome).toBe('running');
  });
});

describe('possession reducer: wrong answers and hints per level (8.4, 9.6)', () => {
  it('novice: first-letter hint after one wrong, pattern hint after two', () => {
    const s0 = started('novice');
    const answer = round(s0).riddle.primaryAnswer;
    const s1 = run('novice', [wrong(2000)], s0);
    expect(round(s1).wrongAnswers).toBe(1);
    expect(round(s1).hint).toBe(firstLetterHint(answer));
    expect(round(s1).riddle.id).toBe(round(s0).riddle.id);
    const s2 = run('novice', [wrong(3000)], s1);
    expect(round(s2).wrongAnswers).toBe(2);
    expect(round(s2).hint).toBe(patternHint(answer));
  });

  it('adept: no hint after one wrong, pattern hint after two', () => {
    const s0 = started('adept');
    const s1 = run('adept', [wrong(2000)], s0);
    expect(round(s1).hint).toBeNull();
    const s2 = run('adept', [wrong(3000)], s1);
    expect(round(s2).hint).toBe(patternHint(round(s0).riddle.primaryAnswer));
  });

  it('nightmare: never shows a hint', () => {
    const s0 = started('nightmare');
    const s1 = run('nightmare', [wrong(2000)], s0);
    expect(round(s1).hint).toBeNull();
    expect(s1.strikes).toBe(0);
  });

  it('clears the hint when the next round starts (8.5)', () => {
    const s = run('novice', [wrong(2000), right(3000)], started('novice'));
    expect(round(s).hint).toBeNull();
  });
});

describe('possession reducer: third wrong answer (9.7, 9.9)', () => {
  it('loses the round: strike, penalty, replacement phase', () => {
    const s0 = started('novice');
    const s = run('novice', [wrong(2000), wrong(3000), wrong(4000)], s0);
    expect(s.phase.kind).toBe('replacement');
    if (s.phase.kind === 'replacement') {
      expect(s.phase.tier).toBe(round(s0).riddle.tier);
      expect(s.phase.lostRiddle.id).toBe(round(s0).riddle.id);
    }
    expect(s.strikes).toBe(1);
    expect(s.lostRounds).toBe(1);
    expect(s.penaltiesMs).toBe(PENALTY_MS);
    expect(s.seals).toBe(0);
    expect(s.outcome).toBe('running');
  });

  it('starts a replacement round for the same seal when the replacement arrives', () => {
    const s0 = started('novice');
    const s = loseRoundAndReplace('novice', s0, 2000);
    expect(round(s).riddle.id).not.toBe(round(s0).riddle.id);
    expect(round(s).wrongAnswers).toBe(0);
    expect(round(s).hint).toBeNull();
    expect(s.shownRiddleIds).toContain(round(s0).riddle.id);
    expect(s.shownRiddleIds).toContain(round(s).riddle.id);
  });

  it('ignores answers while a replacement is pending', () => {
    const lost = run('novice', [wrong(2000), wrong(3000), wrong(4000)], started('novice'));
    expect(run('novice', [right(5000), wrong(5001)], lost)).toEqual(lost);
  });

  it('adds the penalty to the game time (9.16)', () => {
    const s = run('novice', [wrong(2000), wrong(3000), wrong(4000)], started('novice'));
    expect(gameTimeMs(s, 11_000)).toBe(10_000 + PENALTY_MS);
  });
});

describe('possession reducer: final wait (9.8)', () => {
  it('loses the round when the final wait elapses after the last allowed screech', () => {
    const limit = LEVEL_SETTINGS.novice.screechLimit;
    const events: PossessionEvent[] = [];
    for (let i = 0; i < limit; i += 1) {
      events.push({ type: 'screechStarted', nowMs: 2000 + i * 100 });
      events.push({ type: 'screechEnded', nowMs: 2050 + i * 100 });
    }
    const afterScreeches = run('novice', events, started('novice'));
    expect(round(afterScreeches).screechCount).toBe(limit);
    const s = run('novice', [{ type: 'finalWaitElapsed', nowMs: 40_000 }], afterScreeches);
    expect(s.phase.kind).toBe('replacement');
    expect(s.strikes).toBe(1);
    expect(s.penaltiesMs).toBe(PENALTY_MS);
  });

  it('does not start a screech beyond the limit (9.4)', () => {
    const limit = LEVEL_SETTINGS.nightmare.screechLimit;
    const events: PossessionEvent[] = [];
    for (let i = 0; i < limit + 2; i += 1) {
      events.push({ type: 'screechStarted', nowMs: 2000 + i * 100 });
      events.push({ type: 'screechEnded', nowMs: 2050 + i * 100 });
    }
    expect(round(run('nightmare', events, started('nightmare'))).screechCount).toBe(limit);
  });

  it('ignores the final wait before the last allowed screech', () => {
    const s0 = run('novice', [{ type: 'screechStarted', nowMs: 2000 }], started('novice'));
    expect(run('novice', [{ type: 'finalWaitElapsed', nowMs: 40_000 }], s0)).toEqual(s0);
  });
});

describe('possession reducer: name phase (9.10, 9.11, 9.12, 9.13)', () => {
  it('ends as won on a correct name and fixes the game time', () => {
    const s = run('novice', [{ type: 'nameAnswer', nowMs: 9000, correct: true }], inNamePhase('novice'));
    expect(s.outcome).toBe('won');
    expect(s.endedAtMs).toBe(9000);
    expect(gameTimeMs(s, 99_000)).toBe(8000);
  });

  it('adds the lost-round penalties to the final game time (9.16)', () => {
    const lostOne = loseRoundAndReplace('novice', started('novice'), 2000);
    const s = run(
      'novice',
      [right(3000), right(4000), right(5000), { type: 'nameAnswer', nowMs: 9000, correct: true }],
      lostOne,
    );
    expect(s.outcome).toBe('won');
    expect(gameTimeMs(s, 99_000)).toBe(8000 + PENALTY_MS);
  });

  it('a wrong name adds a strike and no penalty, and the game keeps running', () => {
    const s0 = inNamePhase('novice');
    const s = run('novice', [{ type: 'nameAnswer', nowMs: 9000, correct: false }], s0);
    expect(s.strikes).toBe(1);
    expect(s.penaltiesMs).toBe(0);
    expect(s.lostRounds).toBe(0);
    expect(s.phase.kind).toBe('name');
    expect(s.outcome).toBe('running');
  });

  it('ends as lost at the strike limit and caps strikes at the limit', () => {
    const limit = LEVEL_SETTINGS.novice.strikeLimit;
    const events: PossessionEvent[] = [];
    for (let i = 0; i < limit; i += 1) events.push({ type: 'nameAnswer', nowMs: 9000 + i, correct: false });
    const s = run('novice', events, inNamePhase('novice'));
    expect(s.strikes).toBe(limit);
    expect(s.outcome).toBe('lost');
    expect(s.endedAtMs).toBe(9000 + limit - 1);
    expect(s.penaltiesMs).toBe(0);
  });

  it('nightmare loses at 2 strikes', () => {
    const s = run(
      'nightmare',
      [
        { type: 'nameAnswer', nowMs: 9000, correct: false },
        { type: 'nameAnswer', nowMs: 9001, correct: false },
      ],
      inNamePhase('nightmare'),
    );
    expect(s.outcome).toBe('lost');
  });

  it('a lost round that fills the meter ends the game at once, in a round phase (9.12)', () => {
    const s0 = started('nightmare');
    const s1 = loseRoundAndReplace('nightmare', s0, 2000);
    expect(s1.outcome).toBe('running');
    const s2 = run('nightmare', [wrong(5000), wrong(5001), wrong(5002)], s1);
    expect(s2.strikes).toBe(2);
    expect(s2.outcome).toBe('lost');
    expect(s2.endedAtMs).toBe(5002);
    expect(s2.lostRounds).toBe(2);
  });
});

describe('possession reducer: events after the end (9.15)', () => {
  const later: PossessionEvent[] = [
    { type: 'screechStarted', nowMs: 20_000 },
    { type: 'screechEnded', nowMs: 20_001 },
    right(20_002),
    wrong(20_003),
    { type: 'nameAnswer', nowMs: 20_004, correct: true },
    { type: 'finalWaitElapsed', nowMs: 20_005 },
  ];

  it('ignores every event after a win', () => {
    const won = run('novice', [{ type: 'nameAnswer', nowMs: 9000, correct: true }], inNamePhase('novice'));
    expect(run('novice', later, won)).toEqual(won);
  });

  it('ignores every event after a loss', () => {
    const lost = run(
      'novice',
      [0, 1, 2].map((i): PossessionEvent => ({ type: 'nameAnswer', nowMs: 9000 + i, correct: false })),
      inNamePhase('novice'),
    );
    expect(lost.outcome).toBe('lost');
    expect(run('novice', later, lost)).toEqual(lost);
  });

  it('ignores a second start', () => {
    const s = started('novice');
    const { riddles, seenLists } = pickRiddles('novice', EMPTY, () => 0.9);
    const again = run(
      'novice',
      [{ type: 'start', nowMs: 5000, riddles, demonName: 'Azazel', fragmentOrder: [0, 1, 2], seenLists }],
      s,
    );
    expect(again).toEqual(s);
  });
});
