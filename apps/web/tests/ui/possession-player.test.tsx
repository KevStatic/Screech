// Possession phone player: ?play=possession, device chooser, board, answer, send and resume.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { decode, encode } from '@screech/core';
import App from '../../src/ui/App';
import PossessionPlayer from '../../src/ui/screens/possession/PossessionPlayer';
import PossessionStart from '../../src/ui/screens/possession/PossessionStart';
vi.mock('../../src/ui/components/SetupQr', () => ({
  default: ({ link }: { link: string }) => <span data-testid="qr-link">{link}</span>,
}));
import { usePossession } from '../../src/ui/hooks/usePossession';
import type { PossessionPlayerDeps } from '../../src/ui/hooks/usePossessionPlayer';
import { hauntPlayer } from '../../src/audio/haunt-player';
import { __resetSessionForTests } from '../../src/audio/session';
import { HOLD_DURATION_MS } from '../../src/logic/hold-machine';
import { setExorcise } from '../../src/ui/hooks/useMotion';
import type { CaptureHandlers } from '../../src/audio/capture';
import type { PlaybackHandle, PlaybackResult } from '../../src/audio/transmit';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, String(v)),
  };
}

const FAKE_STREAM = { getTracks: () => [] as Array<{ stop: () => void }>, getAudioTracks: () => [] };
const ANALYSER = {
  frequencyBinCount: 512,
  fftSize: 1024,
  getByteFrequencyData: (data: Uint8Array): void => data.fill(0),
} as unknown as AnalyserNode;

interface Harness {
  readonly deps: PossessionPlayerDeps;
  readonly order: string[];
  readonly captures: Array<{ handlers: CaptureHandlers; stop: ReturnType<typeof vi.fn> }>;
  readonly plays: Array<{ finish: (r: PlaybackResult) => void }>;
  readonly encoded: Uint8Array[];
}

function makeHarness(): Harness {
  const ctx = { state: 'running', sampleRate: 44100 };
  const order: string[] = [];
  const captures: Harness['captures'] = [];
  const plays: Harness['plays'] = [];
  const encoded: Uint8Array[] = [];
  const deps = {
    unlockAudio: () => {
      order.push('unlock');
      return Promise.resolve({ ok: true, ctx, sampleRate: ctx.sampleRate });
    },
    ensureRunning: () => Promise.resolve(),
    currentContext: () => ctx as unknown as AudioContext,
    loadEngine: () =>
      Promise.resolve({
        ok: true,
        engine: {
          encode: (bytes: Uint8Array) => {
            encoded.push(bytes);
            return new Float32Array(8);
          },
          decode: () => null,
        },
      }),
    openMic: () => {
      order.push('mic');
      return Promise.resolve({ ok: true, stream: FAKE_STREAM });
    },
    startCapture: (_c: unknown, _s: unknown, _d: unknown, handlers: CaptureHandlers) => {
      const stop = vi.fn();
      captures.push({ handlers, stop });
      return Promise.resolve({ ok: true, handle: { analyser: ANALYSER, lastBlockAt: () => 0, stop } });
    },
    playWaveform: () => {
      let finish: (r: PlaybackResult) => void = () => undefined;
      const finished = new Promise<PlaybackResult>((resolve) => {
        finish = resolve;
      });
      plays.push({ finish });
      const handle: PlaybackHandle = { durationSec: 1, elapsedSec: () => 0, stop: vi.fn(), finished };
      return handle;
    },
    capabilities: () => ({ hasWasm: true, hasWebAudio: true, isSecureContext: true, hasGetUserMedia: true }),
    transmitVolume: 10,
  } as unknown as PossessionPlayerDeps;
  return { deps, order, captures, plays, encoded };
}

function textBytes(text: string): Uint8Array {
  const r = encode({ type: 'text', text });
  if (!r.ok) throw new Error('encode failed');
  return r.value;
}
function urlBytes(): Uint8Array {
  const r = encode({ type: 'url', url: 'https://example.com' });
  if (!r.ok) throw new Error('encode failed');
  return r.value;
}
async function flush(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
  });
}
function hear(h: Harness, bytes: Uint8Array): void {
  act(() => h.captures[h.captures.length - 1]!.handlers.onPacketBytes(bytes));
}
async function join(h: Harness): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId('player-join'));
  });
  await flush();
  expect(h.captures).toHaveLength(1);
}
function type(text: string): void {
  fireEvent.change(screen.getByTestId('player-answer'), { target: { value: text } });
}
function holdKey(): void {
  const key = screen.getByRole('button', { name: /screech/i });
  fireEvent.pointerDown(key, { button: 0 });
  act(() => {
    vi.advanceTimersByTime(HOLD_DURATION_MS + 100);
  });
  fireEvent.pointerUp(key, { button: 0 });
}

beforeEach(() => {
  // jsdom has no PointerEvent. Without it the event loses its `button` field.
  if (typeof window.PointerEvent === 'undefined') {
    Object.defineProperty(window, 'PointerEvent', { configurable: true, writable: true, value: MouseEvent });
  }
  vi.stubGlobal('localStorage', memoryStorage());
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  __resetSessionForTests();
  setExorcise(true); // the board shows the whole text at once
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  __resetSessionForTests();
  setExorcise(false);
});

