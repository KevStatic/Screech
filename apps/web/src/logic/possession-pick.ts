/**
 * Possession riddle picker (Requirement 6).
 * Pure: the random source is a parameter, and nothing reads a clock or storage.
 */

import { riddlesByTier, type Category, type Riddle } from './possession-bank';
import { LEVEL_SETTINGS, type Level, type Tier } from './possession-levels';

/** Riddle IDs already screeched on this device, per Tier. */
export type SeenLists = Readonly<Record<Tier, readonly string[]>>;

export interface PickedGame {
  /** In Tier_Pattern order. */
  readonly riddles: readonly [Riddle, Riddle, Riddle];
  /** Seen lists to store; a Tier whose riddles ran out comes back empty. */
  readonly seenLists: SeenLists;
}

export interface ReplacementPick {
  readonly riddle: Riddle;
  readonly seenLists: SeenLists;
}

/** Choose one item of a non-empty list; the index is clamped so any random() value is safe. */
function choose<T>(items: readonly T[], random: () => number): T {
  const raw = Math.floor(random() * items.length);
  const index = Number.isFinite(raw) ? Math.min(items.length - 1, Math.max(0, raw)) : 0;
  return items[index] as T;
}

/**
 * Shared selection. Draws from unseen riddles of the Tier in a Category not in
 * `excludeCategories` and not in `excludeIds`. When none exist, the Tier's seen
 * list resets to [] and the draw uses any riddle of the Tier that is not in
 * `excludeIds`, in an unused Category.
 */
function pickOne(
  tier: Tier,
  excludeIds: readonly string[],
  excludeCategories: readonly Category[],
  seenLists: SeenLists,
  random: () => number,
): ReplacementPick {
  const all = riddlesByTier(tier);
  const usable = all.filter(
    (r) => !excludeIds.includes(r.id) && !excludeCategories.includes(r.category),
  );
  const seen = seenLists[tier];
  const unseen = usable.filter((r) => !seen.includes(r.id));

  if (unseen.length > 0) {
    return { riddle: choose(unseen, random), seenLists };
  }

  const reset: SeenLists = { ...seenLists, [tier]: [] };
  if (usable.length > 0) {
    return { riddle: choose(usable, random), seenLists: reset };
  }

  // Unreachable with the checked bank (6+ Categories per Tier, at most 3 used).
  // Stay total: relax the Category rule, then the ID rule.
  const relaxed = all.filter((r) => !excludeIds.includes(r.id));
  return { riddle: choose(relaxed.length > 0 ? relaxed : all, random), seenLists: reset };
}

export function pickRiddles(level: Level, seenLists: SeenLists, random: () => number): PickedGame {
  const pattern = LEVEL_SETTINGS[level].tierPattern;
  const ids: string[] = [];
  const categories: Category[] = [];
  const picked: Riddle[] = [];
  let seen = seenLists;

  for (const tier of pattern) {
    const result = pickOne(tier, ids, categories, seen, random);
    picked.push(result.riddle);
    ids.push(result.riddle.id);
    categories.push(result.riddle.category);
    seen = result.seenLists;
  }

  return { riddles: [picked[0], picked[1], picked[2]] as [Riddle, Riddle, Riddle], seenLists: seen };
}

export function pickReplacement(
  tier: Tier,
  excludeIds: readonly string[],
  excludeCategories: readonly Category[],
  seenLists: SeenLists,
  random: () => number,
): ReplacementPick {
  return pickOne(tier, excludeIds, excludeCategories, seenLists, random);
}
