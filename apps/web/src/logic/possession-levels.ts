/**
 * Possession level settings: one constant table (Requirement 3).
 * Pure data, no clock, storage or random source.
 */

export type Level = 'novice' | 'adept' | 'nightmare';
export type Tier = 'easy' | 'medium' | 'hard';

export interface HintRule {
  /** Number of wrong answers (1 or 2) after which this hint is shown. */
  readonly afterWrongAnswers: 1 | 2;
  readonly kind: 'first-letter' | 'pattern';
}

export interface LevelSettings {
  /** Tiers of the three riddles, in order. */
  readonly tierPattern: readonly [Tier, Tier, Tier];
  /** Largest number of times the demon screeches one riddle. */
  readonly screechLimit: number;
  /** Which hint appears after which wrong answer. Empty means no hints. */
  readonly hintPlan: readonly HintRule[];
  /** Strikes that fill the Possession_Meter. */
  readonly strikeLimit: number;
  /** Fewest letters in a demon name of this level. */
  readonly nameMinLetters: number;
  /** Most letters in a demon name of this level, or null for no upper bound. */
  readonly nameMaxLetters: number | null;
  readonly fragmentDisplay: 'positioned' | 'reveal-order';
}

export const LEVEL_SETTINGS: Readonly<Record<Level, LevelSettings>> = {
  novice: {
    tierPattern: ['easy', 'easy', 'medium'],
    screechLimit: 5,
    hintPlan: [
      { afterWrongAnswers: 1, kind: 'first-letter' },
      { afterWrongAnswers: 2, kind: 'pattern' },
    ],
    strikeLimit: 3,
    nameMinLetters: 4,
    nameMaxLetters: 4,
    fragmentDisplay: 'positioned',
  },
  adept: {
    tierPattern: ['easy', 'medium', 'hard'],
    screechLimit: 4,
    hintPlan: [{ afterWrongAnswers: 2, kind: 'pattern' }],
    strikeLimit: 3,
    nameMinLetters: 5,
    nameMaxLetters: 6,
    fragmentDisplay: 'reveal-order',
  },
  nightmare: {
    tierPattern: ['medium', 'hard', 'hard'],
    screechLimit: 3,
    hintPlan: [],
    strikeLimit: 2,
    nameMinLetters: 7,
    nameMaxLetters: null,
    fragmentDisplay: 'reveal-order',
  },
};
