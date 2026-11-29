/**
 * Possession hints (Requirements 8.1, 8.2).
 * Pure string functions on the Primary_Answer as written in the bank.
 */

function lettersOf(answer: string): string[] {
  return Array.from(answer).filter((ch) => ch.toLowerCase() !== ch.toUpperCase());
}

/** First letter in capitals: `candle` gives `C`. */
export function firstLetterHint(primaryAnswer: string): string {
  const letters = lettersOf(primaryAnswer);
  return letters.length === 0 ? '' : letters[0].toUpperCase();
}

/**
 * One token per letter, space separated. First and last letters are shown
 * in capitals, the rest are underscores: `candle` gives `C _ _ _ _ E`.
 */
export function patternHint(primaryAnswer: string): string {
  const letters = lettersOf(primaryAnswer);
  const last = letters.length - 1;
  return letters
    .map((ch, i) => (i === 0 || i === last ? ch.toUpperCase() : '_'))
    .join(' ');
}
