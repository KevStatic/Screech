import { useEffect, useRef, useState, type ReactElement } from 'react';
import { playWaveform, type PlaybackHandle } from '../../audio/transmit';
import { makeSampleScreech } from '../../audio/sample-screech';
import {
  GITHUB_URL,
  SAMPLE_HONESTY_NOTE,
  VIDEO_URL,
  appAddress,
} from '../../logic/landing';
import CrtFrame from '../components/CrtFrame';
import OuijaBoard from '../components/OuijaBoard';
import SetupQr from '../components/SetupQr';
import ToggleCluster from '../components/ToggleCluster';
import type { AudioSessionApi } from '../hooks/useAudioSession';
import type { FlowApi } from '../hooks/useFlow';
import { useLaptopWidth } from '../hooks/useLaptopWidth';
import { useSpelling } from '../hooks/useSpelling';

export const LANDING_TAGLINE = 'The dial-up modem, back from the dead.';
export const LANDING_BLURB =
  'Send text, links, Wi-Fi and contacts to every device in earshot with one sound. No pairing. Nothing to install.';
export const LABEL_ENTER = 'ENTER THE BOX';
export const LABEL_SAMPLE = 'No second device? Hear a sample screech';
export const LABEL_OPEN_ON_PHONE = 'Open Screech on your phone';
export const LABEL_LAPTOP_TOO = 'Open this page on a laptop too';
export const LABEL_WHICH_DEVICE = 'Which device is this?';
export const LABEL_DEVICE_LAPTOP = 'The possessed laptop';
export const LABEL_DEVICE_PHONE = "The player's phone";
export const MSG_SAMPLE_AUDIO = 'Audio could not start. Tap to try again.';

export interface LandingProps {
  readonly flow: Pick<FlowApi, 'dispatch'>;
  readonly audio: Pick<AudioSessionApi, 'unlockAudio' | 'getEngine'>;
  /** Address of this page. Read from the window when omitted. */
  readonly address?: string;
}

type DemoStatus =
  | { readonly kind: 'idle' }
  | { readonly kind: 'working' }
  | { readonly kind: 'playing' }
  | { readonly kind: 'done' }
  | { readonly kind: 'error'; readonly message: string };

const STEPS: readonly { readonly icon: ReactElement; readonly text: string }[] = [
  {
    icon: (
      <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <rect x="4" y="8" width="40" height="26" rx="3" />
        <path d="M11 17h14M11 24h22" />
        <path d="M16 42h16" />
        <path d="M24 34v8" />
      </svg>
    ),
    text: 'Type a message.',
  },
  {
    icon: (
      <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <circle cx="24" cy="24" r="8" />
        <path d="M10 14a20 20 0 0 0 0 20M5 9a28 28 0 0 0 0 30" />
        <path d="M38 14a20 20 0 0 1 0 20M43 9a28 28 0 0 1 0 30" />
      </svg>
    ),
    text: 'Hold SCREECH.',
  },
  {
    icon: (
      <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <path d="M4 40V24a20 20 0 0 1 40 0v16z" />
        <path d="M24 12c7 0 11 7 11 13s-5 11-11 13c-6-2-11-7-11-13s4-13 11-13z" />
        <circle cx="24" cy="23" r="5" />
      </svg>
    ),
    text: 'Every phone in earshot reads it on a Ouija board.',
  },
];

interface ModeCard {
  readonly id: string;
  readonly title: string;
  readonly line: string;
}

const MODES: readonly ModeCard[] = [
  { id: 'speak', title: 'Speak and Listen', line: 'Send anything.' },
  { id: 'possession', title: 'Possession', line: 'Solo game: laptop plus phone.' },
  { id: 'seance', title: 'Séance', line: 'Check-in for a room.' },
  { id: 'hunt', title: 'Ghost Hunt', line: 'Party game.' },
];

function currentHref(): string {
  try {
    return window.location.href;
  } catch {
    return '';
  }
}

