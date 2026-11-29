/**
 * Possession Answer_Matcher. Pure: no clock, no storage, no random source.
 *
 * Normalisation (assumption 1): split on white space, drop a leading article
 * (a, an, the) when another word remains, lowercase, keep only letters a-z.
 * Typo rule (assumption 3): one insertion, deletion or substitution, allowed
 * only for candidates derived from a source word of 5 or more letters.
 */

import type { Riddle } from './possession-bank';

export interface MatchCandidate {
  /** Normalised_Form of this candidate. */
  readonly normalised: string;
  /** Letters of the un-suffixed source word; gates the typo rule. */
  readonly sourceLetters: number;
}

export type MatchResult = 'exact' | 'typo' | 'none';

/** Source words with at least this many letters allow one typo. */
const TYPO_MIN_SOURCE_LETTERS = 5;

const ARTICLES: ReadonlySet<string> = new Set(['a', 'an', 'the']);

function lettersOnly(text: string): string {
  return text.toLowerCase().replace(/[^a-z]/g, '');
}

export function normalise(reply: string): string {
  const words = reply.split(/\s+/).filter((word) => word.length > 0);
  const first = words[0];
  const rest =
    first !== undefined && words.length > 1 && ARTICLES.has(lettersOnly(first))
      ? words.slice(1)
      : words;
  return lettersOnly(rest.join(' '));
}

/** Primary, alternatives, primary + "s" and primary + "es". Alternatives are not pluralised. */
export function candidatesForRiddle(riddle: Riddle): readonly MatchCandidate[] {
  const primary = normalise(riddle.primaryAnswer);
  const out: MatchCandidate[] = [
    { normalised: primary, sourceLetters: primary.length },
    { normalised: `${primary}s`, sourceLetters: primary.length },
    { normalised: `${primary}es`, sourceLetters: primary.length },
  ];
  for (const alternative of riddle.alternatives) {
    const normalised = normalise(alternative);
    out.push({ normalised, sourceLetters: normalised.length });
  }
  return out.filter((candidate) => candidate.normalised.length > 0);
}

/** A Demon_Name has no alternatives and no plurals. */
export function candidatesForName(name: string): readonly MatchCandidate[] {
  const normalised = normalise(name);
  return normalised.length === 0 ? [] : [{ normalised, sourceLetters: normalised.length }];
}

/** True iff the edit distance (insert, delete, substitute) of a and b is 0 or 1. */
export function levenshteinAtMost1(a: string, b: string): boolean {
  const diff = a.length - b.length;
  if (diff > 1 || diff < -1) return false;
  const [longer, shorter] = a.length >= b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < shorter.length && longer[i] === shorter[i]) i += 1;
  if (i === shorter.length) return true; // equal, or one trailing insertion
  if (longer.length === shorter.length) {
    return longer.slice(i + 1) === shorter.slice(i + 1); // substitution
  }
  return longer.slice(i + 1) === shorter.slice(i); // deletion from the longer
}

export function answerMatches(reply: string, candidates: readonly MatchCandidate[]): MatchResult {
  const normalised = normalise(reply);
  if (normalised.length === 0) return 'none';
  if (candidates.some((candidate) => candidate.normalised === normalised)) return 'exact';
  const typo = candidates.some(
    (candidate) =>
      candidate.sourceLetters >= TYPO_MIN_SOURCE_LETTERS &&
      levenshteinAtMost1(normalised, candidate.normalised),
  );
  return typo ? 'typo' : 'none';
}
