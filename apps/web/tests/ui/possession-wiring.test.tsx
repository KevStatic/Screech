// Feature: possession, task 13.4: entry control, leave, and Reply wiring
// Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.6, 17.2, 17.3
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { encode } from '@screech/core';
import App from '../../src/ui/App';
import Awaken from '../../src/ui/screens/Awaken';
import Speak from '../../src/ui/screens/Speak';
import { __resetSessionForTests } from '../../src/audio/session';
import { loadEngine, type EngineResult } from '../../src/audio/engine';
import { openMic } from '../../src/audio/mic';
import { startCapture, type CaptureHandlers } from '../../src/audio/capture';
import { playWaveform } from '../../src/audio/transmit';
import { INITIAL_FLOW_STATE, type FlowState } from '../../src/logic/flow';
import { INITIAL_DRAFT } from '../../src/logic/payload-draft';
import { resetListenDedupe } from '../../src/ui/screens/Listen';
import { setExorcise } from '../../src/ui/hooks/useMotion';

vi.mock('../../src/audio/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/audio/engine')>();
  return { ...actual, loadEngine: vi.fn() };
});
vi.mock('../../src/audio/mic', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/audio/mic')>();
  return { ...actual, openMic: vi.fn(), stopStream: vi.fn() };
});
vi.mock('../../src/audio/capture', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/audio/capture')>();
  return { ...actual, startCapture: vi.fn() };
});
vi.mock('../../src/audio/transmit', () => ({ playWaveform: vi.fn() }));

const FAKE_ENGINE: EngineResult = {
  ok: true,
  engine: { encode: () => new Float32Array(480), decode: () => null },
};

class FakeAudioContext {
  state: AudioContextState = 'suspended';
  sampleRate = 44100;
  currentTime = 0;
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
}

let captured: CaptureHandlers[];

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

beforeEach(() => {
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('localStorage', memoryStorage());
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn() },
  });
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
  window.history.replaceState(null, '', '/?app');
  __resetSessionForTests();
  resetListenDedupe();
  setExorcise(true);
  captured = [];

  vi.mocked(loadEngine).mockReset();
  vi.mocked(loadEngine).mockResolvedValue(FAKE_ENGINE);
  vi.mocked(openMic).mockReset();
  vi.mocked(openMic).mockResolvedValue({
    ok: true,
    stream: { getTracks: () => [], getAudioTracks: () => [] } as unknown as MediaStream,
  });
  const analyser = {
    frequencyBinCount: 512,
    fftSize: 1024,
    getByteFrequencyData: (data: Uint8Array): void => data.fill(0),
  } as unknown as AnalyserNode;
  vi.mocked(startCapture).mockReset();
  vi.mocked(startCapture).mockImplementation((_c, _s, _d, handlers) => {
    captured.push(handlers);
    return Promise.resolve({
      ok: true as const,
      handle: { analyser, lastBlockAt: () => performance.now(), stop: () => undefined },
    });
  });
  vi.mocked(playWaveform).mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  __resetSessionForTests();
  setExorcise(false);
});

const screenLabel = (name: string): HTMLElement => screen.getByText(`Screen: ${name}`);
const entry = (): HTMLButtonElement => screen.getByTestId('possession-entry') as HTMLButtonElement;

async function tap(name: RegExp | string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

const noop = vi.fn();
const audioStub = {
  unlockAudio: () => Promise.resolve({ ok: true }),
  ensureRunning: () => Promise.resolve(),
  isRunning: () => false,
  context: () => null,
};

function withState(over: Partial<FlowState>): FlowState {
  return { ...INITIAL_FLOW_STATE, ...over } as FlowState;
}

describe('Possession control disabled states', () => {
  it('is present and enabled on Awaken at start (1.1)', () => {
    render(<App />);
    expect(screenLabel('Awaken')).toBeTruthy();
    expect(entry().textContent).toBe('Possession');
    expect(entry().disabled).toBe(false);
  });

  it('is present and enabled on Speak (1.2)', async () => {
    render(<App />);
    await tap(/^awaken$/i);
    expect(screenLabel('Speak')).toBeTruthy();
    expect(entry().disabled).toBe(false);
  });

  it.each([
    ['listening', { listening: true }],
    ['transmitting', { transmitting: true }],
  ] as const)('is disabled on Awaken while %s (1.6)', (_n, over) => {
    render(
      <Awaken
        flow={{ state: withState({ screen: 'awaken', ...over }), dispatch: noop }}
        audio={audioStub as never}
      />,
    );
    expect(entry().disabled).toBe(true);
  });

  it.each([
    ['listening', { listening: true }],
    ['transmitting', { transmitting: true }],
  ] as const)('is disabled on Speak while %s (1.6)', (_n, over) => {
    render(
      <Speak
        flow={{ state: withState({ screen: 'speak', ...over }), dispatch: noop }}
        audio={audioStub as never}
        draft={{ draft: INITIAL_DRAFT, update: () => undefined }}
        onTransmission={() => undefined}
      />,
    );
    expect(entry().disabled).toBe(true);
  });
});

describe('open and leave', () => {
  it('opens from Awaken and Back returns to Awaken (1.3, 17.2)', async () => {
    render(<App />);
    fireEvent.click(entry());
    expect(screenLabel('Possession')).toBeTruthy();
    fireEvent.click(screen.getByTestId('possession-back'));
    expect(screenLabel('Awaken')).toBeTruthy();
  });

  it('opens from Speak and Back returns to Speak (1.4, 17.3)', async () => {
    render(<App />);
    await tap(/^awaken$/i);
    expect(screenLabel('Speak')).toBeTruthy();
    fireEvent.click(entry());
    expect(screenLabel('Possession')).toBeTruthy();
    fireEvent.click(screen.getByTestId('possession-back'));
    expect(screenLabel('Speak')).toBeTruthy();
  });
});

describe('Reply on Reveal', () => {
  it('opens Speak with an empty whisper and leaves the other drafts unchanged', async () => {
    render(<App />);
    await tap(/^awaken$/i);

    fireEvent.change(screen.getByLabelText('Your whisper'), { target: { value: 'old words' } });
    fireEvent.click(screen.getByRole('button', { name: /portal/i }));
    fireEvent.change(screen.getByLabelText('Portal address'), {
      target: { value: 'https://example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /whisper/i }));
    expect((screen.getByLabelText('Your whisper') as HTMLTextAreaElement).value).toBe('old words');

    await tap('LISTEN');
    await tap(/start listening/i);
    await flush();
    const handlers = captured[captured.length - 1];
    if (handlers === undefined) throw new Error('capture not started');
    const encoded = encode({ type: 'text', text: 'boo' });
    if (!encoded.ok) throw new Error('fixture failed to encode');
    await act(async () => {
      handlers.onPacketBytes(encoded.value);
    });
    expect(screenLabel('Reveal')).toBeTruthy();

    fireEvent.click(screen.getByTestId('reveal-reply'));
    expect(screenLabel('Speak')).toBeTruthy();
    expect((screen.getByLabelText('Your whisper') as HTMLTextAreaElement).value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /portal/i }));
    expect((screen.getByLabelText('Portal address') as HTMLInputElement).value).toBe(
      'https://example.com',
    );
  });
});
