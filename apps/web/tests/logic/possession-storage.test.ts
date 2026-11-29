import { describe, it, expect } from 'vitest';
import { riddlesByTier } from '../../src/logic/possession-bank';
import { NAME_LISTS } from '../../src/logic/possession-names';
import {
  LEVEL_KEY,
  bestKey,
  demonKey,
  parseBestTimeMs,
  parseDemonName,
  parseLevel,
  parseSeenList,
  seenKey,
  serializeBestTimeMs,
  serializeDemonName,
  serializeLevel,
  serializeSeenList,
} from '../../src/logic/possession-storage';

describe('storage keys (Requirement 16.1)', () => {
  it('uses the documented key names', () => {
    expect(LEVEL_KEY).toBe('screech.possession.level');
    expect(seenKey('easy')).toBe('screech.possession.seen.easy');
    expect(seenKey('hard')).toBe('screech.possession.seen.hard');
    expect(demonKey('adept')).toBe('screech.possession.demon.adept');
    expect(bestKey('nightmare')).toBe('screech.possession.best.nightmare');
  });
});

describe('parseLevel (Requirements 16.2, 16.6)', () => {
  it('accepts the three Levels', () => {
    expect(parseLevel('novice')).toBe('novice');
    expect(parseLevel('adept')).toBe('adept');
    expect(parseLevel('nightmare')).toBe('nightmare');
  });
  it('defaults to novice for missing, unknown or wrong-case values', () => {
    expect(parseLevel(null)).toBe('novice');
    expect(parseLevel('')).toBe('novice');
    expect(parseLevel('expert')).toBe('novice');
    expect(parseLevel('ADEPT')).toBe('novice');
    expect(parseLevel('"adept"')).toBe('novice');
  });
  it('round-trips', () => {
    expect(parseLevel(serializeLevel('nightmare'))).toBe('nightmare');
  });
});

describe('parseSeenList (Requirements 16.2, 16.6)', () => {
  const easy = riddlesByTier('easy').map((r) => r.id);
  const hard = riddlesByTier('hard').map((r) => r.id);

  it('returns [] for missing or malformed input', () => {
    expect(parseSeenList(null, 'easy')).toEqual([]);
    expect(parseSeenList('', 'easy')).toEqual([]);
    expect(parseSeenList('{not json', 'easy')).toEqual([]);
    expect(parseSeenList('[', 'easy')).toEqual([]);
  });
  it('returns [] when the JSON is not an array', () => {
    expect(parseSeenList('{}', 'easy')).toEqual([]);
    expect(parseSeenList('"E1"', 'easy')).toEqual([]);
    expect(parseSeenList('42', 'easy')).toEqual([]);
    expect(parseSeenList('null', 'easy')).toEqual([]);
  });
  it('drops entries that are not strings', () => {
    const raw = JSON.stringify([1, null, {}, [easy[0]], easy[1]]);
    expect(parseSeenList(raw, 'easy')).toEqual([easy[1]]);
  });
  it('drops IDs that are unknown or belong to another tier', () => {
    const raw = JSON.stringify([easy[0], hard[0], 'ZZZ', easy[1]]);
    expect(parseSeenList(raw, 'easy')).toEqual([easy[0], easy[1]]);
    expect(parseSeenList(raw, 'hard')).toEqual([hard[0]]);
  });
  it('removes duplicates and keeps first-seen order', () => {
    const raw = JSON.stringify([easy[2], easy[0], easy[2]]);
    expect(parseSeenList(raw, 'easy')).toEqual([easy[2], easy[0]]);
  });
  it('round-trips valid IDs', () => {
    const ids = easy.slice(0, 3);
    expect(parseSeenList(serializeSeenList(ids), 'easy')).toEqual(ids);
  });
});

describe('parseDemonName (Requirements 16.2, 16.6)', () => {
  const name = NAME_LISTS.adept[0] as string;

  it('returns null for missing or empty input', () => {
    expect(parseDemonName(null, 'adept')).toBeNull();
    expect(parseDemonName('', 'adept')).toBeNull();
  });
  it('returns null for names not in the list', () => {
    expect(parseDemonName('Not A Demon', 'adept')).toBeNull();
    expect(parseDemonName(JSON.stringify(name), 'adept')).toBeNull();
  });
  it('returns null for a name from another Level list only', () => {
    const foreign = NAME_LISTS.novice.find((n) => !NAME_LISTS.nightmare.includes(n));
    if (foreign !== undefined) expect(parseDemonName(foreign, 'nightmare')).toBeNull();
  });
  it('accepts a listed name and round-trips', () => {
    expect(parseDemonName(name, 'adept')).toBe(name);
    expect(parseDemonName(serializeDemonName(name), 'adept')).toBe(name);
  });
});

describe('parseBestTimeMs (Requirements 16.2, 16.6)', () => {
  it('returns null for missing or blank input', () => {
    expect(parseBestTimeMs(null)).toBeNull();
    expect(parseBestTimeMs('')).toBeNull();
    expect(parseBestTimeMs('   ')).toBeNull();
  });
  it('returns null for non-numeric, non-finite or negative values', () => {
    expect(parseBestTimeMs('abc')).toBeNull();
    expect(parseBestTimeMs('12px')).toBeNull();
    expect(parseBestTimeMs('NaN')).toBeNull();
    expect(parseBestTimeMs('Infinity')).toBeNull();
    expect(parseBestTimeMs('-1')).toBeNull();
    expect(parseBestTimeMs('{"ms":5}')).toBeNull();
  });
  it('accepts zero and positive numbers and round-trips', () => {
    expect(parseBestTimeMs('0')).toBe(0);
    expect(parseBestTimeMs('93500')).toBe(93500);
    expect(parseBestTimeMs(serializeBestTimeMs(123456))).toBe(123456);
  });
});

describe('wrong-type input never throws (Requirement 16.6)', () => {
  it('handles non-string values passed at runtime', () => {
    const bad = [undefined, 5, {}, []] as unknown as string[];
    for (const v of bad) {
      expect(parseLevel(v)).toBe('novice');
      expect(parseSeenList(v, 'easy')).toEqual([]);
      expect(parseDemonName(v, 'novice')).toBeNull();
      expect(parseBestTimeMs(v)).toBeNull();
    }
  });
});
