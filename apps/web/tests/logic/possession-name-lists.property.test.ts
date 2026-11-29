import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { NAME_LISTS } from '../../src/logic/possession-names';
import type { Level } from '../../src/logic/possession-levels';

const levelArb = fc.constantFrom<Level>('novice', 'adept', 'nightmare');

describe('possession name lists', () => {
  // Feature: possession, Property 13: Name List integrity
  // **Validates: Requirements 7.7**
  it('every Level list has eight distinct names of ASCII letters only', () => {
    fc.assert(
      fc.property(levelArb, (level) => {
        const list = NAME_LISTS[level];
        expect(list).toHaveLength(8);
        expect(new Set(list.map((n) => n.toLowerCase())).size).toBe(8);
        for (const name of list) expect(name).toMatch(/^[A-Za-z]+$/);
      }),
      { numRuns: 100 },
    );
  });
});
