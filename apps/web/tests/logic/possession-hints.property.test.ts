import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RIDDLE_BANK } from '../../src/logic/possession-bank';
import { firstLetterHint, patternHint } from '../../src/logic/possession-hints';

const isLetter = (ch: string): boolean => ch.toLowerCase() !== ch.toUpperCase();
const lettersOf = (s: string): string[] => Array.from(s).filter(isLetter);

const letterArb = fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
const fillerArb = fc.constantFrom(' ', '-', "'");

/** Answers with at least one letter, optionally with spaces, hyphens and apostrophes. */
const answerArb = fc
  .tuple(
    letterArb,
    fc.array(fc.oneof({ weight: 4, arbitrary: letterArb }, { weight: 1, arbitrary: fillerArb }), {
      maxLength: 20,
    }),
  )
  .map(([first, rest]) => first + rest.join(''));

const bankAnswerArb = fc.constantFrom(...RIDDLE_BANK.map((riddle) => riddle.primaryAnswer));

function checkStructure(answer: string): void {
  const letters = lettersOf(answer);
  const tokens = patternHint(answer).split(' ');
  expect(tokens).toHaveLength(letters.length);
  expect(tokens[0]).toBe(letters[0]!.toUpperCase());
  expect(tokens[tokens.length - 1]).toBe(letters[letters.length - 1]!.toUpperCase());
  for (const token of tokens.slice(1, -1)) expect(token).toBe('_');
  expect(firstLetterHint(answer)).toBe(letters[0]!.toUpperCase());
}

describe('possession hint structure', () => {
  // Feature: possession, Property 14: Hint structure matches the Primary_Answer's letters
  // **Validates: Requirements 8.1, 8.2, 8.3**
  it('matches the letters of any generated answer', () => {
    fc.assert(
      fc.property(answerArb, (answer) => checkStructure(answer)),
      { numRuns: 200 },
    );
  });

  // Feature: possession, Property 14: Hint structure matches the Primary_Answer's letters
  // **Validates: Requirements 8.1, 8.2, 8.3**
  it('matches the letters of every Riddle_Bank answer', () => {
    fc.assert(
      fc.property(bankAnswerArb, (answer) => checkStructure(answer)),
      { numRuns: 200 },
    );
  });
});
