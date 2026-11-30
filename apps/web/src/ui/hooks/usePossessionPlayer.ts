import { useCallback, useEffect, useRef, useState } from 'react';
import { decode, encode } from '@screech/core';
import { TRANSMIT_VOLUME } from '../../audio/constants';
import { startCapture } from '../../audio/capture';
import type { CaptureHandle } from '../../audio/capture';
import { loadEngine } from '../../audio/engine';
import type { GgwaveEngine } from '../../audio/engine';
import { readCapabilities } from '../../audio/env';
import { openMic, stopStream } from '../../audio/mic';
import { currentContext, ensureRunning, unlockAudio } from '../../audio/session';
import type { UnlockOutcome } from '../../audio/session';
import { playWaveform } from '../../audio/transmit';
import type { PlaybackHandle } from '../../audio/transmit';
import { budget } from '../../logic/byte-budget';
import { micSupport } from '../../logic/capabilities';
import type { Env } from '../../logic/capabilities';
import { possessionRoute } from '../../logic/possession-route';
import {
  AUDIO_STOPPED_MESSAGE,
  ENGINE_MESSAGE,
  MIC_LOST_MESSAGE,
  UNLOCK_TIMEOUT_MS,
  WRONG_TYPE_NOTE,
} from './usePossession';
import { MSG_INSECURE, MSG_NO_GETUSERMEDIA, MSG_UNLOCK_FAILED } from '../screens/Awaken';
import { markAwakenTapped } from './useSoundHint';

/** How long the context may take to be running before a screech. */
const RUNNING_CHECK_MS = 1000;
/** How long the wrong-type note stays. */
const NOTE_MS = 5000;
/** Decoded lines kept in "The demon said". */
export const SAID_KEEP = 3;
/** Own screeches kept for the self-echo rule. */
const SENT_KEEP = 8;

export const MSG_EMPTY_ANSWER = 'Write your answer first.';

/** Everything the hook touches outside React. Replace any of it in tests. */
export interface PossessionPlayerDeps {
  readonly unlockAudio: () => Promise<UnlockOutcome>;
  readonly ensureRunning: () => Promise<void>;
  readonly currentContext: () => AudioContext | null;
  readonly loadEngine: typeof loadEngine;
  readonly openMic: typeof openMic;
  readonly startCapture: typeof startCapture;
  readonly playWaveform: (ctx: AudioContext, wave: Float32Array) => PlaybackHandle;
  readonly capabilities: () => Env;
  readonly transmitVolume: number;
}

export type PlayerStatus = 'ready' | 'joining' | 'listening' | 'sending' | 'lost';

export interface PossessionPlayerLive {
  readonly analyser: AnalyserNode;
  readonly sampleRate: number;
}

export interface PossessionPlayerApi {
  readonly status: PlayerStatus;
  /** The riddle on the board, or null before the first one arrives. */
  readonly board: string | null;
  /** The last decoded lines, newest first. */
  readonly said: readonly string[];
  readonly answer: string;
  readonly setAnswer: (text: string) => void;
  /** True when the answer can be screeched right now. */
  readonly canSend: boolean;
  /** Plain words about the answer (too heavy, nothing written), or null. */
  readonly answerMessage: string | null;
  readonly live: PossessionPlayerLive | null;
  readonly note: string | null;
  readonly error: string | null;
  /** Call from the tap on JOIN THE RITUAL (and the retry tap). */
  readonly join: () => void;
  /** Called when the hold fires. Sends the answer as one text Packet. */
  readonly send: () => void;
}

function defaultDeps(): PossessionPlayerDeps {
  return {
    unlockAudio,
    ensureRunning,
    currentContext,
    loadEngine,
    openMic,
    startCapture,
    playWaveform,
    capabilities: readCapabilities,
    transmitVolume: TRANSMIT_VOLUME,
  };
}

/** Resolves with the value, or with `timedOut` once `ms` have passed. Never rejects. */
function race<T, F>(promise: Promise<T>, ms: number, timedOut: F): Promise<T | F> {
  return new Promise<T | F>((resolve) => {
    const timer = setTimeout(() => resolve(timedOut), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(timedOut);
      },
    );
  });
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** What the answer field holds, in terms of sending. Pure. */
export function readAnswer(text: string): { readonly sendable: boolean; readonly message: string | null } {
  if (text.trim() === '') return { sendable: false, message: null };
  const packet = encode({ type: 'text', text });
  const size = budget(packet);
  if (!packet.ok || size.status !== 'ok') {
    return { sendable: false, message: size.message ?? ENGINE_MESSAGE };
  }
  return { sendable: true, message: null };
}

/**
 * The phone side of Possession. One tap joins (unlock and mic inside the tap), then the
 * phone listens continuously. A decoded text Packet goes on the board. Sending stops
 * capture, screeches the answer as one text Packet and resumes listening. Plays no
 * Haunting Sound.
 */
