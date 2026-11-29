import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { LEVEL_SETTINGS, type Level, type Tier } from '../../src/logic/possession-levels';
import { pickRiddles, type SeenLists } from '../../src/logic/possession-pick';

const levelArb = fc.constantFrom<Level>('novice', 'adept', 'nightmare');
const randomArb = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

describe('possession riddle picker: repeated games', () => {
  // Feature: possession, Property 9: Riddle Picker never stalls across repeated games
  // **Validates: Requirements 6.9**
  it('always yields three valid riddles over many consecutive games on one stored seen list', () => {
    fc.assert(
      fc.property(
        levelArb,
        fc.integer({ min: 20, max: 60 }),
        fc.array(randomArb, { minLength: 1, maxLength: 64 }),
        (level, games, draws) => {
          let i = 0;
          const random = (): number => draws[i++ % draws.length]!;
          const pattern = LEVEL_SETTINGS[level].tierPattern;
          let stored: SeenLists = { easy: [], medium: [], hard: [] };

          for (let g = 0; g < games; g++) {
            const game = pickRiddles(level, stored, random);
            expect(game.riddles).toHaveLength(3);
            game.riddles.forEach((r, k) => expect(r.tier).toBe(pattern[k]));
            expect(new Set(game.riddles.map((r) => r.id)).size).toBe(3);
            expect(new Set(game.riddles.map((r) => r.category)).size).toBe(3);

            // Store the returned lists, then mark each screeched riddle as seen.
            const next: Record<Tier, string[]> = {
              easy: [...game.seenLists.easy],
              medium: [...game.seenLists.medium],
              hard: [...game.seenLists.hard],
            };
            for (const r of game.riddles) {
              if (!next[r.tier].includes(r.id)) next[r.tier].push(r.id);
            }
            stored = next;
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
