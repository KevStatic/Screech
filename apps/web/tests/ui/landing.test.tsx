import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { encode } from '@screech/core';
import App from '../../src/ui/App';
import { __resetSessionForTests } from '../../src/audio/session';
import { loadEngine } from '../../src/audio/engine';
import { playWaveform, type PlaybackResult } from '../../src/audio/transmit';
import { CHUNK_SIZE } from '../../src/logic/sample-chunker';
import { SAMPLE_HONESTY_NOTE, SAMPLE_TEXT } from '../../src/logic/landing';
import { setExorcise } from '../../src/ui/hooks/useMotion';

vi.mock('../../src/audio/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/audio/engine')>();
  return { ...actual, loadEngine: vi.fn() };
});
vi.mock('../../src/audio/transmit', () => ({ playWaveform: vi.fn() }));

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: AudioContextState = 'suspended';
  sampleRate = 44100;
  currentTime = 0;
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
}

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

const PACKET = (() => {
  const made = encode({ type: 'text', text: SAMPLE_TEXT });
  if (!made.ok) throw new Error('fixture failed to encode');
  return made.value;
})();
/** A fake wave of 10000 distinct samples, so chunking can be checked sample by sample. */
const WAVE = Float32Array.from({ length: 10_000 }, (_v, i) => (i + 1) / 20_000);
const fed: Float32Array[] = [];
let finishPlayback: (result: PlaybackResult) => void = () => undefined;

function setWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
}
const screenLabel = (name: string): HTMLElement => screen.getByText(`Screen: ${name}`);
async function tap(testId: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId));
  });
}

