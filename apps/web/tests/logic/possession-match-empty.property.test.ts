import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RIDDLE_BANK } from '../../src/logic/possession-bank';
import { NAME_LISTS } from '../../src/logic/possession-names';
import {
  answerMatches,
  candidatesForName,
  candidatesForRiddle,
  normalise,
  type MatchCandidate,
} from '../../src/logic/possession-match';

const CANDIDATE_SETS: readonly (readonly MatchCandidate[])[] = [
  ...RIDDLE_BANK.map((riddle) => candidatesForRiddle(riddle)),
  ...Object.values(NAME_LISTS).flatMap((names) => names.map((name) => candidatesForName(name))),
];

const WHITESPACE = [' ', '\t', '\n', '\r', '\f', '\v'];
const PUNCTUATION = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'.split('');

const fillerArb = fc
  .array(fc.constantFrom(...WHITESPACE, ...PUNCTUATION), { maxLength: 20 })
  .map((chars) => chars.join(''));

const articleArb = fc.constantFrom('a', 'an', 'the', 'A', 'An', 'THE', 'The');

describe('possession matcher empty-after-normalisation replies', () => {
  // Feature: possession, Property 5: Empty-after-normalisation replies never match
  // **Validates: Requirements 5.4**
  it('never matches a reply made only of white space and punctuation', () => {
    fc.assert(
      fc.property(fc.constantFrom(...CANDIDATE_SETS), fillerArb, (set, reply) => {
        expect(normalise(reply)).toBe('');
        expect(answerMatches(reply, set)).toBe('none');
      }),
      { numRuns: 200 },
    );
  });

  // Feature: possession, Property 5: Empty-after-normalisation replies never match
  // **Validates: Requirements 5.4**
  it('never matches a lone article surrounded by white space and punctuation', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CANDIDATE_SETS),
        fillerArb,
        articleArb,
        fillerArb,
        (set, before, article, after) => {
          expect(answerMatches(`${before}${article}${after}`, set)).toBe('none');
        },
      ),
      { numRuns: 200 },
    );
  });
});
