import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { encode } from '@screech/core';
import {
  AUDIO_STOPPED_MESSAGE,
  DECODE_PAUSE_MS,
  LOST_CHOOSING_MS,
  LOST_REVEAL_MS,
  MIC_LOST_MESSAGE,
  NAME_PACKET_TEXT,
  WRONG_TYPE_NOTE,
  usePossession,
  type PossessionApi,
  type PossessionDeps,
} from '../../src/ui/hooks/usePossession';
import type { PlaybackHandle, PlaybackResult } from '../../src/audio/transmit';
import type { CaptureHandlers } from '../../src/audio/capture';
import { MIC_DENIED_MESSAGE } from '../../src/audio/mic';
import { MSG_INSECURE, MSG_UNLOCK_FAILED } from '../../src/ui/screens/Awaken';
import { pickRiddles } from '../../src/logic/possession-pick';
import { pickDemonName } from '../../src/logic/possession-names';
import { LEVEL_SETTINGS } from '../../src/logic/possession-levels';
import { bestKey, LEVEL_KEY } from '../../src/logic/possession-storage';

interface FakeCtx {
  state: 'running' | 'suspended';
  sampleRate: number;
}

interface PlayRecord {
  finish: (r: PlaybackResult) => void;
  stop: ReturnType<typeof vi.fn>;
}

interface Harness {
  readonly deps: PossessionDeps;
  readonly ctx: FakeCtx;
  readonly plays: PlayRecord[];
  readonly rates: number[];
  readonly captures: Array<{ handlers: CaptureHandlers; stop: ReturnType<typeof vi.fn> }>;
  readonly streamStops: ReturnType<typeof vi.fn>;
  readonly hauntPlay: ReturnType<typeof vi.fn>;
  readonly hauntUpdate: ReturnType<typeof vi.fn>;
  readonly store: Map<string, string>;
  readonly order: string[];
  env: { hasWasm: boolean; hasWebAudio: boolean; isSecureContext: boolean; hasGetUserMedia: boolean };
  sound: boolean;
  micResult: () => Promise<unknown>;
  unlockResult: () => Promise<unknown>;
}

const FAKE_STREAM = { getTracks: () => [] as Array<{ stop: () => void }> };

// random() === 0 makes every pick deterministic, so the test can compute the same picks.
const RANDOM = (): number => 0;
const LEVEL = 'novice' as const;

