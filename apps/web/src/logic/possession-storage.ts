import { riddlesByTier } from './possession-bank';
import type { Level, Tier } from './possession-levels';
import { NAME_LISTS } from './possession-names';

/**
 * Pure parse and serialize helpers for the Possession values kept in local
 * storage. Every parser is total: missing or invalid input gives the stated
 * default and nothing throws. Storage itself is never touched here; callers
 * pass the raw string and wrap their own getItem/setItem calls in try.
 */

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const LEVEL_KEY = 'screech.possession.level';

export function seenKey(tier: Tier): string {
  return `screech.possession.seen.${tier}`;
}

export function demonKey(level: Level): string {
  return `screech.possession.demon.${level}`;
}

export function bestKey(level: Level): string {
  return `screech.possession.best.${level}`;
}

/** Saved Level, or 'novice' when missing or not one of the three Levels. */
export function parseLevel(raw: string | null): Level {
  return raw === 'novice' || raw === 'adept' || raw === 'nightmare' ? raw : 'novice';
}

export function serializeLevel(level: Level): string {
  return level;
}

/**
 * Riddle IDs seen in this Tier. Returns [] for anything that is not a JSON
 * array, and drops entries that are not the ID of a riddle in that Tier's bank.
 * Duplicates are removed, keeping the first.
 */
export function parseSeenList(raw: string | null, tier: Tier): readonly string[] {
  try {
    if (typeof raw !== 'string') return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = new Set(riddlesByTier(tier).map((riddle) => riddle.id));
    const out: string[] = [];
    for (const item of parsed as unknown[]) {
      if (typeof item === 'string' && valid.has(item) && !out.includes(item)) out.push(item);
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeSeenList(ids: readonly string[]): string {
  return JSON.stringify(ids);
}

/** Saved Demon_Name, or null when missing or not in that Level's name list. */
export function parseDemonName(raw: string | null, level: Level): string | null {
  try {
    if (typeof raw !== 'string') return null;
    return NAME_LISTS[level].includes(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function serializeDemonName(name: string): string {
  return name;
}

/** Best time in milliseconds, or null when missing, not a number, non-finite or negative. */
export function parseBestTimeMs(raw: string | null): number | null {
  try {
    if (typeof raw !== 'string' || raw.trim().length === 0) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

export function serializeBestTimeMs(ms: number): string {
  return String(ms);
}