beforeEach(() => {
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('localStorage', memoryStorage());
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  window.history.replaceState(null, '', '/');
  setWidth(1280);
  __resetSessionForTests();
  FakeAudioContext.instances = [];
  setExorcise(true);
  fed.length = 0;
  vi.mocked(loadEngine).mockReset();
  vi.mocked(loadEngine).mockResolvedValue({
    ok: true,
    engine: {
      encode: (bytes) => {
        expect(Array.from(bytes)).toEqual(Array.from(PACKET));
        return WAVE.slice();
      },
      decode: (chunk) => {
        fed.push(chunk.slice());
        // The packet is found once the chunk holding the last wave sample has arrived.
        return fed.length * CHUNK_SIZE >= WAVE.length ? PACKET.slice() : null;
      },
    },
  });
  vi.mocked(playWaveform).mockReset();
  vi.mocked(playWaveform).mockImplementation(() => ({
    durationSec: 1,
    elapsedSec: () => 0,
    stop: () => undefined,
    finished: new Promise<PlaybackResult>((resolve) => {
      finishPlayback = resolve;
    }),
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  __resetSessionForTests();
  window.history.replaceState(null, '', '/');
  setExorcise(false);
});

describe('start routing in App', () => {
  it('shows the landing page on load', () => {
    render(<App />);
    expect(screen.getByTestId('landing-enter')).toBeTruthy();
    expect(screen.getByText('The dial-up modem, back from the dead.')).toBeTruthy();
    expect(screen.queryByText('Screen: Awaken')).toBeNull();
  });
  it('?app skips the landing page and opens Awaken', () => {
    window.history.replaceState(null, '', '/?app');
    render(<App />);
    expect(screenLabel('Awaken')).toBeTruthy();
    expect(screen.queryByTestId('landing-enter')).toBeNull();
  });
  it('a #hunt= setup link opens the Beacon directly', () => {
    window.history.replaceState(null, '', '/#hunt=ABCDEF');
    render(<App />);
    expect(screenLabel('Beacon')).toBeTruthy();
    expect(screen.queryByTestId('landing-enter')).toBeNull();
  });
  it('ENTER THE BOX opens Awaken', async () => {
    render(<App />);
    await tap('landing-enter');
    expect(screenLabel('Awaken')).toBeTruthy();
  });
});

describe('Try it by screen width', () => {
  it('on a laptop shows the QR code, its label and the enter button', () => {
    setWidth(900);
    render(<App />);
    expect(screen.getByTestId('landing-qr')).toBeTruthy();
    expect(screen.getByText('Open Screech on your phone')).toBeTruthy();
    // jsdom has no layout, so the SVG itself is not drawn; the slot that holds it is.
    expect(screen.getByTestId('landing-qr').querySelector('.qr-slot')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'ENTER THE BOX' })).toBeTruthy();
    expect(screen.queryByText('Open this page on a laptop too')).toBeNull();
  });
  it('on a phone shows the enter button and the laptop hint, with no QR code', () => {
    setWidth(390);
    render(<App />);
    expect(screen.queryByTestId('landing-qr')).toBeNull();
    expect(screen.getByRole('button', { name: 'ENTER THE BOX' })).toBeTruthy();
    expect(screen.getByText('Open this page on a laptop too')).toBeTruthy();
  });
});

describe('mode cards', () => {
  it('Speak and Listen opens Awaken', async () => {
    render(<App />);
    await tap('mode-speak');
    expect(screenLabel('Awaken')).toBeTruthy();
  });
  it('Possession opens the Possession screen, and Back returns to the landing page', async () => {
    render(<App />);
    await tap('mode-possession');
    expect(screenLabel('Possession')).toBeTruthy();
    await tap('possession-back');
    expect(screen.getByTestId('landing-enter')).toBeTruthy();
  });
  it('Séance opens the Séance host screen', async () => {
    render(<App />);
    await tap('mode-seance');
    expect(screenLabel('Séance')).toBeTruthy();
  });
  it('Ghost Hunt opens the Ghost Hunt setup, and Back returns to the landing page', async () => {
    render(<App />);
    await tap('mode-hunt');
    expect(screenLabel('Ghost Hunt')).toBeTruthy();
    await tap('hunt-back');
    expect(screen.getByTestId('landing-enter')).toBeTruthy();
  });
  it('each card shows its title and one line', () => {
    render(<App />);
    for (const name of [/Speak and Listen/, /Possession/, /Séance/, /Ghost Hunt/]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });
});

describe('footer', () => {
  it('links to GitHub and marks the video as coming soon', () => {
    render(<App />);
    expect(screen.getByText('Built with Kiro for Kiroween 2026')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'GitHub' });
    expect(link.getAttribute('href')).toBe('https://github.com/KevStatic/Screech');
    expect(screen.getByTestId('landing-video').textContent).toMatch(/Watch the 3-minute video/);
    expect(screen.getByTestId('landing-video').textContent).toMatch(/coming soon/);
  });
});

describe('one-device demo', () => {
  it('plays the samples and feeds the same samples to the decoder in 4096-sample chunks', async () => {
    render(<App />);
    expect(screen.getByText(SAMPLE_HONESTY_NOTE)).toBeTruthy();
    await tap('landing-sample');
    // The tap unlocked audio at the context's own rate, and nothing asked for the mic.
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(FakeAudioContext.instances[0]?.state).toBe('running');
    expect(playWaveform).toHaveBeenCalledTimes(1);
    const played = vi.mocked(playWaveform).mock.calls[0]?.[1] as Float32Array;
    expect(Array.from(played)).toEqual(Array.from(WAVE));
    expect(fed.length).toBeGreaterThan(0);
    for (const chunk of fed) expect(chunk.length).toBe(CHUNK_SIZE);
    const joined = new Float32Array(fed.length * CHUNK_SIZE);
    fed.forEach((chunk, i) => joined.set(chunk, i * CHUNK_SIZE));
    expect(Array.from(joined.slice(0, WAVE.length))).toEqual(Array.from(WAVE));
  });
  it('spells the decoded text on the Ouija board once the sound ends', async () => {
    render(<App />);
    await tap('landing-sample');
    expect(screen.queryByTestId('ouija-spelled')?.textContent ?? '').toBe('');
    await act(async () => {
      finishPlayback('ended');
    });
    expect(screen.getByTestId('ouija-spelled').textContent).toBe(SAMPLE_TEXT);
    expect(screen.getByTestId('landing-status').textContent).toContain(SAMPLE_TEXT);
  });
  it('shows a plain message when the sound cannot be decoded', async () => {
    vi.mocked(loadEngine).mockResolvedValue({
      ok: true,
      engine: { encode: () => WAVE.slice(), decode: () => null },
    });
    render(<App />);
    await tap('landing-sample');
    expect(screen.getByRole('alert').textContent).toMatch(/could not be made/);
    expect(playWaveform).not.toHaveBeenCalled();
  });
});
