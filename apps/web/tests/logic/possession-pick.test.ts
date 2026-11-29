import { describe, it, expect } from 'vitest';
import { pickRiddles, pickReplacement, type SeenLists } from '../../src/logic/possession-pick';
import { riddlesByTier } from '../../src/logic/possession-bank';
import { LEVEL_SETTINGS, type Level, type Tier } from '../../src/logic/possession-levels';

const EMPTY: SeenLists = { easy: [], medium: [], hard: [] };
const LEVELS: Level[] = ['novice', 'adept', 'nightmare'];
const ids = (tier: Tier): string[] => riddlesByTier(tier).map((r) => r.id);

/** Deterministic random source cycling through fixed values. */
function seq(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length] as number;
}

describe('pickRiddles: tier order (Requirement 6.1)', () => {
  for (const level of LEVELS) {
    it(`${level} returns riddles in its Tier_Pattern`, () => {
      for (const v of [0, 0.3, 0.99]) {
        const game = pickRiddles(level, EMPTY, () => v);
        expect(game.riddles.map((r) => r.tier)).toEqual([...LEVEL_SETTINGS[level].tierPattern]);
      }
    });

    it(`${level} uses three different categories and IDs`, () => {
      const game = pickRiddles(level, EMPTY, seq(0.1, 0.5, 0.9, 0.2));
      expect(new Set(game.riddles.map((r) => r.category)).size).toBe(3);
      expect(new Set(game.riddles.map((r) => r.id)).size).toBe(3);
    });
  }

  it('is the same for the same random source and seen lists', () => {
    const a = pickRiddles('adept', EMPTY, seq(0.2, 0.7, 0.4));
    const b = pickRiddles('adept', EMPTY, seq(0.2, 0.7, 0.4));
    expect(a).toEqual(b);
  });

  it('is safe for out-of-range random values', () => {
    for (const v of [-1, 1, 5, NaN]) {
      const game = pickRiddles('nightmare', EMPTY, () => v);
      expect(game.riddles).toHaveLength(3);
    }
  });
});

describe('pickRiddles: seen lists (Requirement 6.3, 6.4)', () => {
  it('skips seen riddles while unseen ones remain and keeps the lists', () => {
    const seen: SeenLists = { easy: ids('easy').slice(1), medium: [], hard: [] };
    // Adept has one easy riddle, so the single unseen one is taken without a reset.
    const game = pickRiddles('adept', seen, () => 0);
    expect(game.riddles[0].id).toBe(ids('easy')[0]);
    expect(game.seenLists).toEqual(seen);
  });

  it('resets a fully seen tier to empty and still returns a riddle of it', () => {
    const seen: SeenLists = { easy: ids('easy'), medium: ids('medium').slice(0, 2), hard: [] };
    const game = pickRiddles('novice', seen, seq(0.4));
    expect(game.seenLists.easy).toEqual([]);
    expect(game.seenLists.medium).toEqual(seen.medium);
    expect(game.riddles[0].tier).toBe('easy');
    expect(game.riddles[1].tier).toBe('easy');
    expect(game.riddles[0].id).not.toBe(game.riddles[1].id);
  });

  it('resets each fully seen tier of a level', () => {
    const seen: SeenLists = { easy: ids('easy'), medium: ids('medium'), hard: ids('hard') };
    const game = pickRiddles('adept', seen, seq(0.6));
    expect(game.seenLists).toEqual(EMPTY);
    expect(game.riddles.map((r) => r.tier)).toEqual(['easy', 'medium', 'hard']);
  });

  it('does not mutate the seen lists passed in', () => {
    const seen: SeenLists = { easy: ids('easy'), medium: [], hard: [] };
    const copy = JSON.stringify(seen);
    pickRiddles('novice', seen, () => 0.5);
    expect(JSON.stringify(seen)).toBe(copy);
  });
});

describe('pickReplacement (Requirement 6.2, 6.6)', () => {
  it('avoids shown IDs and shown categories', () => {
    const first = pickRiddles('novice', EMPTY, () => 0);
    const shown = [...first.riddles];
    for (const v of [0, 0.25, 0.5, 0.75, 0.999]) {
      const rep = pickReplacement(
        'medium',
        shown.map((r) => r.id),
        shown.map((r) => r.category),
        EMPTY,
        () => v,
      );
      expect(rep.riddle.tier).toBe('medium');
      expect(shown.map((r) => r.id)).not.toContain(rep.riddle.id);
      expect(shown.map((r) => r.category)).not.toContain(rep.riddle.category);
    }
  });

  it('skips seen riddles while unseen ones remain', () => {
    const [keep, ...rest] = ids('hard');
    const seen: SeenLists = { easy: [], medium: [], hard: rest };
    const rep = pickReplacement('hard', [], [], seen, () => 0.9);
    expect(rep.riddle.id).toBe(keep);
    expect(rep.seenLists).toEqual(seen);
  });

  it('resets the tier when everything usable is seen, still avoiding shown ones', () => {
    const lost = riddlesByTier('easy')[0]!;
    const seen: SeenLists = { easy: ids('easy'), medium: ['M1'], hard: [] };
    const rep = pickReplacement('easy', [lost.id], [lost.category], seen, () => 0.5);
    expect(rep.seenLists.easy).toEqual([]);
    expect(rep.seenLists.medium).toEqual(['M1']);
    expect(rep.riddle.id).not.toBe(lost.id);
    expect(rep.riddle.category).not.toBe(lost.category);
  });

  it('resets when the only unseen riddles are in a shown category', () => {
    const shownCat = riddlesByTier('easy')[0]!.category;
    const inCat = riddlesByTier('easy').filter((r) => r.category === shownCat).map((r) => r.id);
    const seen: SeenLists = {
      easy: ids('easy').filter((id) => !inCat.includes(id)),
      medium: [],
      hard: [],
    };
    const rep = pickReplacement('easy', [], [shownCat], seen, () => 0);
    expect(rep.seenLists.easy).toEqual([]);
    expect(rep.riddle.category).not.toBe(shownCat);
  });
});
