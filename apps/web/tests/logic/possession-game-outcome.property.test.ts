import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RIDDLE_BANK } from '../../src/logic/possession-bank';
import { LEVEL_SETTINGS, type Level } from '../../src/logic/possession-levels';
import { pickRiddles } from '../../src/logic/possession-pick';
import {
  createIdleState,
  drawFragmentOrder,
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
    { weight: 3, arbitrary: fc.constantFrom<Step>({ kind: 'screechStarted' }, { kind: 'screechEnded' }) },
    { weight: 2, arbitrary: fc.constantFrom<Step>({ kind: 'finalWaitElapsed' }, { kind: 'start' }) },
    { weight: 6, arbitrary: fc.boolean().map<Step>((correct) => ({ kind: 'answer', correct })) },
    { weight: 4, arbitrary: fc.boolean().map<Step>((correct) => ({ kind: 'nameAnswer', correct })) },
    {
      weight: 4,
      arbitrary: fc
        .integer({ min: 0, max: RIDDLE_BANK.length - 1 })
        .map<Step>((bankIndex) => ({ kind: 'replacementChosen', bankIndex })),
    },
  ),
});

describe('possession game outcome', () => {
  // Feature: possession, Property 16: Possession_Game outcome is exclusive and stable once ended
  // **Validates: Requirements 9.15, 9.18**
  it('has exactly one outcome and ignores every event once the game has ended', () => {
    fc.assert(
      fc.property(
        levelArb,
        fc.array(randomArb, { minLength: 1, maxLength: 12 }),
        fc.array(stepArb, { minLength: 0, maxLength: 150 }),
        fc.array(stepArb, { minLength: 1, maxLength: 15 }),
        (level, draws, steps, extra) => {
          const settings = LEVEL_SETTINGS[level];
          const random = sequence(draws);
          const picked = pickRiddles(level, { easy: [], medium: [], hard: [] }, random);
          let nowMs = 1_000;
          const startEvent: PossessionEvent = {
            type: 'start',
            nowMs,
            riddles: picked.riddles,
            demonName: 'MARBAS',
            fragmentOrder: drawFragmentOrder(random),
            seenLists: picked.seenLists,
          };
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

          let state: PossessionGameState = possessionReducer(createIdleState(level), startEvent, settings);
          let endedState: PossessionGameState | null = null;

          for (const { step, deltaMs } of [...steps, ...extra]) {
            nowMs += deltaMs;
            const prev = state;
            state = possessionReducer(state, toEvent(step, nowMs), settings);

            // Exactly one outcome.
            expect(['running', 'won', 'lost'].filter((o) => o === state.outcome)).toHaveLength(1);
            // Ended states never come back to running or change outcome.
            if (prev.outcome !== 'running') {
              expect(state).toBe(prev);
              expect(state.outcome).toBe(prev.outcome);
              expect(state.endedAtMs).toBe(prev.endedAtMs);
            }
            if (endedState === null && state.outcome !== 'running') endedState = state;
            if (endedState !== null) {
              expect(state).toBe(endedState);
            }
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
