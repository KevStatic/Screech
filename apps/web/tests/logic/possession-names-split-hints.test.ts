import { describe, it, expect } from 'vitest';
import { NAME_LISTS, GOETIA_NUMBERS, pickDemonName } from '../../src/logic/possession-names';
import { splitName } from '../../src/logic/possession-split';
import { firstLetterHint, patternHint } from '../../src/logic/possession-hints';

describe('NAME_LISTS (Requirements 7.1, 20.2)', () => {
  it('holds the three lists of the requirements, in order', () => {
    expect(NAME_LISTS.novice).toEqual(['Bael', 'Amon', 'Buer', 'Ipos', 'Bune', 'Gaap', 'Raum', 'Caim']);
    expect(NAME_LISTS.adept).toEqual([
      'Marbas', 'Botis', 'Furfur', 'Stolas', 'Vepar', 'Zagan', 'Orias', 'Murmur',
    ]);
    expect(NAME_LISTS.nightmare).toEqual([
      'Andromalius', 'Andrealphus', 'Decarabia', 'Dantalion',
      'Marchosias', 'Naberius', 'Amdusias', 'Forneus',
    ]);
  });

  it('holds eight ASCII-letter names per list', () => {
    for (const list of Object.values(NAME_LISTS)) {
      expect(list).toHaveLength(8);
      for (const name of list) expect(name).toMatch(/^[A-Za-z]+$/);
    }
  });

  it('gives Nightmare names 7 or more letters', () => {
    for (const name of NAME_LISTS.nightmare) expect(name.length).toBeGreaterThanOrEqual(7);
  });
});

describe('GOETIA_NUMBERS (Appendix B)', () => {
  it('matches the table', () => {
    expect(GOETIA_NUMBERS).toEqual({
      Bael: 1, Amon: 7, Buer: 10, Ipos: 22, Bune: 26, Gaap: 33, Raum: 40, Caim: 53,
      Marbas: 5, Botis: 17, Furfur: 34, Stolas: 36, Vepar: 42, Zagan: 61, Orias: 59, Murmur: 54,
      Andromalius: 72, Andrealphus: 65, Decarabia: 69, Dantalion: 71,
      Marchosias: 35, Naberius: 24, Amdusias: 67, Forneus: 30,
    });
  });

  it('has a distinct number from 1 to 72 for every listed name', () => {
    const names = Object.values(NAME_LISTS).flat();
    const numbers = names.map((n) => GOETIA_NUMBERS[n]);
    expect(numbers.every((n) => Number.isInteger(n) && n >= 1 && n <= 72)).toBe(true);
    expect(new Set(numbers).size).toBe(24);
  });
});

describe('pickDemonName (Requirement 7.2)', () => {
  it('never returns the excluded name', () => {
    for (const name of NAME_LISTS.adept) {
      for (const r of [0, 0.3, 0.5, 0.99]) {
        expect(pickDemonName('adept', name, () => r)).not.toBe(name);
      }
    }
  });
});

describe('splitName (Requirement 7.3)', () => {
  it('splits MARBAS into MA, RB, AS', () => {
    expect(splitName('MARBAS').fragments).toEqual(['MA', 'RB', 'AS']);
  });

  it('splits BAEL into BA, E, L', () => {
    expect(splitName('BAEL').fragments).toEqual(['BA', 'E', 'L']);
  });

  it('splits every listed name into three non-empty pieces that join back', () => {
    for (const name of Object.values(NAME_LISTS).flat()) {
      const [a, b, c] = splitName(name).fragments;
      expect(a.length).toBeGreaterThan(0);
      expect(b.length).toBeGreaterThan(0);
      expect(c.length).toBeGreaterThan(0);
      expect(a + b + c).toBe(name);
      expect(a.length).toBeGreaterThanOrEqual(b.length);
      expect(b.length).toBeGreaterThanOrEqual(c.length);
      expect(a.length - c.length).toBeLessThanOrEqual(1);
    }
  });
});

describe('hints (Requirements 8.1, 8.2)', () => {
  it('shows the first letter in capitals', () => {
    expect(firstLetterHint('candle')).toBe('C');
  });

  it('shows the pattern of candle as C _ _ _ _ E', () => {
    expect(patternHint('candle')).toBe('C _ _ _ _ E');
  });

  it('shows one underscore per inner letter', () => {
    expect(patternHint('moon')).toBe('M _ _ N');
  });
});
