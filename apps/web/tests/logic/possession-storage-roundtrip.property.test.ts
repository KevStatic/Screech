import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  parseBestTimeMs,
  parseDemonName,
  parseLevel,
  parseSeenList,
  serializeBestTimeMs,
  serializeDemonName,
  serializeLevel,
  serializeSeenList,
} from '../../src/logic/possession-storage';
import { riddlesByTier } from '../../src/logic/possession-bank';
import { NAME_LISTS } from '../../src/logic/possession-names';
import type { Level, Tier } from '../../src/logic/possession-levels';

const levelArb = fc.constantFrom<Level>('novice', 'adept', 'nightmare');
const tierArb = fc.constantFrom<Tier>('easy', 'medium', 'hard');

const seenArb = tierArb.chain((tier) =>
  fc
    .uniqueArray(fc.constantFrom(...riddlesByTier(tier).map((r) => r.id)))
    .map((ids) => ({ tier, ids })),
);

const demonArb = levelArb.chain((level) =>
  fc.constantFrom(...NAME_LISTS[level]).map((name) => ({ level, name })),
);

// Finite, non-negative times; -0 is folded into 0.
const bestTimeArb = fc
  .double({ min: 0, max: 1e12, noNaN: true, noDefaultInfinity: true })
  .map((n) => (n === 0 ? 0 : n));

describe('possession storage round-trip', () => {
  // Feature: possession, Property 18: Stored_Value round-trip
  // **Validates: Requirements 16.4**
  it('parse(serialize(v)) equals v for Level', () => {
    fc.assert(
      fc.property(levelArb, (level) => {
        expect(parseLevel(serializeLevel(level))).toBe(level);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: possession, Property 18: Stored_Value round-trip
  // **Validates: Requirements 16.4**
  it('parse(serialize(v)) equals v for a Seen_List of valid IDs', () => {
    fc.assert(
      fc.property(seenArb, ({ tier, ids }) => {
        expect(parseSeenList(serializeSeenList(ids), tier)).toEqual(ids);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: possession, Property 18: Stored_Value round-trip
  // **Validates: Requirements 16.4**
  it('parse(serialize(v)) equals v for Demon_Name', () => {
    fc.assert(
      fc.property(demonArb, ({ level, name }) => {
        expect(parseDemonName(serializeDemonName(name), level)).toBe(name);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: possession, Property 18: Stored_Value round-trip
  // **Validates: Requirements 16.4**
  it('parse(serialize(v)) equals v for Best_Time', () => {
    fc.assert(
      fc.property(bestTimeArb, (ms) => {
        expect(parseBestTimeMs(serializeBestTimeMs(ms))).toBe(ms);
      }),
      { numRuns: 100 },
    );
  });
});
