/**
 * Possession demon names (Requirement 7).
 * Pure: the random source is a parameter; no clock or storage.
 */

import type { Level } from './possession-levels';

/** The eight demon names of each level (Requirement 7.1). */
export const NAME_LISTS: Readonly<Record<Level, readonly string[]>> = {
  novice: ['Bael', 'Amon', 'Buer', 'Ipos', 'Bune', 'Gaap', 'Raum', 'Caim'],
  adept: ['Marbas', 'Botis', 'Furfur', 'Stolas', 'Vepar', 'Zagan', 'Orias', 'Murmur'],
  nightmare: [
    'Andromalius',
    'Andrealphus',
    'Decarabia',
    'Dantalion',
    'Marchosias',
    'Naberius',
    'Amdusias',
    'Forneus',
  ],
};

/** Ars Goetia number of each demon name (Appendix B), for "demon N of 72". */
export const GOETIA_NUMBERS: Readonly<Record<string, number>> = {
  Bael: 1,
  Amon: 7,
  Buer: 10,
  Ipos: 22,
  Bune: 26,
  Gaap: 33,
  Raum: 40,
  Caim: 53,
  Marbas: 5,
  Botis: 17,
  Furfur: 34,
  Stolas: 36,
  Vepar: 42,
  Zagan: 61,
  Orias: 59,
  Murmur: 54,
  Andromalius: 72,
  Andrealphus: 65,
  Decarabia: 69,
  Dantalion: 71,
  Marchosias: 35,
  Naberius: 24,
  Amdusias: 67,
  Forneus: 30,
};

/**
 * Choose a demon name of the level at random, never `excludeName`
 * (Requirement 7.2). `random` returns a number in [0, 1).
 */
export function pickDemonName(
  level: Level,
  excludeName: string | null,
  random: () => number,
): string {
  const list = NAME_LISTS[level];
  const pool = list.filter((name) => name !== excludeName);
  const choices = pool.length > 0 ? pool : list;
  const index = Math.min(choices.length - 1, Math.max(0, Math.floor(random() * choices.length)));
  return choices[index] as string;
}
