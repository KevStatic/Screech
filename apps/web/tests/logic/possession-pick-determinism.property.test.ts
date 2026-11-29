import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { riddlesByTier } from '../../src/logic/possession-bank';
import type { Level, Tier } from '../../src/logic/possession-levels';
import { pickReplacement, pickRiddles, type SeenLists } from '../../src/logic/possession-pick';

const LEVELS: readonly Level[] = ['novice', 'adept', 'nightmare'];
const TIERS: readonly Tier[] = ['easy', 'medium', 'hard'];

/** Small seeded generator (mulberry32): the same seed gives the same stream. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seenListsArb: fc.Arbitrary<SeenLists> = fc.record({
  easy: fc.oneof(fc.subarray(riddlesByTier('easy').map((r) => r.id)), fc.constant(riddlesByTier('easy').map((r) => r.id))),
  medium: fc.oneof(fc.subarray(riddlesByTier('medium').map((r) => r.id)), fc.constant(riddlesByTier('medium').map((r) => r.id))),
  hard: fc.oneof(fc.subarray(riddlesByTier('hard').map((r) => r.id)), fc.constant(riddlesByTier('hard').map((r) => r.id))),
});

const seedArb = fc.integer({ min: 0, max: 0xffffffff });

describe('possession riddle picker: determinism', () => {
  // Feature: possession, Property 10: Riddle Picker is deterministic
  // **Validates: Requirements 6.10**
  it('pickRiddles returns identical riddles and seen lists for identical arguments', () => {
    fc.assert(
      fc.property(fc.constantFrom<Level>(...LEVELS), seenListsArb, seedArb, (level, seenLists, seed) => {
        const first = pickRiddles(level, seenLists, seeded(seed));
        const second = pickRiddles(level, seenLists, seeded(seed));
        expect(second).toEqual(first);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: possession, Property 10: Riddle Picker is deterministic
  // **Validates: Requirements 6.10**
  it('pickReplacement returns identical results for identical arguments', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<Tier>(...TIERS).chain((tier) =>
          fc.record({
            tier: fc.constant(tier),
            shown: fc.subarray(riddlesByTier(tier), { maxLength: 2 }),
          }),
        ),
        seenListsArb,
        seedArb,
        ({ tier, shown }, seenLists, seed) => {
          const ids = shown.map((r) => r.id);
          const categories = shown.map((r) => r.category);
          const first = pickReplacement(tier, ids, categories, seenLists, seeded(seed));
          const second = pickReplacement(tier, ids, categories, seenLists, seeded(seed));
          expect(second).toEqual(first);
        },
      ),
      { numRuns: 200 },
    );
  });
});