/** The first screen: what Screech is, how to open it, a one-device demo, and every mode. */
export default function Landing({ flow, audio, address }: LandingProps): ReactElement {
  const { dispatch } = flow;
  const laptop = useLaptopWidth();
  const phoneLink = appAddress(address ?? currentHref());
  const [demo, setDemo] = useState<DemoStatus>({ kind: 'idle' });
  const [decoded, setDecoded] = useState('');
  const [askDevice, setAskDevice] = useState(false);
  const spelling = useSpelling(decoded);
  const mounted = useRef(true);
  const playback = useRef<PlaybackHandle | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      playback.current?.stop();
    };
  }, []);

  const boardShown = demo.kind === 'playing' || demo.kind === 'done';
  useEffect(() => {
    if (boardShown) boardRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [boardShown]);

  function playSample(): void {
    // unlockAudio() runs synchronously in the tap, before anything is awaited.
    const unlocking = audio.unlockAudio();
    if (demo.kind === 'working' || demo.kind === 'playing') return;
    setDemo({ kind: 'working' });
    setDecoded('');
    void run(unlocking);
  }

  async function run(unlocking: ReturnType<AudioSessionApi['unlockAudio']>): Promise<void> {
    const fail = (message: string): void => {
      if (mounted.current) setDemo({ kind: 'error', message });
    };
    const outcome = await unlocking;
    if (!outcome.ok) return fail(MSG_SAMPLE_AUDIO);
    const loaded = await audio.getEngine();
    if (!loaded.ok) return fail(loaded.message);
    // Encode at the context's own rate, then decode those very samples.
    const made = makeSampleScreech(loaded.engine, outcome.sampleRate);
    if (!made.ok) return fail(made.message);
    if (!mounted.current) return;
    const handle = playWaveform(outcome.ctx, made.samples);
    playback.current = handle;
    setDemo({ kind: 'playing' });
    await handle.finished;
    if (!mounted.current || playback.current !== handle) return;
    playback.current = null;
    setDecoded(made.text);
    setDemo({ kind: 'done' });
  }

  const busy = demo.kind === 'working' || demo.kind === 'playing';
  const status =
    demo.kind === 'working'
      ? 'Summoning the sound.'
      : demo.kind === 'playing'
        ? 'Screeching. This page is listening to itself.'
        : demo.kind === 'done'
          ? `The page heard: ${decoded}`
          : '';

  return (
    <CrtFrame>
      <main className="landing" aria-labelledby="landing-title">
        <div className="row">
          <span className="grow" aria-hidden="true" />
          <ToggleCluster />
        </div>

        <div className="landing-grid">
          <section className="landing-hero" aria-label="What Screech is">
            <h1 id="landing-title" className="title fx-boot-title landing-title">
              SCREECH
            </h1>
            <p className="landing-tagline">{LANDING_TAGLINE}</p>
            <p className="note landing-blurb">{LANDING_BLURB}</p>
          </section>

          <section className="landing-how" aria-labelledby="how-title">
            <h2 id="how-title" className="label">
              How it works
            </h2>
            <ol className="landing-steps">
              {STEPS.map((step, i) => (
                <li key={step.text} className="landing-step">
                  <span className="landing-icon">{step.icon}</span>
                  <span className="landing-step-text">
                    <span className="landing-step-n">{i + 1}.</span> {step.text}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className="landing-try panel" aria-labelledby="try-title">
            <h2 id="try-title" className="label">
              Try it
            </h2>
            {laptop ? (
              <div className="landing-qr" data-testid="landing-qr">
                <SetupQr link={phoneLink} alt={`QR code that opens ${phoneLink}`} />
                <p className="note">{LABEL_OPEN_ON_PHONE}</p>
              </div>
            ) : null}
            <button
              type="button"
              className="btn hit fx-pulse landing-enter"
              data-testid="landing-enter"
              onClick={() => dispatch({ type: 'enterApp' })}
            >
              {LABEL_ENTER}
            </button>
            {laptop ? null : <p className="note landing-laptop-hint">{LABEL_LAPTOP_TOO}</p>}

            <button
              type="button"
              className="btn secondary hit landing-sample"
              data-testid="landing-sample"
              disabled={busy}
              onClick={playSample}
            >
              {LABEL_SAMPLE}
            </button>
            {demo.kind === 'error' ? (
              <p className="note is-error" role="alert">
                {demo.message}
              </p>
            ) : null}
            <p className="sr-only" role="status" data-testid="landing-status">
              {status}
            </p>
            {boardShown ? (
              <div ref={boardRef} className="landing-board">
                <OuijaBoard value={spelling.chars.join('')} elapsedMs={spelling.elapsedMs} />
              </div>
            ) : null}
            <p className="muted landing-honest">{SAMPLE_HONESTY_NOTE}</p>
          </section>
        </div>

        <section className="landing-modes" aria-labelledby="modes-title">
          <h2 id="modes-title" className="label">
            Pick a mode
          </h2>
          <div className="landing-cards">
            <button
              type="button"
              className="landing-card hit"
              data-testid="mode-speak"
              onClick={() => dispatch({ type: 'enterApp' })}
            >
              <span className="landing-card-title">{MODES[0]?.title}</span>
              <span className="landing-card-line">{MODES[0]?.line}</span>
            </button>
            {askDevice && !laptop ? (
              <div className="landing-card landing-device" role="group" aria-labelledby="device-title" data-testid="possession-device">
                <span className="landing-card-title">{MODES[1]?.title}</span>
                <span id="device-title" className="landing-card-line">
                  {LABEL_WHICH_DEVICE}
                </span>
                <button
                  type="button"
                  className="btn hit"
                  data-testid="possession-device-laptop"
                  onClick={() => dispatch({ type: 'openPossession' })}
                >
                  {LABEL_DEVICE_LAPTOP}
                </button>
                <button
                  type="button"
                  className="btn hit"
                  data-testid="possession-device-phone"
                  onClick={() => dispatch({ type: 'openPossessionPlayer' })}
                >
                  {LABEL_DEVICE_PHONE}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="landing-card hit"
                data-testid="mode-possession"
                onClick={() => (laptop ? dispatch({ type: 'openPossession' }) : setAskDevice(true))}
              >
                <span className="landing-card-title">{MODES[1]?.title}</span>
                <span className="landing-card-line">{MODES[1]?.line}</span>
              </button>
            )}
            <button
              type="button"
              className="landing-card hit"
              data-testid="mode-seance"
              onClick={() => dispatch({ type: 'openSeanceHost' })}
            >
              <span className="landing-card-title">{MODES[2]?.title}</span>
              <span className="landing-card-line">{MODES[2]?.line}</span>
            </button>
            <button
              type="button"
              className="landing-card hit"
              data-testid="mode-hunt"
              onClick={() => dispatch({ type: 'openHuntSetup' })}
            >
              <span className="landing-card-title">{MODES[3]?.title}</span>
              <span className="landing-card-line">{MODES[3]?.line}</span>
            </button>
          </div>
        </section>

        <footer className="landing-footer">
          <span>Built with Kiro for Kiroween 2026</span>
          <a className="hit landing-link" href={GITHUB_URL} target="_blank" rel="noreferrer">
            GitHub
          </a>
          {VIDEO_URL === null ? (
            <span className="muted" data-testid="landing-video">
              Watch the 3-minute video (coming soon)
            </span>
          ) : (
            <a className="hit landing-link" href={VIDEO_URL} target="_blank" rel="noreferrer">
              Watch the 3-minute video
            </a>
          )}
        </footer>
      </main>
    </CrtFrame>
  );
}
