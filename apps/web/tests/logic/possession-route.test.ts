import { describe, it, expect } from 'vitest';
import type { DecodedPacket, PacketType, Payload, Result } from '@screech/core';
import { possessionRoute } from '../../src/logic/possession-route';

// Requirements 10.5, 10.8, 10.9
const flags = { sealed: false, compressed: false, multipart: false };
const bytes = new Uint8Array([1, 2, 3]);

function ok(payload: Payload): Result<DecodedPacket> {
  return {
    ok: true,
    value: { multipart: false, type: payload.type as PacketType, flags, payload },
  } as Result<DecodedPacket>;
}

describe('possessionRoute', () => {
  it('treats a text packet as an answer', () => {
    expect(possessionRoute(ok({ type: 'text', text: 'hello' }), [], bytes)).toEqual({
      kind: 'answer',
      text: 'hello',
    });
  });

  const nonText: Payload[] = [
    { type: 'url', url: 'https://example.com' },
    { type: 'wifi', ssid: 'net', password: 'pw', security: 'wpa' },
    { type: 'contact', text: 'Ann' },
    { type: 'checkin', text: 'CODE' },
    { type: 'hunt-clue', text: 'clue' },
  ];
  for (const p of nonText) {
    it(`reports ${p.type} as wrong-type`, () => {
      expect(possessionRoute(ok(p), [], bytes)).toEqual({ kind: 'wrong-type' });
    });
  }

  it('ignores a decode failure', () => {
    const fail = { ok: false, error: { code: 'bad' } } as unknown as Result<DecodedPacket>;
    expect(possessionRoute(fail, [], bytes)).toEqual({ kind: 'ignore' });
  });

  it('ignores a multipart packet', () => {
    const r = {
      ok: true,
      value: {
        multipart: true,
        type: 'text',
        flags: { ...flags, multipart: true },
        body: new Uint8Array([9]),
      },
    } as Result<DecodedPacket>;
    expect(possessionRoute(r, [], bytes)).toEqual({ kind: 'ignore' });
  });

  it('ignores a byte-identical copy of its own last screech, even a text one', () => {
    const own = [new Uint8Array([7, 7]), new Uint8Array([1, 2, 3])];
    expect(possessionRoute(ok({ type: 'text', text: 'echo' }), own, bytes)).toEqual({
      kind: 'ignore',
    });
  });

  it('does not treat different bytes of the same length as an echo', () => {
    const own = [new Uint8Array([1, 2, 4])];
    expect(possessionRoute(ok({ type: 'text', text: 'x' }), own, bytes)).toEqual({
      kind: 'answer',
      text: 'x',
    });
  });

  it('does not throw on malformed input', () => {
    expect(possessionRoute(undefined as unknown as Result<DecodedPacket>, [], bytes)).toEqual({
      kind: 'ignore',
    });
  });
});