describe('entry points', () => {
  it('?play=possession opens the player screen', () => {
    window.history.replaceState(null, '', '/?play=possession');
    render(<App />);
    expect(screen.getByText('Screen: Possession player')).toBeTruthy();
    expect(screen.getByTestId('player-join').textContent).toBe('JOIN THE RITUAL');
  });
  it('the Possession start QR encodes this site with ?play=possession', () => {
    const { result } = renderHook(() =>
      usePossession({
        location: () => ({ origin: 'https://screech.test', pathname: '/', hostname: 'screech.test' }),
      }),
    );
    expect(result.current.start.siteAddress).toBe('https://screech.test/?play=possession');
    render(<PossessionStart view={result.current.start} />);
    expect(screen.getByTestId('qr-link').textContent).toBe('https://screech.test/?play=possession');
  });
});

describe('player screen', () => {
  it('joins inside the tap, listens with the meter, and plays no haunting sound', async () => {
    const play = vi.spyOn(hauntPlayer, 'play');
    const h = makeHarness();
    render(<PossessionPlayer deps={h.deps} />);
    expect(screen.queryByTestId('player-answer')).toBeNull();
    act(() => {
      fireEvent.click(screen.getByTestId('player-join'));
      expect(h.order).toEqual(['unlock', 'mic']);
    });
    await flush();
    expect(screen.getByTestId('player-status').textContent).toBe('IT LISTENS');
    expect(screen.getByTestId('player-meter')).toBeTruthy();
    expect(screen.queryByTestId('player-answer')).toBeNull(); // no riddle yet
    expect(play).not.toHaveBeenCalled();
  });

  it('spells a decoded text Packet on the board and shows the answer field', async () => {
    const h = makeHarness();
    render(<PossessionPlayer deps={h.deps} />);
    await join(h);
    hear(h, textBytes('What has keys but no locks'));
    expect(screen.getByTestId('player-full-text').textContent).toBe('What has keys but no locks');
    expect(screen.getByTestId('ouija-spelled').textContent).toBe('What has keys but no locks');
    expect(screen.getByTestId('player-answer')).toBeTruthy();
    expect(screen.getByRole('button', { name: /screech/i })).toBeTruthy();
  });

  it('ignores packets that are not text, with a note', async () => {
    const h = makeHarness();
    render(<PossessionPlayer deps={h.deps} />);
    await join(h);
    hear(h, urlBytes());
    expect(screen.queryByTestId('player-answer')).toBeNull();
    expect(screen.getByTestId('player-note').textContent).toBe('The demon only hears words.');
  });

  it('a newer riddle replaces the old one; the list keeps the last 3 lines', async () => {
    const h = makeHarness();
    render(<PossessionPlayer deps={h.deps} />);
    await join(h);
    for (const line of ['one', 'two', 'three', 'four']) hear(h, textBytes(line));
    hear(h, textBytes('four')); // the repeat of a riddle is not added again
    expect(screen.getByTestId('player-full-text').textContent).toBe('four');
    const items = Array.from(screen.getByTestId('player-said').querySelectorAll('li')).map((li) => li.textContent);
    expect(items).toEqual(['four', 'three', 'two']);
  });

  it('holding the key sends exactly one text Packet, clears the field and resumes listening', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    const h = makeHarness();
    render(<PossessionPlayer deps={h.deps} />);
    await join(h);
    hear(h, textBytes('riddle'));
    type('candle');
    expect((screen.getByTestId('player-answer') as HTMLInputElement).value).toBe('candle');
    expect((screen.getByRole('button', { name: /screech/i }) as HTMLButtonElement).disabled).toBe(false);
    holdKey();
    await flush();
    expect(h.plays).toHaveLength(1);
    expect(h.encoded).toHaveLength(1);
    const sent = decode(h.encoded[0]!);
    expect(sent.ok && sent.value.type === 'text' && sent.value.payload.type === 'text' ? sent.value.payload.text : null).toBe('candle');
    // Capture stopped for the screech and has not resumed yet.
    expect(h.captures[0]!.stop).toHaveBeenCalledTimes(1);
    expect(h.captures).toHaveLength(1);
    expect(screen.getByTestId('player-status').textContent).toBe('YOU SCREECH');
    expect((screen.getByTestId('player-answer') as HTMLInputElement).value).toBe('');
    act(() => h.plays[0]!.finish('ended'));
    await flush();
    expect(h.captures).toHaveLength(2); // listening again
    expect(screen.getByTestId('player-status').textContent).toBe('IT LISTENS');
    // It hears the next riddle after resuming, and a hold with an empty field sends nothing more.
    hear(h, textBytes('next riddle'));
    expect(screen.getByTestId('player-full-text').textContent).toBe('next riddle');
    holdKey();
    await flush();
    expect(h.plays).toHaveLength(1);
  });

  it('keeps listening while the player types', async () => {
    const h = makeHarness();
    render(<PossessionPlayer deps={h.deps} />);
    await join(h);
    hear(h, textBytes('first'));
    type('ca');
    hear(h, textBytes('second'));
    expect(screen.getByTestId('player-full-text').textContent).toBe('second');
    expect((screen.getByTestId('player-answer') as HTMLInputElement).value).toBe('ca');
  });
});
