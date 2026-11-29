import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  parseBestTimeMs,
  parseDemonName,
  parseLevel,
  parseSeenList,
} from '../../src/logic/possession-storage';
import { riddlesByTier } from '../../src/logic/possession-bank';
import { NAME_LISTS } from '../../src/logic/possession-names';
import type { Level, Tier } from '../../src/logic/possession-levels';

const levelArb = fc.constantFrom<Level>('novice', 'adept', 'nightmare');
const tierArb = fc.constantFrom<Tier>('easy', 'medium', 'hard');

// Arbitrary strings, null, JSON-shaped text and near-valid values.
const rawArb: fc.Arbitrary<string | null> = fc.oneof(
  fc.string({ maxLength: 60 }),
  fc.string({ unit: 'binary', maxLength: 40 }),
  fc.constant(null),
  fc.json(),
  fc.jsonValue().map((v) => JSON.stringify(v)),
  fc.array(fc.string({ maxLength: 6 }), { maxLength: 8 }).map((a) => JSON.stringify(a)),
  fc.constantFrom('novice', 'adept', 'nightmare', 'E1', '[', '["E1"', 'NaN', 'Infinity', '-1', '1e999', ''),
);

describe('possession storage parsers are total', () => {
  // Feature: possession, Property 17: Stored_Value parsers are total and never throw
  // **Validates: Requirements 16.2, 16.3, 16.6**
  it('parseLevel never throws and returns one of the three Levels', () => {
    fc.assert(
      fc.property(rawArb, (raw) => {
        const level = parseLevel(raw);
        expect(['novice', 'adept', 'nightmare']).toContain(level);
        if (!['novice', 'adept', 'nightmare'].includes(raw ?? '')) expect(level).toBe('novice');
      }),
      { numRuns: 100 },
    );
  });

  // Feature: possession, Property 17: Stored_Value parsers are total and never throw
  // **Validates: Requirements 16.2, 16.3, 16.6**
  it('parseSeenList never throws and only returns unique IDs from that Tier bank', () => {
    fc.assert(
      fc.property(rawArb, tierArb, (raw, tier) => {
        const ids = parseSeenList(raw, tier);
        const valid = new Set(riddlesByTier(tier).map((r) => r.id));
        expect(Array.isArray(ids)).toBe(true);
        for (const id of ids) expect(valid.has(id)).toBe(true);
        expect(new Set(ids).size).toBe(ids.length);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: possession, Property 17: Stored_Value parsers are total and never throw
  // **Validates: Requirements 16.2, 16.3, 16.6**
  it('parseDemonName never throws and returns null or a name from the Level list', () => {
    fc.assert(
      fc.property(rawArb, levelArb, (raw, level) => {
        const name = parseDemonName(raw, level);
        if (name !== null) expect(NAME_LISTS[level]).toContain(name);
        else expect(raw === null || !NAME_LISTS[level].includes(raw)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: possession, Property 17: Stored_Value parsers are total and never throw
  // **Validates: Requirements 16.2, 16.3, 16.6**
  it('parseBestTimeMs never throws and returns null or a finite non-negative number', () => {
    fc.assert(
      fc.property(rawArb, (raw) => {
        const ms = parseBestTimeMs(raw);
        if (ms !== null) {
          expect(Number.isFinite(ms)).toBe(true);
          expect(ms).toBeGreaterThanOrEqual(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
