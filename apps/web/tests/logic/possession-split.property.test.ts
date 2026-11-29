import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { splitName } from '../../src/logic/possession-split';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split('');
const nameArb = fc
  .array(fc.constantFrom(...LETTERS), { minLength: 3, maxLength: 30 })
  .map((chars) => chars.join(''));

describe('possession name splitter', () => {
  // Feature: possession, Property 12: Name Splitter round-trip and balance
  // **Validates: Requirements 7.3, 7.4**
  it('round-trips, keeps fragments non-empty and balanced, longer first', () => {
    fc.assert(
      fc.property(nameArb, (name) => {
        const [a, b, c] = splitName(name).fragments;
        expect(a + b + c).toBe(name);
        const lens = [a.length, b.length, c.length];
        for (const l of lens) expect(l).toBeGreaterThan(0);
        expect(Math.max(...lens) - Math.min(...lens)).toBeLessThanOrEqual(1);
        expect(lens[0]).toBeGreaterThanOrEqual(lens[1]!);
        expect(lens[1]).toBeGreaterThanOrEqual(lens[2]!);
      }),
      { numRuns: 200 },
    );
  });

  it('splits the brief examples', () => {
    expect(splitName('MARBAS').fragments).toEqual(['MA', 'RB', 'AS']);
    expect(splitName('BAEL').fragments).toEqual(['BA', 'E', 'L']);
  });
});
