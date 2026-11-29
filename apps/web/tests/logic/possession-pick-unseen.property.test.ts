import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { riddlesByTier, type Category } from '../../src/logic/possession-bank';
import type { Tier } from '../../src/logic/possession-levels';
import { pickReplacement, type SeenLists } from '../../src/logic/possession-pick';

const TIERS: readonly Tier[] = ['easy', 'medium', 'hard'];
const tierArb = fc.constantFrom<Tier>(...TIERS);
const randomArb = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

interface Scenario {
  readonly tier: Tier;
  readonly seen: readonly string[];
  readonly excludeIds: readonly string[];
  readonly excludeCategories: readonly Category[];
  readonly draws: readonly number[];
}

/**
 * A tier, a seen list (any subset, often the whole tier), up to two riddles
 * "already shown in this game" of that tier with their categories excluded, and a random stream.
 */
const scenarioArb: fc.Arbitrary<Scenario> = tierArb.chain((tier) => {
  const all = riddlesByTier(tier);
  const ids = all.map((r) => r.id);
  return fc
    .record({
      seen: fc.oneof(fc.subarray(ids), fc.constant(ids), fc.subarray(ids, { minLength: ids.length - 8 })),
      shown: fc.subarray(all, { maxLength: 2 }),
      draws: fc.array(randomArb, { minLength: 1, maxLength: 4 }),
    })
    .map(({ seen, shown, draws }) => ({
      tier,
      seen,
      excludeIds: shown.map((r) => r.id),
      excludeCategories: shown.map((r) => r.category),
      draws,
    }));
});

function seenListsFor(tier: Tier, seen: readonly string[]): SeenLists {
  const lists: Record<Tier, readonly string[]> = { easy: [], medium: [], hard: [] };
  return { ...lists, [tier]: seen };
}

describe('possession riddle picker: unseen availability and reset', () => {
  // Feature: possession, Property 8: Unseen-riddle availability and seen-list reset
  // **Validates: Requirements 6.3, 6.4, 6.8**
  it('returns an unseen riddle when one is available, otherwise resets the tier and still returns that tier', () => {
    fc.assert(
      fc.property(scenarioArb, ({ tier, seen, excludeIds, excludeCategories, draws }) => {
        let i = 0;
        const random = (): number => draws[i++ % draws.length]!;
        const seenLists = seenListsFor(tier, seen);

        // Independent oracle: unseen riddles of the tier in an unused category.
        const available = riddlesByTier(tier).filter(
          (r) =>
            !seen.includes(r.id) &&
            !excludeIds.includes(r.id) &&
            !excludeCategories.includes(r.category),
        );

        const result = pickReplacement(tier, excludeIds, excludeCategories, seenLists, random);

        expect(result.riddle.tier).toBe(tier);
        if (available.length > 0) {
          expect(available.map((r) => r.id)).toContain(result.riddle.id);
          expect(result.seenLists[tier]).toEqual(seen);
        } else {
          expect(result.seenLists[tier]).toEqual([]);
          expect(excludeCategories).not.toContain(result.riddle.category);
          expect(excludeIds).not.toContain(result.riddle.id);
        }
      }),
      { numRuns: 200 },
    );
  });
});