function makeHarness(): Harness {
  const ctx: FakeCtx = { state: 'running', sampleRate: 44100 };
  const plays: PlayRecord[] = [];
  const rates: number[] = [];
  const captures: Harness['captures'] = [];
  const streamStops = vi.fn();
  const hauntPlay = vi.fn();
  const hauntUpdate = vi.fn();
  const store = new Map<string, string>();
  const order: string[] = [];
  const h: Harness = {
    ctx,
    plays,
    rates,
    captures,
    streamStops,
    hauntPlay,
    hauntUpdate,
    store,
    order,
    env: { hasWasm: true, hasWebAudio: true, isSecureContext: true, hasGetUserMedia: true },
    sound: true,
    micResult: () => Promise.resolve({ ok: true, stream: FAKE_STREAM }),
    unlockResult: () =>
      Promise.resolve({ ok: true, ctx: ctx as unknown as AudioContext, sampleRate: ctx.sampleRate }),
    deps: {
      unlockAudio: () => {
        order.push('unlock');
        return h.unlockResult();
      },
      ensureRunning: () => Promise.resolve(),
      currentContext: () => ctx as unknown as AudioContext,
      loadEngine: (rate: number) => {
        rates.push(rate);
        return Promise.resolve({
          ok: true as const,
          engine: { encode: () => new Float32Array(8), decode: () => null },
        });
      },
      openMic: () => {
        order.push('mic');
        return h.micResult();
      },
      startCapture: (_ctx: unknown, _stream: unknown, _decode: unknown, handlers: CaptureHandlers) => {
        const stop = vi.fn();
        captures.push({ handlers, stop });
        return Promise.resolve({ ok: true as const, handle: { stop } });
      },
      playWaveform: () => {
        let finish: (r: PlaybackResult) => void = () => undefined;
        const finished = new Promise<PlaybackResult>((resolve) => {
          finish = resolve;
        });
        const stop = vi.fn();
        plays.push({ finish, stop });
        const handle: PlaybackHandle = { durationSec: 1, elapsedSec: () => 0, stop, finished };
        return handle;
      },
      hauntPlayer: { update: hauntUpdate, play: hauntPlay },
      storage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
      capabilities: () => h.env,
      soundOn: () => h.sound,
      location: () => ({ origin: 'https://screech.test', pathname: '/', hostname: 'screech.test' }),
      now: () => Date.now(),
      random: RANDOM,
      transmitVolume: 10,
    } as unknown as PossessionDeps,
  };
  return h;
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function textBytes(text: string): Uint8Array {
  const r = encode({ type: 'text', text });
  if (!r.ok) throw new Error('encode failed');
  return r.value;
}

function hear(h: Harness, bytes: Uint8Array): void {
  act(() => h.captures[h.captures.length - 1]!.handlers.onPacketBytes(bytes));
}

const RIDDLES = pickRiddles(LEVEL, { easy: [], medium: [], hard: [] }, RANDOM).riddles;
const NAME = pickDemonName(LEVEL, null, RANDOM);

describe('usePossession', () => {
  let h: Harness;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    h = makeHarness();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  function setup(overrides: Partial<PossessionDeps> = {}) {
    return renderHook(() => usePossession({ ...h.deps, ...overrides }));
  }

  /** Taps start and runs until the first screech is playing. */
  async function begin(result: { current: PossessionApi }): Promise<void> {
    act(() => result.current.start.start());
    await advance(300);
    expect(result.current.phase).toBe('table');
  }

  /** Ends the playing screech and waits out the Echo_Guard. */
  async function endScreech(index: number): Promise<void> {
    expect(h.plays.length).toBeGreaterThan(index);
    act(() => h.plays[index]!.finish('ended'));
    await advance(600);
  }

  /** Plays a full winning game with the sound off (no pauses). */
  async function winGame(result: { current: PossessionApi }): Promise<void> {
    h.sound = false;
    await begin(result);
    let n = 0;
    for (const riddle of RIDDLES) {
      await endScreech(n);
      n += 1;
      hear(h, textBytes(riddle.primaryAnswer));
      await advance(300);
    }
    expect(result.current.table.namePhase).toBe(true);
    await endScreech(n);
    hear(h, textBytes(NAME));
    await advance(300);
  }

  describe('start', () => {
    it('unlocks audio and asks for the mic inside the tap, before any await', () => {
      const { result } = setup();
      act(() => {
        result.current.start.start();
        expect(h.order).toEqual(['unlock', 'mic']);
      });
    });

    it('shows the refusal in plain words, then a retry tap starts the game (2.9)', async () => {
      h.micResult = () => Promise.resolve({ ok: false, reason: 'denied', message: MIC_DENIED_MESSAGE });
      const { result } = setup();
      act(() => result.current.start.start());
      await advance(100);
      expect(result.current.phase).toBe('start');
      expect(result.current.start.error).toBe(MIC_DENIED_MESSAGE);
      expect(result.current.start.starting).toBe(false);
      expect(h.plays).toHaveLength(0);

      h.micResult = () => Promise.resolve({ ok: true, stream: FAKE_STREAM });
      await begin(result);
      expect(result.current.start.error).toBeNull();
      expect(h.plays).toHaveLength(1);
    });

    it('reports a failed unlock and an insecure page, and reads the sample rate from the context', async () => {
      h.unlockResult = () => Promise.resolve({ ok: false, reason: 'not-running' });
      const { result } = setup();
      act(() => result.current.start.start());
      await advance(100);
      expect(result.current.start.error).toBe(MSG_UNLOCK_FAILED);

      h.unlockResult = () =>
        Promise.resolve({ ok: true, ctx: h.ctx as unknown as AudioContext, sampleRate: h.ctx.sampleRate });
      h.env.isSecureContext = false;
      act(() => result.current.start.start());
      await advance(100);
      expect(result.current.start.error).toContain(MSG_INSECURE);

      h.env.isSecureContext = true;
      h.ctx.sampleRate = 48000;
      await begin(result);
      expect(h.rates).toContain(48000);
    });
  });

  describe('screech and listen', () => {
    it('screeches the first riddle at once, then listens when it ends', async () => {
      const { result } = setup();
      await begin(result);
      expect(h.plays).toHaveLength(1);
      expect(result.current.table.speaking).toBe(true);
      act(() => h.plays[0]!.finish('ended'));
      await advance(0);
      expect(result.current.table.speaking).toBe(false);
      expect(result.current.table.countdownKind).toBe('repeat');
    });

    it('repeats the riddle 20 s after the screech ended, not before (11.1)', async () => {
      const { result } = setup();
      await begin(result);
      await endScreech(0); // 600 ms after the end
      await advance(19_000 - 600);
      expect(h.plays).toHaveLength(1);
      await advance(1_500);
      expect(h.plays).toHaveLength(2);
    });

    it('loses the round when the Final_Wait of 30 s runs out after the last screech (11.6)', async () => {
      const { result } = setup();
      await begin(result);
      const limit = LEVEL_SETTINGS[LEVEL].screechLimit;
      for (let i = 0; i < limit; i += 1) {
        await endScreech(i);
        if (i < limit - 1) await advance(20_000);
      }
      expect(h.plays).toHaveLength(limit);
      expect(result.current.table.countdownKind).toBe('final');
      expect(result.current.table.feedback).toBe('none');
      await advance(29_000 - 600);
      expect(result.current.table.feedback).toBe('none');
      await advance(1_500);
      expect(result.current.table.feedback).toBe('lost');
      expect(result.current.table.lostAnswer).toBe(RIDDLES[0]!.primaryAnswer.toUpperCase());
    });

    it('after a lost round: 6 s answer, 2 s "chooses", then the replacement screeches (decoding paused)', async () => {
      const { result } = setup();
      await begin(result);
      const limit = LEVEL_SETTINGS[LEVEL].screechLimit;
      for (let i = 0; i < limit; i += 1) {
        await endScreech(i);
        if (i < limit - 1) await advance(20_000);
      }
      // Step in tick-sized slices so the loss moment is known to within 250 ms.
      for (let t = 0; t < 40_000 && result.current.table.lostAnswer === null; t += 250) await advance(250);
      expect(result.current.table.lostAnswer).not.toBeNull();
      expect(result.current.table.newRiddle).toBe(true);
      expect(result.current.table.roundNumber).toBe(1);
      expect(result.current.table.countdownSeconds).toBeNull();
      hear(h, textBytes(RIDDLES[0]!.primaryAnswer)); // paused: dropped
      await advance(LOST_REVEAL_MS - 500);
      expect(result.current.table.lostAnswer).not.toBeNull();
      expect(result.current.table.choosing).toBe(false);
      expect(h.plays).toHaveLength(limit);
      await advance(600);
      expect(result.current.table.lostAnswer).toBeNull();
      expect(result.current.table.choosing).toBe(true);
      expect(h.plays).toHaveLength(limit);
      await advance(LOST_CHOOSING_MS - 600);
      expect(h.plays).toHaveLength(limit);
      await advance(700);
      expect(result.current.table.choosing).toBe(false);
      expect(h.plays).toHaveLength(limit + 1);
      expect(result.current.table.seals).toBe(0);
      expect(result.current.table.newRiddle).toBe(true);
      // The countdown starts only after the replacement screech ends.
      expect(result.current.table.countdownSeconds).toBeNull();
      act(() => h.plays[limit]!.finish('ended'));
      await advance(0);
      expect(result.current.table.countdownKind).toBe('repeat');
    });
    it('shows the plain message and retries later when the audio stopped', async () => {
      const { result } = setup();
      h.ctx.state = 'suspended';
      await begin(result);
      await advance(1_000);
      expect(result.current.table.error).toBe(AUDIO_STOPPED_MESSAGE);
      expect(h.plays).toHaveLength(0);
      h.ctx.state = 'running';
      await advance(3_000);
      expect(h.plays).toHaveLength(1);
      expect(result.current.table.error).toBeNull();
    });
  });

  describe('answers', () => {
    it('ignores every packet while the demon screeches and for 500 ms after (10.4)', async () => {
      const { result } = setup();
      await begin(result);
      hear(h, textBytes(RIDDLES[0]!.primaryAnswer)); // during the screech
      act(() => h.plays[0]!.finish('ended'));
      await advance(300);
      hear(h, textBytes(RIDDLES[0]!.primaryAnswer)); // 300 ms after
      await advance(0);
      expect(result.current.table.seals).toBe(0);
      expect(result.current.table.feedback).toBe('none');
      await advance(300); // 600 ms after
      hear(h, textBytes(RIDDLES[0]!.primaryAnswer));
      expect(result.current.table.seals).toBe(1);
      expect(result.current.table.feedback).toBe('sealed');
    });

    it('ignores packets during the 2 s Decode_Pause after a reaction (10.6)', async () => {
      const { result } = setup();
      await begin(result);
      await endScreech(0);
      hear(h, textBytes(RIDDLES[0]!.primaryAnswer));
      expect(h.hauntPlay).toHaveBeenCalledWith('sealed-thud');
      hear(h, textBytes('zzzz'));
      expect(result.current.table.feedback).toBe('sealed'); // the wrong answer did not count
      await advance(DECODE_PAUSE_MS + 100);
      await endScreech(1);
      hear(h, textBytes('zzzz'));
      expect(result.current.table.feedback).toBe('laugh');
    });

    it('plays no sound and takes no pause when the sound is off or the context is not running (14.5, 14.6)', async () => {
      const { result } = setup();
      h.sound = false;
      await begin(result);
      await endScreech(0);
      hear(h, textBytes('zzzz'));
      const firstHint = result.current.table.hint;
      expect(firstHint).not.toBeNull();
      hear(h, textBytes('yyyy')); // taken at once: no pause
      expect(result.current.table.hint).not.toBe(firstHint);
      expect(h.hauntPlay).not.toHaveBeenCalled();

      h.sound = true;
      h.ctx.state = 'suspended';
      hear(h, textBytes('xxxx'));
      expect(h.hauntPlay).not.toHaveBeenCalled();
    });

    it('shows a note for a packet that is not text and keeps the game as it was (10.8)', async () => {
      const { result } = setup();
      await begin(result);
      await endScreech(0);
      const url = encode({ type: 'url', url: 'https://example.com' });
      if (!url.ok) throw new Error('encode failed');
      hear(h, url.value);
      expect(result.current.table.note).toBe(WRONG_TYPE_NOTE);
      expect(result.current.table.strikes).toBe(0);
      await advance(5_100);
      expect(result.current.table.note).toBeNull();
    });
  });

  describe('microphone', () => {
    it('says the mic went quiet and listens again after a tap, with the game still running', async () => {
      const { result } = setup();
      await begin(result);
      act(() => h.captures[0]!.handlers.onMicLost());
      expect(result.current.table.micLost).toBe(MIC_LOST_MESSAGE);
      expect(result.current.phase).toBe('table');
      act(() => result.current.table.restartMic());
      await advance(100);
      expect(result.current.table.micLost).toBeNull();
      expect(h.captures).toHaveLength(2);
    });
  });

  describe('end of game', () => {
    it('stores a new best time for a won game and shows it (15.3)', async () => {
      const { result } = setup();
      await winGame(result);
      expect(result.current.phase).toBe('end');
      expect(result.current.end.outcome).toBe('won');
      expect(result.current.end.newBest).toBe(true);
      const stored = Number(h.store.get(bestKey(LEVEL)));
      expect(stored).toBe(result.current.end.gameTimeMs);
      expect(result.current.end.bestTimeMs).toBe(stored);
      expect(h.plays.every((p) => p.stop.mock.calls.length <= 1)).toBe(true);
      expect(h.captures[0]!.stop).toHaveBeenCalled();
    });

    it('keeps a better stored time', async () => {
      h.store.set(bestKey(LEVEL), '1');
      const { result } = setup();
      await winGame(result);
      expect(result.current.end.newBest).toBe(false);
      expect(result.current.end.bestTimeMs).toBe(1);
      expect(h.store.get(bestKey(LEVEL))).toBe('1');
    });

    it('plays on with in-memory values when storage throws on every call (16.5)', async () => {
      const boom = (): never => {
        throw new Error('storage is off');
      };
      const { result } = setup({ storage: { getItem: boom, setItem: boom } });
      expect(result.current.start.level).toBe('novice');
      act(() => result.current.start.selectLevel('novice'));
      await winGame(result);
      expect(result.current.phase).toBe('end');
      expect(result.current.end.outcome).toBe('won');
      expect(result.current.end.newBest).toBe(true);
    });

    it('reads the saved level and saves a new one', () => {
      h.store.set(LEVEL_KEY, 'adept');
      const { result } = setup();
      expect(result.current.start.level).toBe('adept');
      act(() => result.current.start.selectLevel('nightmare'));
      expect(h.store.get(LEVEL_KEY)).toBe('nightmare');
    });

    it('speaks the name phase packet and ends in a win when the name is heard', async () => {
      const { result } = setup();
      await winGame(result);
      expect(NAME_PACKET_TEXT).toBe('SPEAK MY NAME');
      expect(result.current.end.demonName).toBe(NAME.toUpperCase());
    });
  });

  describe('leaving', () => {
    it('stops the screech, the mic and every timer when the player leaves (15.3)', async () => {
      const { result } = setup();
      await begin(result);
      act(() => result.current.table.leave());
      expect(h.plays[0]!.stop).toHaveBeenCalledTimes(1);
      expect(h.captures[0]!.stop).toHaveBeenCalledTimes(1);
      expect(result.current.phase).toBe('start');
      const before = h.plays.length;
      await advance(120_000);
      expect(h.plays).toHaveLength(before);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('stops everything when the screen unmounts', async () => {
      const { result, unmount } = setup();
      await begin(result);
      unmount();
      expect(h.plays[0]!.stop).toHaveBeenCalledTimes(1);
      expect(h.captures[0]!.stop).toHaveBeenCalledTimes(1);
      await advance(120_000);
      expect(h.plays).toHaveLength(1);
    });
  });
});
