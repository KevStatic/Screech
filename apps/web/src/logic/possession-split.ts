export interface NameSplit {
  /** Three consecutive fragments of the name, longer fragments first. */
  readonly fragments: readonly [string, string, string];
}

/**
 * Splits a Demon_Name of n letters into three consecutive fragments.
 * Each fragment has floor(n / 3) letters, and each of the first (n mod 3)
 * fragments gets one extra letter. MARBAS gives MA, RB, AS; BAEL gives BA, E, L.
 * A name needs at least 3 letters to give three non-empty fragments.
 */
export function splitName(name: string): NameSplit {
  const base = Math.floor(name.length / 3);
  const extra = name.length % 3;
  const len0 = base + (extra > 0 ? 1 : 0);
  const len1 = base + (extra > 1 ? 1 : 0);
  return {
    fragments: [
      name.slice(0, len0),
      name.slice(len0, len0 + len1),
      name.slice(len0 + len1),
    ],
  };
}
