import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RIDDLE_BANK } from '../../src/logic/possession-bank';
import { LEVEL_SETTINGS, type Level } from '../../src/logic/possession-levels';
import { pickRiddles } from '../../src/logic/possession-pick';
import {
  createIdleState,
  drawFragmentOrder,
  gameTimeMs,
  PENALTY_MS,
  possessionReducer,
  type PossessionEvent,
  type PossessionGameState,
} from '../../src/logic/possession-game';

const levelArb = fc.constantFrom<Level>('novice', 'adept', 'nightmare');
const randomArb = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

function sequence(draws: readonly number[]): () => number {
  let i = 0;
  return () => draws[i++ % draws.length]!;
}

type Step =
  | { kind: 'screechStarted' | 'screechEnded' | 'finalWaitElapsed' | 'start' }
  | { kind: 'answer' | 'nameAnswer'; correct: boolean }
  | { kind: 'replacementChosen'; bankIndex: number };

const stepArb: fc.Arbitrary<{ step: Step; deltaMs: number }> = fc.record({
  deltaMs: fc.integer({ min: 0, max: 40_000 }),
  step: fc.oneof(
    { weight: 4, arbitrary: fc.constantFrom<Step>({ kind: 'screechStarted' }, { kind: 'screechEnded' }) },
    { weight: 1, arbitrary: fc.constantFrom<Step>({ kind: 'finalWaitElapsed' }, { kind: 'start' }) },
    {
      weight: 6,
      arbitrary: fc.boolean().map<Step>((correct) => ({ kind: 'answer', correct })),
    },
    {
      weight: 3,
      arbitrary: fc.boolean().map<Step>((correct) => ({ kind: 'nameAnswer', correct })),
    },
    {
      weight: 3,
      arbitrary: fc
        .integer({ min: 0, max: RIDDLE_BANK.length - 1 })
        .map<Step>((bankIndex) => ({ kind: 'replacementChosen', bankIndex })),
    },
  ),
});

describe('possession game invariants over event sequences', () => {
  // Feature: possession, Property 15: Possession_Game invariants hold for every event sequence
  // **Validates: Requirements 9.2, 9.3, 9.4, 9.12, 9.13, 9.14, 9.16, 9.17**
  it('keeps seals, strikes, screeches, outcome and game time within their rules', () => {
    fc.assert(
      fc.property(
        levelArb,
        fc.array(randomArb, { minLength: 1, maxLength: 12 }),
        fc.array(stepArb, { minLength: 0, maxLength: 120 }),
        fc.array(stepArb, { minLength: 1, maxLength: 10 }),
        (level, draws, steps, extra) => {
          const settings = LEVEL_SETTINGS[level];
          const random = sequence(draws);
          const seen = { easy: [], medium: [], hard: [] };
          const picked = pickRiddles(level, seen, random);
          let nowMs = 1_000;
          const startEvent: PossessionEvent = {
            type: 'start',
            nowMs,
            riddles: picked.riddles,
            demonName: 'MARBAS',
            fragmentOrder: drawFragmentOrder(random),
            seenLists: picked.seenLists,
          };

          let state: PossessionGameState = possessionReducer(createIdleState(level), startEvent, settings);
          let lastEvent: PossessionEvent = startEvent;
          let lastNow = nowMs;

          const toEvent = (step: Step, now: number): PossessionEvent => {
            switch (step.kind) {
              case 'start':
                return { ...startEvent, nowMs: now };
              case 'answer':
              case 'nameAnswer':
                return { type: step.kind, nowMs: now, correct: step.correct };
              case 'replacementChosen':
                return {
                  type: 'replacementChosen',
                  nowMs: now,
                  riddle: RIDDLE_BANK[step.bankIndex]!,
                  seenLists: picked.seenLists,
                };
              default:
                return { type: step.kind, nowMs: now };
            }
          };

          const check = (prev: PossessionGameState, event: PossessionEvent): void => {
            // 9.2
            expect(state.seals).toBeGreaterThanOrEqual(0);
            expect(state.seals).toBeLessThanOrEqual(3);
            // 9.3
            expect(state.strikes).toBeGreaterThanOrEqual(0);
            expect(state.strikes).toBeLessThanOrEqual(settings.strikeLimit);
            // 9.4
            if (state.phase.kind === 'round') {
              expect(state.phase.round.screechCount).toBeLessThanOrEqual(settings.screechLimit);
            }
            if (
              event.type === 'screechStarted' &&
              prev.phase.kind === 'round' &&
              prev.phase.round.screechCount >= settings.screechLimit
            ) {
              expect(state).toBe(prev);
            }
            // 9.12 and 9.14: lost exactly when strikes reach the limit
            expect(state.outcome === 'lost').toBe(state.strikes >= settings.strikeLimit);
            // 9.13: won only after three seals and a correct name
            if (state.outcome === 'won') {
              expect(state.seals).toBe(3);
              if (prev.outcome === 'running') {
                expect(event.type).toBe('nameAnswer');
                expect(prev.phase.kind).toBe('name');
              }
              expect(state.strikes).toBeLessThan(settings.strikeLimit);
            }
            // 9.16: penalties
            expect(state.penaltiesMs).toBe(PENALTY_MS * state.lostRounds);
            // Exactly one outcome, and endedAtMs is set exactly when ended.
            expect(['won', 'lost', 'running']).toContain(state.outcome);
            expect(state.endedAtMs !== null).toBe(state.outcome !== 'running');
            if (state.endedAtMs !== null) {
              expect(gameTimeMs(state, state.endedAtMs + 99_999)).toBe(
                state.endedAtMs - state.startedAtMs + PENALTY_MS * state.lostRounds,
              );
            }
            // 9.15 and idempotence: an ended game ignores further events.
            if (prev.outcome !== 'running') expect(state).toBe(prev);
          };

          check(createIdleState(level), startEvent);

          for (const { step, deltaMs } of [...steps, ...extra]) {
            nowMs += deltaMs;
            const event = toEvent(step, nowMs);
            const prev = state;
            state = possessionReducer(state, event, settings);
            lastEvent = event;
            lastNow = nowMs;
            check(prev, event);
          }

          // Further events after the end give the same state (9.15).
          if (state.outcome !== 'running') {
            const frozen = state;
            for (const { step } of extra) {
              lastNow += 1;
              expect(possessionReducer(frozen, toEvent(step, lastNow), settings)).toEqual(frozen);
            }
          }
          expect(lastEvent).toBeDefined();
        },
      ),
      { numRuns: 300 },
    );
  });
});
