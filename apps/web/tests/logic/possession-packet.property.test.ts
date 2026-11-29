import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { decode, encode } from '@screech/core';
import { RIDDLE_BANK } from '../../src/logic/possession-bank';

// Feature: possession, Property 2: Riddle Packet round-trip
// **Validates: Requirements 4.5**
describe('Property 2: Riddle Packet round-trip', () => {
  it('encodes every Riddle_Text as a text Packet of at most 70 bytes that decodes to the same text', () => {
    fc.assert(
      fc.property(fc.constantFrom(...RIDDLE_BANK), (riddle) => {
        const encoded = encode({ type: 'text', text: riddle.text });
        expect(encoded.ok).toBe(true);
        if (!encoded.ok) return;
        expect(encoded.value.length).toBeLessThanOrEqual(70);

        const decoded = decode(encoded.value);
        expect(decoded.ok).toBe(true);
        if (!decoded.ok || decoded.value.multipart) return;
        expect(decoded.value.payload).toEqual({ type: 'text', text: riddle.text });
      }),
      { numRuns: 100 },
    );
  });
});
