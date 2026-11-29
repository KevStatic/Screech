import type { DecodedPacket, Result } from '@screech/core';

/** How the Possession game treats one decoded packet. */
export type PossessionDecode =
  | { readonly kind: 'answer'; readonly text: string }
  /** A packet that is not text: show "The demon only hears words." */
  | { readonly kind: 'wrong-type' }
  | { readonly kind: 'ignore' };

const IGNORE: PossessionDecode = { kind: 'ignore' };
const WRONG_TYPE: PossessionDecode = { kind: 'wrong-type' };

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Classifies a decode result during a Possession game. Decode failures, multipart
 * packets and byte-identical copies of the device's own last screech are ignored;
 * a text packet is an answer; any other type is wrong-type. Never throws, no clock.
 */
export function possessionRoute(
  result: Result<DecodedPacket>,
  lastSentBytes: readonly Uint8Array[],
  decodedBytes: Uint8Array,
): PossessionDecode {
  try {
    for (const sent of lastSentBytes) {
      if (sameBytes(sent, decodedBytes)) return IGNORE;
    }
    const r: unknown = result;
    if (typeof r !== 'object' || r === null) return IGNORE;
    const candidate = r as { ok?: unknown; value?: unknown };
    if (candidate.ok !== true) return IGNORE;
    const value = candidate.value;
    if (typeof value !== 'object' || value === null) return IGNORE;
    const packet = value as { multipart?: unknown; type?: unknown; payload?: unknown };
    if (packet.multipart !== false) return IGNORE;
    if (packet.type !== 'text') return WRONG_TYPE;
    const payload = packet.payload as { text?: unknown } | null;
    if (typeof payload !== 'object' || payload === null) return IGNORE;
    return typeof payload.text === 'string' ? { kind: 'answer', text: payload.text } : IGNORE;
  } catch {
    return IGNORE;
  }
}
