/**
 * Possession game reducer (Requirements 8.4, 8.5, 9.1 to 9.16).
 *
 * Pure: no React, no audio, no storage, no clock and no random source. Every
 * event carries the Game_Clock time as `nowMs`. The caller (the hook) runs the
 * Answer_Matcher, the Riddle_Picker and the demon name picker, and hands the
 * results to the reducer as event fields.
 *
 * Design choices where the design sketch was open:
 *
 * - Riddle carrying. `start` receives the three riddles pre-picked by
 *   `pickRiddles`, and the state keeps them in `riddles`. Seals only grow when
 *   a round is won, so the riddle of the next round is `riddles[seals]`. A
 *   replacement riddle after a lost round is never known in advance. The lost
 *   round moves the game to the `replacement` phase, and the hook answers with
 *   a `replacementChosen` event. The replacement takes the place of the lost
 *   riddle for the same seal.
 * - Shown riddles and categories (Requirements 6.2, 6.6) are game-wide lists on
 *   the state, so the hook can pass them to `pickReplacement`.
 * - Demon name, fragments and fragment order are fixed at `start` and kept at
 *   the top of the state, because the table shows revealed fragments in every
 *   phase. The fragment order comes in as an event field. `drawFragmentOrder`
 *   builds it from a random source the caller supplies.
 * - `idle` is the state before `start`. `start` is only accepted from `idle`,
 *   and a new game begins from a new idle state ("Play again").
 * - Timers. `timerAnchorMs` holds the later of the end of the last screech and
 *   the arrival of the last accepted answer (assumption 12). The hook starts the
 *   20 s repeat and 30 s final-wait timers from it.
 * - Wrong answers outside their phase (an `answer` in the name phase, a
 *   `nameAnswer` in a round, anything while a replacement is pending) are
 *   ignored, as is `finalWaitElapsed` before the last allowed screech.
 */

import type { Category, Riddle } from './possession-bank';
import type { Level, LevelSettings, Tier } from './possession-levels';
import { firstLetterHint, patternHint } from './possession-hints';
import type { SeenLists } from './possession-pick';
import { splitName } from './possession-split';

/** Game_Time penalty for each lost round, in milliseconds. */
export const PENALTY_MS = 30_000;

export type FragmentIndex = 0 | 1 | 2;
export type FragmentOrder = readonly [FragmentIndex, FragmentIndex, FragmentIndex];
export type Outcome = 'running' | 'won' | 'lost';

export interface RoundState {
  readonly riddle: Riddle;
  /** Wrong answers in this round, 0 to 2. The third one loses the round. */
  readonly wrongAnswers: number;
  /** Hint now on the table, or null. */
  readonly hint: string | null;
  /** Times the demon started to screech this riddle. */
  readonly screechCount: number;
}

export type PossessionPhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'round'; readonly round: RoundState }
  /** A round was lost and the hook must send `replacementChosen` for this tier. */
  | { readonly kind: 'replacement'; readonly tier: Tier; readonly lostRiddle: Riddle }
  /** "SPEAK MY NAME": no screech limit and no timeout. */
  | { readonly kind: 'name'; readonly screechCount: number };

export interface PossessionGameState {
  readonly level: Level;
  readonly phase: PossessionPhase;
  /** The three pre-picked riddles, in Tier_Pattern order. */
  readonly riddles: readonly Riddle[];
  /** Every riddle shown this game, including lost ones. */
  readonly shownRiddleIds: readonly string[];
  readonly shownCategories: readonly Category[];
  readonly seals: number;
  readonly demonName: string;
  readonly fragments: readonly string[];
  readonly fragmentOrder: FragmentOrder;
  /** Fragment positions in the order they were revealed. */
  readonly revealedFragments: readonly FragmentIndex[];
  readonly strikes: number;
  readonly lostRounds: number;
  readonly penaltiesMs: number;
  readonly screeching: boolean;
  /** Later of the last screech end and the last accepted answer. */
  readonly timerAnchorMs: number;
  readonly startedAtMs: number;
  readonly endedAtMs: number | null;
  readonly outcome: Outcome;
  /** Seen lists to store, updated by `start` and `replacementChosen`. */
  readonly seenLists: SeenLists;
}

