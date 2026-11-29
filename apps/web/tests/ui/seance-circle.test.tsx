// Séance: the host closes and opens the circle (pauses the Screech_Loop without ending the séance).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import SeanceHost, {
  TEXT_CIRCLE_CLOSED,
  TEXT_CLOSE_NOTE,
} from '../../src/ui/screens/SeanceHost';
import type { SeanceHostDeps } from '../../src/ui/hooks/useSeanceHost';
import { HOST_KEY } from '../../src/logic/seance-storage';
import type { StorageLike } from '../../src/logic/seance-storage';
const injected = vi.hoisted(() => ({ deps: {} as Record<string, unknown> }));
vi.mock('../../src/ui/hooks/useSeanceHost', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/ui/hooks/useSeanceHost')>();
  return {
    ...actual,
    useSeanceHost: (own?: Partial<SeanceHostDeps>) =>
      actual.useSeanceHost({ ...(injected.deps as Partial<SeanceHostDeps>), ...own }),
  };
});
const SECRET = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const RECORD = { sessionId: 'ABCD2345', title: 'Night watch', hostSecret: SECRET };
function fakeStorage(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}
interface Play {
  finish: () => void;
}
interface Rig {
  readonly storage: ReturnType<typeof fakeStorage>;
  readonly plays: Play[];
  readonly packets: Uint8Array[];
  readonly polls: () => number;
}
function setup(stored: Record<string, unknown> | null): Rig {
  const storage = fakeStorage(stored === null ? {} : { [HOST_KEY]: JSON.stringify(stored) });
  const plays: Play[] = [];
  const packets: Uint8Array[] = [];
  let pollCount = 0;
  const ctx = { state: 'running', sampleRate: 48000 } as unknown as AudioContext;
  injected.deps = {
    rollingCode: (_secret: Uint8Array, w: number) => Promise.resolve(String(w % 1_000_000).padStart(6, '0')),
    fetch: (_url: string, init?: { method?: string }) => {
      if ((init?.method ?? 'GET') === 'GET') pollCount += 1;
      return Promise.resolve(
        new Response(JSON.stringify({ title: RECORD.title, open: true, checkIns: [] }), { status: 200 }),
      );
    },
    unlockAudio: () => Promise.resolve({ ok: true }),
    ensureRunning: () => Promise.resolve(),
    currentContext: () => ctx,
    loadEngine: () =>
      Promise.resolve({
        ok: true,
        engine: {
          encode: (packet: Uint8Array) => {
            packets.push(packet);
            return new Float32Array(8);
          },
        },
      }),
    playWaveform: () => {
      let done: (r: 'ended') => void = () => undefined;
      const finished = new Promise<'ended'>((resolve) => {
        done = resolve;
      });
      plays.push({ finish: () => done('ended') });
      return { durationSec: 3, elapsedSec: () => 0, stop: () => done('ended'), finished };
    },
    wake: {
      acquire: () => Promise.resolve('held'),
      release: () => Promise.resolve(),
      onChange: () => () => undefined,
    },
    random: () => 0,
    session: storage,
    isVisible: () => true,
    onVisibilityChange: () => () => undefined,
    saveFile: vi.fn(),
  };
  return { storage, plays, packets, polls: () => pollCount };
}
/** Lets timers, promises and the real WebCrypto digest settle. */
async function flush(ms = 0): Promise<void> {
  await act(async () => {
    if (ms > 0) await vi.advanceTimersByTimeAsync(ms);
    for (let i = 0; i < 6; i += 1) await new Promise<void>((r) => setImmediate(r));
    await vi.advanceTimersByTimeAsync(0);
  });
}
async function mount(): Promise<void> {
  render(createElement(SeanceHost, { onLeave: () => undefined }));
  await flush();
}
const click = (id: string): void => void fireEvent.click(screen.getByTestId(id));
/** Finishes the playing screech, if any. */
async function finishPlaying(rig: Rig): Promise<void> {
  const last = rig.plays[rig.plays.length - 1];
  if (last !== undefined) last.finish();
  await flush();
}
beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
  });
  vi.setSystemTime(new Date('2026-11-30T12:00:00.000Z'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  injected.deps = {};
});
describe('Séance circle: close', () => {
  it('shows CLOSE THE CIRCLE with its small line, and a new séance starts open', async () => {
    setup(RECORD);
    await mount();
    expect(screen.getByTestId('seance-close-circle').textContent).toBe('CLOSE THE CIRCLE');
    expect(screen.getByTestId('seance-close-note').textContent).toBe(TEXT_CLOSE_NOTE);
    expect(screen.queryByTestId('seance-open-circle')).toBeNull();
    expect(screen.queryByTestId('seance-closed')).toBeNull();
  });
  it('starts no new screech while closed, and replaces the countdown with the closed text', async () => {
    const rig = setup(RECORD);
    await mount();
    expect(rig.plays).toHaveLength(1); // the first screech
    await finishPlaying(rig);
    click('seance-close-circle');
    await flush();
    expect(screen.getByTestId('seance-closed').textContent).toBe(TEXT_CIRCLE_CLOSED);
    expect(screen.queryByTestId('seance-countdown')).toBeNull();
    await flush(120_000);
    expect(rig.plays).toHaveLength(1);
  });
  it('lets a screech that is playing finish, then stays silent', async () => {
    const rig = setup(RECORD);
    await mount();
    expect(rig.plays).toHaveLength(1);
    click('seance-close-circle');
    await flush(20_000);
    expect(screen.getByTestId('seance-screeching')).toBeTruthy(); // still playing
    await finishPlaying(rig);
    expect(screen.queryByTestId('seance-screeching')).toBeNull();
    await flush(120_000);
    expect(rig.plays).toHaveLength(1);
  });
  it('keeps polling while closed', async () => {
    const rig = setup(RECORD);
    await mount();
    click('seance-close-circle');
    await flush();
    const before = rig.polls();
    await flush(10_000);
    expect(rig.polls()).toBeGreaterThanOrEqual(before + 4);
    expect(screen.getByTestId('seance-download')).toBeTruthy();
    expect(screen.getByTestId('seance-end')).toBeTruthy();
  });
  it('saves the closed state with the séance and clears it when reopened', async () => {
    const rig = setup(RECORD);
    await mount();
    click('seance-close-circle');
    expect(JSON.parse(rig.storage.data.get(HOST_KEY) ?? 'null')).toEqual({ ...RECORD, closed: true });
    click('seance-open-circle');
    expect(JSON.parse(rig.storage.data.get(HOST_KEY) ?? 'null')).toEqual(RECORD);
  });
});
describe('Séance circle: open again', () => {
  it('schedules a screech within 1 second of opening', async () => {
    const rig = setup(RECORD);
    await mount();
    await finishPlaying(rig);
    click('seance-close-circle');
    await flush(60_000);
    expect(rig.plays).toHaveLength(1);
    click('seance-open-circle');
    await flush(1000);
    expect(rig.plays).toHaveLength(2);
    expect(screen.queryByTestId('seance-closed')).toBeNull();
  });
});
describe('Séance circle: screech once', () => {
  it('sends exactly one screech and stays closed afterwards', async () => {
    const rig = setup({ ...RECORD, closed: true });
    await mount();
    expect(rig.plays).toHaveLength(0);
    click('seance-screech-once');
    await flush();
    expect(rig.plays).toHaveLength(1);
    await finishPlaying(rig);
    await flush(120_000);
    expect(rig.plays).toHaveLength(1);
    expect(screen.getByTestId('seance-closed').textContent).toBe(TEXT_CIRCLE_CLOSED);
    expect(screen.getByTestId('seance-open-circle')).toBeTruthy();
  });
  it('ignores extra taps while a screech is playing', async () => {
    const rig = setup({ ...RECORD, closed: true });
    await mount();
    const button = screen.getByTestId('seance-screech-once');
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button); // before the screech has even started
    await flush();
    fireEvent.click(button);
    await flush();
    expect(rig.plays).toHaveLength(1);
    expect((screen.getByTestId('seance-screech-once') as HTMLButtonElement).disabled).toBe(true);
  });
  it('uses a fresh Rolling_Code each time', async () => {
    const rig = setup({ ...RECORD, closed: true });
    await mount();
    click('seance-screech-once');
    await flush();
    await finishPlaying(rig);
    await flush(61_000); // two 30 s windows later
    click('seance-screech-once');
    await flush();
    expect(rig.packets).toHaveLength(2);
    expect(Array.from(rig.packets[0] ?? [])).not.toEqual(Array.from(rig.packets[1] ?? []));
  });
});
describe('Séance circle: reload', () => {
  it('keeps a closed circle closed after a reload of the host tab', async () => {
    const rig = setup(RECORD);
    await mount();
    await finishPlaying(rig);
    click('seance-close-circle');
    await flush();
    cleanup(); // the host tab goes away; sessionStorage stays
    const saved = JSON.parse(rig.storage.data.get(HOST_KEY) ?? 'null') as Record<string, unknown>;
    const after = setup(saved);
    await mount();
    expect(screen.getByTestId('seance-closed').textContent).toBe(TEXT_CIRCLE_CLOSED);
    expect(screen.getByTestId('seance-open-circle')).toBeTruthy();
    await flush(120_000);
    expect(after.plays).toHaveLength(0);
    expect(after.polls()).toBeGreaterThan(10); // still polling
  });
  it('starts screeching after a reload when the circle was open', async () => {
    const rig = setup(RECORD);
    await mount();
    expect(rig.plays).toHaveLength(1);
  });
});
