import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RIDDLE_BANK, riddlesByTier, type Riddle } from '../../src/logic/possession-bank';
import { LEVEL_SETTINGS, type Level, type Tier } from '../../src/logic/possession-levels';
import { pickReplacement, pickRiddles, type SeenLists } from '../../src/logic/possession-pick';

const levelArb = fc.constantFrom<Level>('novice', 'adept', 'nightmare');
const randomArb = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

const seenListsArb: fc.Arbitrary<SeenLists> = fc
  .tuple(
    ...(['easy', 'medium', 'hard'] as const).map((tier) =>
      fc.subarray(riddlesByTier(tier).map((r) => r.id)),
    ),
  )
  .map(([easy, medium, hard]) => ({ easy: easy!, medium: medium!, hard: hard! }));

function sequence(draws: readonly number[]): () => number {
  let i = 0;
  return () => draws[i++ % draws.length]!;
}

describe('possession riddle picker invariants across a game', () => {
  // Feature: possession, Property 7: Riddle Picker respects the Level, categories and IDs across a game
  // **Validates: Requirements 6.1, 6.2, 6.6, 6.7**
  it('keeps the tier pattern, and distinct categories and IDs, including replacements', () => {
    fc.assert(
      fc.property(
        levelArb,
        seenListsArb,
        fc.array(randomArb, { minLength: 1, maxLength: 12 }),
        fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 0, maxLength: 2 }),
        (level, seenLists, draws, lostPositions) => {
          const settings = LEVEL_SETTINGS[level];
          const random = sequence(draws);
          const game = pickRiddles(level, seenLists, random);

          // Tier pattern of the initial pick.
          game.riddles.forEach((r, i) => expect(r.tier).toBe(settings.tierPattern[i]));

          const shown: Riddle[] = [...game.riddles];
          let seen = game.seenLists;

          // At most strikeLimit - 1 lost rounds can be replaced; the last one ends the game.
          const losses = lostPositions.slice(0, settings.strikeLimit - 1);
          for (const position of losses) {
            const tier: Tier = settings.tierPattern[position]!;
            const pick = pickReplacement(
              tier,
              shown.map((r) => r.id),
              shown.map((r) => r.category),
              seen,
              random,
            );
            expect(pick.riddle.tier).toBe(tier);
            shown.push(pick.riddle);
            seen = pick.seenLists;
          }

          const ids = shown.map((r) => r.id);
          const categories = shown.map((r) => r.category);
          expect(new Set(ids).size).toBe(ids.length);
          expect(new Set(categories).size).toBe(categories.length);
          for (const r of shown) expect(RIDDLE_BANK).toContain(r);
        },
      ),
      { numRuns: 200 },
    );
  });
});
