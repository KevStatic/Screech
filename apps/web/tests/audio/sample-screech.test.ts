import { describe, expect, it } from 'vitest';
import { loadEngine } from '../../src/audio/engine';
import { decodeSamples, makeSampleScreech } from '../../src/audio/sample-screech';
import { SAMPLE_TEXT } from '../../src/logic/landing';
import type { GgwaveEngine } from '../../src/audio/engine';

describe('sample screech with the real ggwave engine', () => {
  for (const rate of [44100, 48000]) {
    it(`decodes the exact sample text from its own samples at ${rate} Hz`, async () => {
      const loaded = await loadEngine(rate);
      if (!loaded.ok) throw new Error(loaded.message);
      const made = makeSampleScreech(loaded.engine, rate);
      if (!made.ok) throw new Error(made.message);
      expect(made.text).toBe(SAMPLE_TEXT);
      expect(made.text).toBe('The dead can text now.');
      expect(made.samples.length).toBeGreaterThan(rate / 2);
    }, 60_000);
  }
  it('the samples it returns decode again, so what plays is what was decoded', async () => {
    const loaded = await loadEngine(48000);
    if (!loaded.ok) throw new Error(loaded.message);
    const made = makeSampleScreech(loaded.engine, 48000);
    if (!made.ok) throw new Error(made.message);
    expect(decodeSamples(loaded.engine, made.samples, 48000)).not.toBeNull();
  }, 60_000);
});

describe('sample screech failure', () => {
  const deaf: GgwaveEngine = { encode: () => new Float32Array(9000), decode: () => null };
  it('reports a plain message when nothing decodes', () => {
    const made = makeSampleScreech(deaf, 48000);
    expect(made.ok).toBe(false);
  });
  it('never throws when the engine does', () => {
    const broken: GgwaveEngine = {
      encode: () => {
        throw new Error('boom');
      },
      decode: () => null,
    };
    expect(makeSampleScreech(broken, 48000).ok).toBe(false);
  });
});
