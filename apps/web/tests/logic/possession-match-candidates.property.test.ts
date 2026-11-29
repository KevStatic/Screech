import { describe, it } from 'vitest';
import fc from 'fast-check';
import { RIDDLE_BANK } from '../../src/logic/possession-bank';
import { NAME_LISTS } from '../../src/logic/possession-names';
import {
  answerMatches,
  candidatesForName,
  candidatesForRiddle,
} from '../../src/logic/possession-match';

const riddleArb = fc.constantFrom(...RIDDLE_BANK);
const nameArb = fc.constantFrom(
  ...NAME_LISTS.novice,
  ...NAME_LISTS.adept,
  ...NAME_LISTS.nightmare,
);

describe('possession candidate-set membership', () => {
  // Feature: possession, Property 4: Candidate Set membership always matches
  // **Validates: Requirements 5.7, 5.8, 5.10**
  it('matches every riddle primary, alternative, primary+s and primary+es', () => {
    fc.assert(
      fc.property(riddleArb, (riddle) => {
        const candidates = candidatesForRiddle(riddle);
        const replies = [
          riddle.primaryAnswer,
          ...riddle.alternatives,
          `${riddle.primaryAnswer}s`,
          `${riddle.primaryAnswer}es`,
        ];
        return replies.every((reply) => answerMatches(reply, candidates) !== 'none');
      }),
      { numRuns: 100 },
    );
  });

  // Feature: possession, Property 4: Candidate Set membership always matches
  // **Validates: Requirements 5.7, 5.8, 5.10**
  it('matches every demon name in the three name lists', () => {
    fc.assert(
      fc.property(nameArb, (name) => {
        return answerMatches(name, candidatesForName(name)) !== 'none';
      }),
      { numRuns: 100 },
    );
  });
});
