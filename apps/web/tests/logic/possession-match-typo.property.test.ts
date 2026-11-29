import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RIDDLE_BANK } from '../../src/logic/possession-bank';
import { NAME_LISTS } from '../../src/logic/possession-names';
import {
  answerMatches,
  candidatesForName,
  candidatesForRiddle,
  levenshteinAtMost1,
  type MatchCandidate,
} from '../../src/logic/possession-match';

const TYPO_MIN = 5;

/** Every Candidate_Set: one per riddle, one per Demon_Name. */
const CANDIDATE_SETS: readonly (readonly MatchCandidate[])[] = [
  ...RIDDLE_BANK.map((riddle) => candidatesForRiddle(riddle)),
  ...Object.values(NAME_LISTS).flatMap((names) => names.map((name) => candidatesForName(name))),
];

const LONG_MEMBERS = CANDIDATE_SETS.flatMap((set, setIndex) =>
  set.filter((c) => c.sourceLetters >= TYPO_MIN).map((member) => ({ setIndex, member })),
);
const SHORT_MEMBERS = CANDIDATE_SETS.flatMap((set, setIndex) =>
  set.filter((c) => c.sourceLetters < TYPO_MIN).map((member) => ({ setIndex, member })),
);

type Edit =
  | { kind: 'insert'; at: number; letter: string }
  | { kind: 'delete'; at: number }
  | { kind: 'substitute'; at: number; letter: string };

const letterArb = fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split(''));
const editArb: fc.Arbitrary<Edit> = fc.oneof(
  fc.record({ kind: fc.constant('insert' as const), at: fc.nat(100), letter: letterArb }),
  fc.record({ kind: fc.constant('delete' as const), at: fc.nat(100) }),
  fc.record({ kind: fc.constant('substitute' as const), at: fc.nat(100), letter: letterArb }),
);

function applyEdit(word: string, edit: Edit): string {
  if (edit.kind === 'insert') {
    const at = edit.at % (word.length + 1);
    return word.slice(0, at) + edit.letter + word.slice(at);
  }
  const at = edit.at % word.length;
  if (edit.kind === 'delete') return word.slice(0, at) + word.slice(at + 1);
  return word.slice(0, at) + edit.letter + word.slice(at + 1);
}

describe('possession matcher typo boundary', () => {
  it('has members on both sides of the 5-letter gate', () => {
    expect(LONG_MEMBERS.length).toBeGreaterThan(0);
    expect(SHORT_MEMBERS.length).toBeGreaterThan(0);
  });

  // Feature: possession, Property 3: Typo boundary is exactly edit-distance 1, gated by source length
  // **Validates: Requirements 5.3, 5.5, 5.9, 5.10**
  it('matches any single edit of a member whose source has 5 or more letters', () => {
    fc.assert(
      fc.property(fc.constantFrom(...LONG_MEMBERS), editArb, ({ setIndex, member }, edit) => {
        const reply = applyEdit(member.normalised, edit);
        expect(answerMatches(reply, CANDIDATE_SETS[setIndex]!)).not.toBe('none');
      }),
      { numRuns: 500 },
    );
  });

  // Feature: possession, Property 3: Typo boundary is exactly edit-distance 1, gated by source length
  // **Validates: Requirements 5.3, 5.5, 5.9, 5.10**
  it('does not match a single edit of a short-source member unless the edit is itself in the set', () => {
    fc.assert(
      fc.property(fc.constantFrom(...SHORT_MEMBERS), editArb, ({ setIndex, member }, edit) => {
        const set = CANDIDATE_SETS[setIndex]!;
        const reply = applyEdit(member.normalised, edit);
        // Exclude edits that are members, or within one edit of a long-source member
        // of the same set (those legitimately match through that member).
        fc.pre(!set.some((c) => c.normalised === reply));
        fc.pre(
          !set.some((c) => c.sourceLetters >= TYPO_MIN && levenshteinAtMost1(reply, c.normalised)),
        );
        expect(answerMatches(reply, set)).toBe('none');
      }),
      { numRuns: 500 },
    );
  });

  // Feature: possession, Property 3: Typo boundary is exactly edit-distance 1, gated by source length
  // **Validates: Requirements 5.5**
  it('never matches a long-source member with two edits that are not within one edit of any member', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...LONG_MEMBERS),
        editArb,
        editArb,
        ({ setIndex, member }, first, second) => {
          const set = CANDIDATE_SETS[setIndex]!;
          const once = applyEdit(member.normalised, first);
          fc.pre(once.length > 0);
          const reply = applyEdit(once, second);
          fc.pre(reply.length > 0);
          fc.pre(!set.some((c) => levenshteinAtMost1(reply, c.normalised)));
          expect(answerMatches(reply, set)).toBe('none');
        },
      ),
      { numRuns: 300 },
    );
  });
});