export type PossessionEvent =
  | {
      readonly type: 'start';
      readonly nowMs: number;
      readonly riddles: readonly [Riddle, Riddle, Riddle];
      readonly demonName: string;
      readonly fragmentOrder: FragmentOrder;
      readonly seenLists: SeenLists;
    }
  | { readonly type: 'screechStarted'; readonly nowMs: number }
  | { readonly type: 'screechEnded'; readonly nowMs: number }
  | { readonly type: 'answer'; readonly nowMs: number; readonly correct: boolean }
  | { readonly type: 'nameAnswer'; readonly nowMs: number; readonly correct: boolean }
  | { readonly type: 'finalWaitElapsed'; readonly nowMs: number }
  | {
      readonly type: 'replacementChosen';
      readonly nowMs: number;
      readonly riddle: Riddle;
      readonly seenLists: SeenLists;
    };

const EMPTY_SEEN: SeenLists = { easy: [], medium: [], hard: [] };

/** The state before a game starts. */
export function createIdleState(level: Level): PossessionGameState {
  return {
    level,
    phase: { kind: 'idle' },
    riddles: [],
    shownRiddleIds: [],
    shownCategories: [],
    seals: 0,
    demonName: '',
    fragments: [],
    fragmentOrder: [0, 1, 2],
    revealedFragments: [],
    strikes: 0,
    lostRounds: 0,
    penaltiesMs: 0,
    screeching: false,
    timerAnchorMs: 0,
    startedAtMs: 0,
    endedAtMs: null,
    outcome: 'running',
    seenLists: EMPTY_SEEN,
  };
}

/** Random permutation of the three fragment positions (Fisher-Yates). */
export function drawFragmentOrder(random: () => number): FragmentOrder {
  const order: FragmentIndex[] = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const raw = Math.floor(random() * (i + 1));
    const j = Number.isFinite(raw) ? Math.min(i, Math.max(0, raw)) : 0;
    const a = order[i] as FragmentIndex;
    order[i] = order[j] as FragmentIndex;
    order[j] = a;
  }
  return [order[0] as FragmentIndex, order[1] as FragmentIndex, order[2] as FragmentIndex];
}

/** Elapsed_Time plus Penalties. Uses the end time once the game has ended. */
export function gameTimeMs(state: PossessionGameState, nowMs: number): number {
  const end = state.endedAtMs ?? nowMs;
  return Math.max(0, end - state.startedAtMs) + state.penaltiesMs;
}

function newRound(riddle: Riddle): PossessionPhase {
  return { kind: 'round', round: { riddle, wrongAnswers: 0, hint: null, screechCount: 0 } };
}

function hintFor(settings: LevelSettings, riddle: Riddle, wrongAnswers: number): string | null {
  const rule = settings.hintPlan.find((r) => r.afterWrongAnswers === wrongAnswers);
  if (!rule) return null;
  return rule.kind === 'first-letter'
    ? firstLetterHint(riddle.primaryAnswer)
    : patternHint(riddle.primaryAnswer);
}

/** Add one Strike. At the Strike_Limit the game ends as lost at once, in any phase. */
function addStrike(
  state: PossessionGameState,
  settings: LevelSettings,
  nowMs: number,
  next: PossessionGameState,
): PossessionGameState {
  const strikes = Math.min(settings.strikeLimit, state.strikes + 1);
  const withStrike = { ...next, strikes };
  if (strikes >= settings.strikeLimit) {
    return { ...withStrike, outcome: 'lost', endedAtMs: nowMs, screeching: false };
  }
  return withStrike;
}

function loseRound(
  state: PossessionGameState,
  settings: LevelSettings,
  nowMs: number,
  riddle: Riddle,
): PossessionGameState {
  return addStrike(state, settings, nowMs, {
    ...state,
    phase: { kind: 'replacement', tier: riddle.tier, lostRiddle: riddle },
    lostRounds: state.lostRounds + 1,
    penaltiesMs: state.penaltiesMs + PENALTY_MS,
    screeching: false,
    timerAnchorMs: Math.max(state.timerAnchorMs, nowMs),
  });
}