export function usePossessionPlayer(injected?: Partial<PossessionPlayerDeps>): PossessionPlayerApi {
  const depsRef = useRef<PossessionPlayerDeps | null>(null);
  if (depsRef.current === null) depsRef.current = { ...defaultDeps(), ...injected };
  const deps = depsRef.current;

  const [status, setStatusState] = useState<PlayerStatus>('ready');
  const [board, setBoard] = useState<string | null>(null);
  const [said, setSaid] = useState<readonly string[]>([]);
  const [answer, setAnswerState] = useState('');
  const [live, setLive] = useState<PossessionPlayerLive | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const statusRef = useRef<PlayerStatus>('ready');
  const boardRef = useRef<string | null>(null);
  const answerRef = useRef('');
  const runRef = useRef(0); // bumped on unmount so in-flight work notices
  const joiningRef = useRef(false);
  const sendingRef = useRef(false);
  const engineRef = useRef<GgwaveEngine | null>(null);
  const captureRef = useRef<CaptureHandle | null>(null);
  const playbackRef = useRef<PlaybackHandle | null>(null);
  const sentRef = useRef<Uint8Array[]>([]);
  const noteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const packetRef = useRef<(bytes: Uint8Array) => void>(() => undefined);
  const micLostRef = useRef<() => void>(() => undefined);

  const setStatus = useCallback((next: PlayerStatus): void => {
    statusRef.current = next;
    setStatusState(next);
  }, []);

  const setAnswer = useCallback((text: string): void => {
    answerRef.current = text;
    setAnswerState(text);
  }, []);

  const showNote = useCallback((text: string): void => {
    setNote(text);
    if (noteTimerRef.current !== null) clearTimeout(noteTimerRef.current);
    noteTimerRef.current = setTimeout(() => {
      noteTimerRef.current = null;
      setNote((n) => (n === text ? null : n));
    }, NOTE_MS);
  }, []);

  const handlePacket = useCallback(
    (bytes: Uint8Array): void => {
      if (statusRef.current !== 'listening' || sendingRef.current) return;
      const routed = possessionRoute(decode(bytes), sentRef.current, bytes);
      if (routed.kind === 'ignore') return;
      if (routed.kind === 'wrong-type') {
        showNote(WRONG_TYPE_NOTE);
        return;
      }
      const text = routed.text;
      if (text.trim() === '') return;
      // The demon repeats its riddle every 20 s. The same riddle is not spelled twice in a row.
      if (text === boardRef.current) return;
      boardRef.current = text;
      setBoard(text);
      setSaid((lines) => [text, ...lines].slice(0, SAID_KEEP));
      setNote(null);
    },
    [showNote],
  );
  packetRef.current = handlePacket;

  const handleMicLost = useCallback((): void => {
    if (statusRef.current === 'sending') return; // capture was stopped on purpose
    captureRef.current = null;
    setLive(null);
    setError(MIC_LOST_MESSAGE);
    setStatus('lost');
  }, [setStatus]);
  micLostRef.current = handleMicLost;

  /** Opens capture on a stream. Returns false and sets the error when it cannot. */
  const listenOn = useCallback(
    async (ctx: AudioContext, stream: MediaStream, run: number): Promise<boolean> => {
      const stale = (): boolean => run !== runRef.current;
      let engine = engineRef.current;
      if (engine === null) {
        const loaded = await deps.loadEngine(ctx.sampleRate); // rate read from the context
        if (stale()) {
          stopStream(stream);
          return false;
        }
        if (!loaded.ok) {
          stopStream(stream);
          setError(loaded.message);
          setStatus('lost');
          return false;
        }
        engine = loaded.engine;
        engineRef.current = engine;
      }
      const live = engine;
      const capture = await deps.startCapture(ctx, stream, (s) => live.decode(s), {
        onPacketBytes: (bytes) => packetRef.current(bytes),
        onMicLost: () => micLostRef.current(),
      });
      if (stale()) {
        if (capture.ok) capture.handle.stop();
        else stopStream(stream);
        return false;
      }
      if (!capture.ok) {
        stopStream(stream);
        setError(capture.message);
        setStatus('lost');
        return false;
      }
      captureRef.current = capture.handle;
      setLive(capture.handle.analyser ? { analyser: capture.handle.analyser, sampleRate: ctx.sampleRate } : null);
      setError(null);
      setStatus('listening');
      return true;
    },
    [deps, setStatus],
  );

  const join = useCallback((): void => {
    // First statements: unlock and mic request run inside the tap, before any await.
    const unlocking = deps.unlockAudio();
    const support = micSupport(deps.capabilities());
    const micPending = support === 'ok' ? deps.openMic() : null;
    markAwakenTapped(); // the iPhone silent-switch hint shows after this tap
    const dropMic = async (): Promise<void> => {
      if (micPending === null) return;
      const mic = await micPending;
      if (mic.ok) stopStream(mic.stream);
    };
    if (joiningRef.current || statusRef.current === 'listening' || statusRef.current === 'sending') {
      void dropMic();
      return;
    }
    joiningRef.current = true;
    setStatus('joining');
    setError(null);
    const run = runRef.current;
    const fail = (message: string): void => {
      setError(message);
      setStatus('ready');
    };
    void (async () => {
      try {
        const outcome = await race(unlocking, UNLOCK_TIMEOUT_MS, null);
        if (run !== runRef.current) return void (await dropMic());
        if (outcome === null || !outcome.ok) {
          await dropMic();
          return fail(MSG_UNLOCK_FAILED);
        }
        if (support === 'insecure-context') {
          return fail(`${MSG_INSECURE} This page is not on a secure connection (HTTPS), so the microphone is blocked.`);
        }
        if (support === 'no-getusermedia' || micPending === null) {
          return fail(`${MSG_NO_GETUSERMEDIA} Microphone capture is not supported here.`);
        }
        const mic = await micPending;
        if (run !== runRef.current) {
          if (mic.ok) stopStream(mic.stream);
          return;
        }
        if (!mic.ok) return fail(mic.message);
        const ok = await listenOn(outcome.ctx, mic.stream, run);
        if (!ok && statusRef.current === 'joining') setStatus('ready');
      } finally {
        joiningRef.current = false;
      }
    })();
  }, [deps, listenOn, setStatus]);

  /** Opens the mic again after a screech. No tap is available, so a refusal shows the retry tap. */
  const resume = useCallback(
    async (run: number): Promise<void> => {
      const ctx = deps.currentContext();
      const mic = await deps.openMic();
      if (run !== runRef.current) {
        if (mic.ok) stopStream(mic.stream);
        return;
      }
      if (!mic.ok || ctx === null) {
        if (mic.ok) stopStream(mic.stream);
        setError(mic.ok ? MIC_LOST_MESSAGE : mic.message);
        setStatus('lost');
        return;
      }
      await listenOn(ctx, mic.stream, run);
    },
    [deps, listenOn, setStatus],
  );

  const send = useCallback((): void => {
    if (sendingRef.current || statusRef.current !== 'listening') return;
    const text = answerRef.current;
    const read = readAnswer(text);
    if (!read.sendable) return;
    const packet = encode({ type: 'text', text });
    if (!packet.ok) return;
    sendingRef.current = true;
    const run = runRef.current;
    setStatus('sending');
    // Holding the key stops capture, so the phone does not hear itself.
    captureRef.current?.stop();
    captureRef.current = null;
    setLive(null);
    void (async () => {
      try {
        await race(deps.ensureRunning(), RUNNING_CHECK_MS, undefined);
        if (run !== runRef.current) return;
        const ctx = deps.currentContext();
        if (ctx === null || ctx.state !== 'running') {
          showNote(AUDIO_STOPPED_MESSAGE);
          return;
        }
        let engine = engineRef.current;
        if (engine === null) {
          const loaded = await deps.loadEngine(ctx.sampleRate);
          if (run !== runRef.current) return;
          if (!loaded.ok) {
            showNote(ENGINE_MESSAGE);
            return;
          }
          engine = loaded.engine;
          engineRef.current = engine;
        }
        let wave: Float32Array;
        try {
          wave = engine.encode(packet.value, { volume: deps.transmitVolume });
        } catch {
          showNote(ENGINE_MESSAGE);
          return;
        }
        const handle = deps.playWaveform(ctx, wave);
        playbackRef.current = handle;
        sentRef.current = [
          ...sentRef.current.filter((b) => !sameBytes(b, packet.value)),
          packet.value,
        ].slice(-SENT_KEEP);
        setAnswer('');
        setNote(null);
        const result = await handle.finished;
        if (playbackRef.current === handle) playbackRef.current = null;
        if (run !== runRef.current) return;
        if (result === 'failed') showNote(AUDIO_STOPPED_MESSAGE);
      } finally {
        sendingRef.current = false;
        // Whatever happened, the phone listens again at once.
        if (run === runRef.current) void resume(run);
      }
    })();
  }, [deps, resume, setAnswer, setStatus, showNote]);

  // Coming back to the page: wake the context.
  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') void deps.ensureRunning();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [deps]);

  // Leaving the screen stops the mic and any screech.
  useEffect(
    () => () => {
      runRef.current += 1;
      if (noteTimerRef.current !== null) clearTimeout(noteTimerRef.current);
      playbackRef.current?.stop();
      playbackRef.current = null;
      captureRef.current?.stop();
      captureRef.current = null;
    },
    [],
  );

  const read = readAnswer(answer);
  return {
    status,
    board,
    said,
    answer,
    setAnswer,
    canSend: status === 'listening' && read.sendable,
    answerMessage: read.message,
    live,
    note,
    error,
    join,
    send,
  };
}
