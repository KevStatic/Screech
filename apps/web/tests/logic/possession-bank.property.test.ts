import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RIDDLE_BANK, type Category } from '../../src/logic/possession-bank';
import { normalise } from '../../src/logic/possession-match';

const CATEGORIES: readonly Category[] = [
  'death',
  'creatures',
  'body',
  'night',
  'sound',
  'time',
  'objects',
  'nature',
];

const isAscii = (s: string): boolean => /^[\x00-\x7f]*$/.test(s);

const indexArb = fc.integer({ min: 0, max: RIDDLE_BANK.length - 1 });

describe('possession bank integrity', () => {
  // Feature: possession, Property 1: Riddle Bank integrity
  // **Validates: Requirements 4.3, 4.4, 4.6**
  it('has unique IDs and primary answers for any two distinct riddles', () => {
    fc.assert(
      fc.property(indexArb, indexArb, (i, j) => {
        fc.pre(i !== j);
        const a = RIDDLE_BANK[i]!;
        const b = RIDDLE_BANK[j]!;
        expect(a.id).not.toBe(b.id);
        expect(normalise(a.primaryAnswer)).not.toBe(normalise(b.primaryAnswer));
      }),
      { numRuns: 200 },
    );
  });

  // Feature: possession, Property 1: Riddle Bank integrity
  // **Validates: Requirements 4.3, 4.4, 4.6**
  it('keeps every text field ASCII and every category valid', () => {
    fc.assert(
      fc.property(indexArb, (i) => {
        const riddle = RIDDLE_BANK[i]!;
        const fields = [
          riddle.id,
          riddle.category,
          riddle.primaryAnswer,
          ...riddle.alternatives,
          riddle.text,
        ];
        for (const field of fields) expect(isAscii(field)).toBe(true);
        expect(CATEGORIES).toContain(riddle.category);
      }),
      { numRuns: 200 },
    );
  });
});