export function possessionReducer(
  state: PossessionGameState,
  event: PossessionEvent,
  settings: LevelSettings,
): PossessionGameState {
  // Once ended, every further event is ignored (9.15).
  if (state.outcome !== 'running') return state;

  const phase = state.phase;

  switch (event.type) {
    case 'start': {
      if (phase.kind !== 'idle') return state;
      const first = event.riddles[0];
      const { fragments } = splitName(event.demonName);
      return {
        ...state,
        phase: newRound(first),
        riddles: event.riddles,
        shownRiddleIds: [first.id],
        shownCategories: [first.category],
        demonName: event.demonName,
        fragments,
        fragmentOrder: event.fragmentOrder,
        startedAtMs: event.nowMs,
        timerAnchorMs: event.nowMs,
        seenLists: event.seenLists,
      };
    }

    case 'screechStarted': {
      if (phase.kind === 'round') {
        // Never start a screech once the count equals the Screech_Limit (9.4).
        if (phase.round.screechCount >= settings.screechLimit) return state;
        return {
          ...state,
          screeching: true,
          phase: {
            kind: 'round',
            round: { ...phase.round, screechCount: phase.round.screechCount + 1 },
          },
        };
      }
      if (phase.kind === 'name') {
        // The name phase has no screech limit.
        return {
          ...state,
          screeching: true,
          phase: { kind: 'name', screechCount: phase.screechCount + 1 },
        };
      }
      return state;
    }

    case 'screechEnded': {
      if (phase.kind !== 'round' && phase.kind !== 'name') return state;
      return {
        ...state,
        screeching: false,
        timerAnchorMs: Math.max(state.timerAnchorMs, event.nowMs),
      };
    }

    case 'answer': {
      if (phase.kind !== 'round') return state;
      const round = phase.round;
      const anchored = { ...state, timerAnchorMs: Math.max(state.timerAnchorMs, event.nowMs) };

      if (event.correct) {
        const seals = Math.min(3, state.seals + 1);
        const position = state.fragmentOrder[state.seals] as FragmentIndex | undefined;
        const revealedFragments =
          position === undefined ? state.revealedFragments : [...state.revealedFragments, position];
        const base = { ...anchored, seals, revealedFragments, screeching: false };
        if (seals >= 3) {
          return { ...base, phase: { kind: 'name', screechCount: 0 } };
        }
        const nextRiddle = state.riddles[seals];
        if (!nextRiddle) return state;
        return {
          ...base,
          phase: newRound(nextRiddle),
          shownRiddleIds: [...state.shownRiddleIds, nextRiddle.id],
          shownCategories: [...state.shownCategories, nextRiddle.category],
        };
      }

      const wrongAnswers = round.wrongAnswers + 1;
      if (wrongAnswers >= 3) return loseRound(anchored, settings, event.nowMs, round.riddle);
      return {
        ...anchored,
        phase: {
          kind: 'round',
          round: { ...round, wrongAnswers, hint: hintFor(settings, round.riddle, wrongAnswers) },
        },
      };
    }

    case 'finalWaitElapsed': {
      // Only meaningful after the last allowed screech (9.8).
      if (phase.kind !== 'round') return state;
      if (phase.round.screechCount < settings.screechLimit) return state;
      return loseRound(state, settings, event.nowMs, phase.round.riddle);
    }

    case 'replacementChosen': {
      if (phase.kind !== 'replacement') return state;
      if (event.riddle.tier !== phase.tier) return state;
      return {
        ...state,
        phase: newRound(event.riddle),
        shownRiddleIds: [...state.shownRiddleIds, event.riddle.id],
        shownCategories: [...state.shownCategories, event.riddle.category],
        seenLists: event.seenLists,
        timerAnchorMs: Math.max(state.timerAnchorMs, event.nowMs),
      };
    }

    case 'nameAnswer': {
      if (phase.kind !== 'name') return state;
      if (event.correct) {
        // Won only after three Seals and a correct name (9.13).
        if (state.seals < 3) return state;
        return { ...state, outcome: 'won', endedAtMs: event.nowMs, screeching: false };
      }
      // A wrong name adds a Strike and no Penalty (9.11).
      return addStrike(state, settings, event.nowMs, {
        ...state,
        timerAnchorMs: Math.max(state.timerAnchorMs, event.nowMs),
      });
    }
  }
}
