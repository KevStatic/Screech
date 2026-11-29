import { decode, encode } from '@screech/core';
import type { GgwaveEngine } from './engine';
import { CHUNK_SIZE, EMPTY_CHUNKER, pushSamples } from '../logic/sample-chunker';
import { SAMPLE_TEXT } from '../logic/landing';

export type SampleScreech =
  | { readonly ok: true; readonly samples: Float32Array; readonly text: string }
  | { readonly ok: false; readonly message: string };

export const MSG_SAMPLE_FAILED = 'The sample screech could not be made.';

/**
 * Feeds samples to the decoder in CHUNK_SIZE chunks, as the microphone path does, and
 * returns the first packet it finds. Silence is appended so the last frame flushes.
 */
export function decodeSamples(
  engine: Pick<GgwaveEngine, 'decode'>,
  samples: Float32Array,
  sampleRate: number,
): Uint8Array | null {
  const padded = new Float32Array(samples.length + sampleRate + CHUNK_SIZE);
  padded.set(samples, 0);
  let state = EMPTY_CHUNKER;
  const pushed = pushSamples(state, padded);
  state = pushed.state;
  for (const chunk of pushed.chunks) {
    const bytes = engine.decode(chunk);
    if (bytes !== null) return bytes;
  }
  return null;
}

/**
 * Encodes the sample Packet with the engine, then decodes the very same samples.
 * `samples` is what the speakers play; `text` is what the decoder read back from them.
 * Never throws.
 */
export function makeSampleScreech(engine: GgwaveEngine, sampleRate: number): SampleScreech {
  try {
    const packet = encode({ type: 'text', text: SAMPLE_TEXT });
    if (!packet.ok) return { ok: false, message: MSG_SAMPLE_FAILED };
    const samples = engine.encode(packet.value);
    // The decoder gets its own copy, so playback and decoding never share a buffer.
    const bytes = decodeSamples(engine, samples.slice(), sampleRate);
    if (bytes === null) return { ok: false, message: MSG_SAMPLE_FAILED };
    const message = decode(bytes);
    if (!message.ok || message.value.multipart) return { ok: false, message: MSG_SAMPLE_FAILED };
    const payload = message.value.payload;
    if (payload.type !== 'text') return { ok: false, message: MSG_SAMPLE_FAILED };
    return { ok: true, samples, text: payload.text };
  } catch {
    return { ok: false, message: MSG_SAMPLE_FAILED };
  }
}
