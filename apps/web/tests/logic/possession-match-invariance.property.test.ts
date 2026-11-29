import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RIDDLE_BANK } from '../../src/logic/possession-bank';
import { NAME_LISTS } from '../../src/logic/possession-names';
import {
  answerMatches,
  candidatesForName,
  candidatesForRiddle,
  type MatchCandidate,
} from '../../src/logic/possession-match';

/**
 * Input strategy
 * --------------
 * The matcher drops a leading article (a, an, the) only when it is the first
 * white-space-separated word and another word follows. So the transformations
 * below never change which words exist, or which one is first:
 *
 *  - The base reply is a list of letters-only words (taken from real answers
 *    and names, from the same words with an article prepended, or random).
 *  - Case: every letter is independently upper- or lower-cased.
 *  - Punctuation: ASCII punctuation is inserted before, inside and after a
 *    word, always attached to a word. It is never a standalone token, because
 *    a punctuation-only first token would hide the article from the rule.
 *  - White space: only added between words (any amount, any kind) and around
 *    the whole reply. Never inside a word, which would split it.
 *
 * Letters stay in the same order, so the transformed reply has the same
 * Normalised_Form as the base and must get the same verdict.
 */

const CANDIDATE_SETS: readonly (readonly MatchCandidate[])[] = [
  ...RIDDLE_BANK.map((riddle) => candidatesForRiddle(riddle)),
  ...Object.values(NAME_LISTS).flatMap((names) => names.map((name) => candidatesForName(name))),
];

const RAW_ANSWERS: readonly string[] = [
  ...RIDDLE_BANK.flatMap((riddle) => [riddle.primaryAnswer, ...riddle.alternatives]),
  ...Object.values(NAME_LISTS).flatMap((names) => names),
];

function toWords(raw: string): string[] {
  return raw
    .split(/\s+/)
    .map((word) => word.replace(/[^a-zA-Z]/g, ''))
    .filter((word) => word.length > 0);
}

const PUNCTUATION = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'.split('');
const WHITESPACE = [' ', '\t', '\n', '\r', '\f', '\v'];

const punctArb = fc.constantFrom(...PUNCTUATION);
const punctRunArb = fc.array(punctArb, { maxLength: 3 }).map((run) => run.join(''));
const gapArb = fc.array(fc.constantFrom(...WHITESPACE), { minLength: 1, maxLength: 4 }).map((g) => g.join(''));
const edgeSpaceArb = fc.array(fc.constantFrom(...WHITESPACE), { maxLength: 3 }).map((g) => g.join(''));

const randomWordArb = fc
  .array(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), { minLength: 1, maxLength: 8 })
  .map((letters) => letters.join(''));

const baseWordsArb: fc.Arbitrary<string[]> = fc.oneof(
  fc.constantFrom(...RAW_ANSWERS).map(toWords),
  fc.tuple(fc.constantFrom('a', 'an', 'the'), fc.constantFrom(...RAW_ANSWERS)).map(([article, raw]) => [article, ...toWords(raw)]),
  fc.array(randomWordArb, { minLength: 1, maxLength: 3 }),
  fc.tuple(fc.constantFrom('a', 'an', 'the'), randomWordArb).map(([article, word]) => [article, word]),
  fc.constantFrom('a', 'an', 'the').map((article) => [article]),
).filter((words) => words.length > 0);

/** Decorates one word: random case per letter plus punctuation before, inside and after. */
function decoratedWordArb(word: string): fc.Arbitrary<string> {
  const letters = word.split('');
  return fc
    .tuple(
      punctRunArb,
      fc.array(fc.boolean(), { minLength: letters.length, maxLength: letters.length }),
      fc.array(punctRunArb, { minLength: letters.length, maxLength: letters.length }),
      punctRunArb,
    )
    .map(([lead, upper, inner, trail]) => {
      let out = lead;
      letters.forEach((letter, i) => {
        out += upper[i] ? letter.toUpperCase() : letter.toLowerCase();
        if (i < letters.length - 1) out += inner[i];
      });
      return out + trail;
    });
}

const caseAndPunctuationArb: fc.Arbitrary<{ base: string; mangled: string }> = baseWordsArb.chain((words) =>
  fc
    .tuple(
      fc.tuple(...words.map(decoratedWordArb)),
      fc.array(gapArb, { minLength: words.length, maxLength: words.length }),
      edgeSpaceArb,
      edgeSpaceArb,
    )
    .map(([decorated, gaps, before, after]) => {
      let mangled = before;
      decorated.forEach((word, i) => {
        mangled += word;
        if (i < decorated.length - 1) mangled += gaps[i];
      });
      return { base: words.join(' '), mangled: mangled + after };
    }),
);

describe('possession matcher case and punctuation invariance', () => {
  // Feature: possession, Property 6: Case and punctuation do not change the verdict
  // **Validates: Requirements 5.6**
  it('gives the same verdict for a reply and its case-changed, punctuated, re-spaced form', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CANDIDATE_SETS),
        caseAndPunctuationArb,
        (set, { base, mangled }) => {
          expect(answerMatches(mangled, set)).toBe(answerMatches(base, set));
        },
      ),
      { numRuns: 500 },
    );
  });

  // Feature: possession, Property 6: Case and punctuation do not change the verdict
  // **Validates: Requirements 5.6**
  it('still matches the primary answer of every riddle after mangling', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: RIDDLE_BANK.length - 1 }),
        fc.nat(),
        (index) => {
          const riddle = RIDDLE_BANK[index]!;
          const words = toWords(riddle.primaryAnswer);
          fc.pre(words.length > 0);
          const mangled = ` ${words.map((w) => `..${w.toUpperCase().split('').join('-')}!`).join('\t')} `;
          expect(answerMatches(mangled, candidatesForRiddle(riddle))).not.toBe('none');
        },
      ),
      { numRuns: 100 },
    );
  });
});
