import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { NAME_LISTS, pickDemonName } from '../../src/logic/possession-names';
import type { Level } from '../../src/logic/possession-levels';

const levelArb = fc.constantFrom<Level>('novice', 'adept', 'nightmare');
const randomArb = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

describe('possession demon name selection', () => {
  // Feature: possession, Property 11: Demon Name selection stays in the Level's list and excludes the last name
  // **Validates: Requirements 7.2**
  it('picks a name from the Level list, never the previously stored name', () => {
    fc.assert(
      fc.property(
        levelArb,
        fc.option(fc.integer({ min: 0, max: 7 }), { nil: null }),
        fc.array(randomArb, { minLength: 1, maxLength: 4 }),
        (level, excludeIndex, draws) => {
          const list = NAME_LISTS[level];
          const exclude = excludeIndex === null ? null : list[excludeIndex]!;
          let i = 0;
          const random = (): number => draws[i++ % draws.length]!;
          const picked = pickDemonName(level, exclude, random);
          expect(list).toContain(picked);
          if (exclude !== null) expect(picked).not.toBe(exclude);
        },
      ),
      { numRuns: 200 },
    );
  });
});
