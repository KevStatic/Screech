import { useCallback, useEffect, useRef, useState } from 'react';
import { decode, encode } from '@screech/core';
import { TRANSMIT_VOLUME } from '../../audio/constants';
import { startCapture } from '../../audio/capture';
import type { CaptureHandle } from '../../audio/capture';
import { loadEngine } from '../../audio/engine';
import type { GgwaveEngine } from '../../audio/engine';
import { readCapabilities } from '../../audio/env';
import { hauntPlayer } from '../../audio/haunt-player';
import type { HauntPlayer } from '../../audio/haunt-player';
import { openMic, stopStream } from '../../audio/mic';
import { currentContext, ensureRunning, unlockAudio } from '../../audio/session';
import type { UnlockOutcome } from '../../audio/session';
import { playWaveform } from '../../audio/transmit';
import type { PlaybackHandle } from '../../audio/transmit';
import { micSupport } from '../../logic/capabilities';
import type { Env } from '../../logic/capabilities';
import { dedupeStep } from '../../logic/dedupe';
import type { DedupeState } from '../../logic/dedupe';
import { quietState } from '../../logic/haunt-rules';
import type { OneShotName } from '../../logic/haunt-synth';
import type { Category, Riddle } from '../../logic/possession-bank';
import {
  createIdleState,
  drawFragmentOrder,
  gameTimeMs,
  possessionReducer,
} from '../../logic/possession-game';
import type { PossessionEvent, PossessionGameState } from '../../logic/possession-game';
import { possessionPlayAddress } from '../../logic/landing';
import { LEVEL_SETTINGS } from '../../logic/possession-levels';
import type { Level, LevelSettings, Tier } from '../../logic/possession-levels';
import { answerMatches, candidatesForName, candidatesForRiddle } from '../../logic/possession-match';
import { GOETIA_NUMBERS, pickDemonName } from '../../logic/possession-names';
import { pickReplacement, pickRiddles } from '../../logic/possession-pick';
import type { SeenLists } from '../../logic/possession-pick';
import { possessionRoute } from '../../logic/possession-route';
import {
  LEVEL_KEY,
  bestKey,
  demonKey,
  parseBestTimeMs,
  parseDemonName,
  parseLevel,
  parseSeenList,
  seenKey,
  serializeBestTimeMs,
  serializeDemonName,
  serializeLevel,
  serializeSeenList,
} from '../../logic/possession-storage';
import type { StorageLike } from '../../logic/possession-storage';
import { MSG_INSECURE, MSG_NO_GETUSERMEDIA, MSG_UNLOCK_FAILED } from '../screens/Awaken';
import { getSoundOn, useSoundPref } from './useSoundPref';

/** Time the audio unlock may take after the Start_Tap. */
export const UNLOCK_TIMEOUT_MS = 3000;
/** Time the context may take to be running before a screech. */
export const RUNNING_CHECK_MS = 1000;
/** How often the loop looks at the clock. */
export const TICK_MS = 250;
/** Repeat_Interval (Requirement 11.1). */
export const REPEAT_INTERVAL_MS = 20_000;
/** Final_Wait (Requirement 11.3). */
export const FINAL_WAIT_MS = 30_000;
/** The Echo_Guard lasts this long after a screech ends (Requirement 10.12). */
export const ECHO_GUARD_MS = 500;
/** Decode_Pause length, at least as long as every reaction sound (Requirement 14.2). */
export const DECODE_PAUSE_MS = 2000;
/** After a lost round: how long the answer and the penalty stay as the big status. */
export const LOST_REVEAL_MS = 6000;
/** After a lost round: how long "IT CHOOSES ANOTHER RIDDLE." shows before the replacement screeches. */
export const LOST_CHOOSING_MS = 2000;
/** How long the wrong-type note stays on the table. */
export const NOTE_MS = 5000;
/** Wait before a screech that could not start is tried again. */
export const SCREECH_RETRY_MS = 2000;

export const NAME_PACKET_TEXT = 'SPEAK MY NAME';
export const WRONG_TYPE_NOTE = 'The demon only hears words.';
export const MIC_LOST_MESSAGE = 'The listening circuit went quiet. Tap to listen again.';
export const AUDIO_STOPPED_MESSAGE = 'The sound stopped. The demon will try again.';
export const ENGINE_MESSAGE = 'The sound engine could not start. The next screech will try again.';
export const LEVELS: readonly Level[] = ['novice', 'adept', 'nightmare'];

/** Packets screeched this game that are kept for the self-echo rule. */
const SENT_KEEP = 8;

/** Everything the hook touches outside React. Replace any of it in tests. */
export interface PossessionDeps {
  readonly unlockAudio: () => Promise<UnlockOutcome>;
  readonly ensureRunning: () => Promise<void>;
  readonly currentContext: () => AudioContext | null;
  readonly loadEngine: typeof loadEngine;
  readonly openMic: typeof openMic;
  readonly startCapture: typeof startCapture;
  readonly playWaveform: (ctx: AudioContext, wave: Float32Array) => PlaybackHandle;
  readonly hauntPlayer: Pick<HauntPlayer, 'update' | 'play'>;
  /** localStorage, or null when it is not there. Every call is wrapped in try. */
  readonly storage: StorageLike | null;
  readonly capabilities: () => Env;
  /** Whether the Sound_Toggle is on. */
  readonly soundOn: () => boolean;
  readonly location: () => { readonly origin: string; readonly pathname: string; readonly hostname: string };
  /** Monotonic millisecond clock (performance.now()). Drives the Game_Clock. */
  readonly now: () => number;
  readonly random: () => number;
  readonly transmitVolume: number;
}

export type PossessionPhaseName = 'start' | 'table' | 'end';
export type PossessionFeedback = 'none' | 'sealed' | 'laugh' | 'lost';

export interface PossessionStartView {
  readonly level: Level;
  readonly levels: readonly Level[];
  readonly selectLevel: (level: Level) => void;
  /** `origin + pathname + ?play=possession`: the address the phone QR opens. */
  readonly siteAddress: string;
  /** True when a phone cannot open the Site_Address. */
  readonly loopback: boolean;
  readonly starting: boolean;
  readonly error: string | null;
  /** Call from the Start_Tap (and from the retry tap). */
  readonly start: () => void;
  readonly leave: () => void;
}

export interface PossessionLive {
  readonly analyser: AnalyserNode;
  readonly sampleRate: number;
}

function liveOf(handle: CaptureHandle, sampleRate: number): PossessionLive | null {
  return handle.analyser ? { analyser: handle.analyser, sampleRate } : null;
}

export interface PossessionTableView {
  readonly level: Level;
  /** True while the demon screeches ("IT SPEAKS"). Otherwise "IT LISTENS". */
  readonly speaking: boolean;
  /** 1 to 3. */
  readonly roundNumber: number;
  readonly seals: number;
  readonly strikes: number;
  readonly strikeLimit: number;
  readonly fragmentDisplay: LevelSettings['fragmentDisplay'];
  /** Capitals. Positioned: three entries, "_" for each hidden one. Reveal order: revealed ones only. */
  readonly fragments: readonly string[];
  readonly hint: string | null;
  readonly namePhase: boolean;
  readonly countdownSeconds: number | null;
  readonly countdownKind: 'repeat' | 'final' | null;
  readonly feedback: PossessionFeedback;
  /** True for the 2-second pause after an answer; the screen shows the feedback as the big status. */
  readonly feedbackActive: boolean;
  /** The mic analyser while the microphone is open, for the spectrogram and K-II meter. */
  readonly live: PossessionLive | null;
  /** Capitals, after a lost round. Never the riddle text. Shown for LOST_REVEAL_MS. */
  readonly lostAnswer: string | null;
  /** True for LOST_CHOOSING_MS after the lost answer, before the replacement screeches. */
  readonly choosing: boolean;
  /** True while this seal's riddle is a replacement for a lost one. */
  readonly newRiddle: boolean;
  readonly note: string | null;
  /** Plain message when the microphone stopped, with a tap to restart. */
  readonly micLost: string | null;
  readonly error: string | null;
  readonly restartMic: () => void;
  readonly leave: () => void;
}

export interface PossessionEndView {
  readonly outcome: 'won' | 'lost' | null;
  readonly level: Level;
  /** Capitals. */
  readonly demonName: string;
  readonly goetiaNumber: number | null;
  readonly gameTimeMs: number;
  readonly penaltiesMs: number;
  readonly bestTimeMs: number | null;
  readonly newBest: boolean;
  readonly playAgain: () => void;
  readonly leave: () => void;
}

export interface PossessionApi {
  readonly phase: PossessionPhaseName;
  readonly start: PossessionStartView;
  readonly table: PossessionTableView;
  readonly end: PossessionEndView;
}

interface EndInfo {
  readonly outcome: 'won' | 'lost';
  readonly demonName: string;
  readonly gameTimeMs: number;
  readonly penaltiesMs: number;
  readonly bestTimeMs: number | null;
  readonly newBest: boolean;
}

function defaultStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function defaultDeps(): PossessionDeps {
  return {
    unlockAudio,
    ensureRunning,
    currentContext,
    loadEngine,
    openMic,
    startCapture,
    playWaveform,
    hauntPlayer,
    storage: defaultStorage(),
    capabilities: readCapabilities,
    soundOn: getSoundOn,
    location: () => window.location,
    now: () => performance.now(),
    random: () => Math.random(),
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

function hex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

const EMPTY_GAME = createIdleState('novice');

export function usePossession(injected?: Partial<PossessionDeps>): PossessionApi {
  const depsRef = useRef<PossessionDeps | null>(null);
  if (depsRef.current === null) depsRef.current = { ...defaultDeps(), ...injected };
  const deps = depsRef.current;

  const soundPref = useSoundPref();

  // ---- storage helpers (every call in try/catch, Requirement 16.5) ----
  const readItem = useCallback(
    (key: string): string | null => {
      try {
        return deps.storage === null ? null : deps.storage.getItem(key);
      } catch {
        return null;
      }
    },
    [deps],
  );
  const writeItem = useCallback(
    (key: string, value: string): void => {
      try {
        deps.storage?.setItem(key, value);
      } catch {
        // Not persisted. The game goes on with in-memory values.
      }
    },
    [deps],
  );

  // ---- React state ----
  const [phase, setPhase] = useState<PossessionPhaseName>('start');
  const [level, setLevelState] = useState<Level>(() => {
    try {
      return parseLevel(deps.storage === null ? null : deps.storage.getItem(LEVEL_KEY));
    } catch {
      return 'novice';
    }
  });
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [game, setGame] = useState<PossessionGameState>(EMPTY_GAME);
  const [screeching, setScreeching] = useState(false);
  const [feedback, setFeedback] = useState<PossessionFeedback>('none');
  const [feedbackActive, setFeedbackActive] = useState(false);
  const feedbackTokenRef = useRef(0);
  const [live, setLive] = useState<PossessionLive | null>(null);
  const [lostAnswer, setLostAnswer] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  /** Seal count at which a replacement riddle is on the table, or null. */
  const [replacedAtSeals, setReplacedAtSeals] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [micLost, setMicLost] = useState<string | null>(null);
  const [tableError, setTableError] = useState<string | null>(null);
  const [endInfo, setEndInfo] = useState<EndInfo | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => deps.now());

  // ---- refs: the loop reads these, never stale state ----
  const levelRef = useRef<Level>(level);
  levelRef.current = level;
  const gameRef = useRef<PossessionGameState>(EMPTY_GAME);
  const runRef = useRef(0); // bumped by every stop, so in-flight work notices
  const runningRef = useRef(false); // a game is on the table
  const startingRef = useRef(false);
  const busyRef = useRef(false); // a screech is being set up or is playing
  const screechingRef = useRef(false);
  const micOpenRef = useRef(false);
  const pauseCountRef = useRef(0); // Decode_Pause count
  const echoGuardUntilRef = useRef(0);
  const retryAtRef = useRef(0);
  const sentRef = useRef<Uint8Array[]>([]);
  const dedupeRef = useRef<DedupeState>(new Map());
  const seenRef = useRef<SeenLists>({ easy: [], medium: [], hard: [] });
  const engineRef = useRef<GgwaveEngine | null>(null);
  const captureRef = useRef<CaptureHandle | null>(null);
  const playbackRef = useRef<PlaybackHandle | null>(null);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const packetRef = useRef<(bytes: Uint8Array) => void>(() => undefined);
  const micLostRef = useRef<() => void>(() => undefined);
  const tickRef = useRef<() => void>(() => undefined);

  const pushQuiet = useCallback((): void => {
    deps.hauntPlayer.update({
      quiet: quietState({
        screen: 'possession',
        captureActive: micOpenRef.current,
        playbackRunning: screechingRef.current,
        decodePaused: pauseCountRef.current > 0,
      }),
      soundOn: deps.soundOn(),
    });
  }, [deps]);

  // The sound bridge in App.tsx also updates the player. Run after it when the toggle changes.
  useEffect(() => {
    pushQuiet();
  }, [soundPref.on, pushQuiet]);

  const later = useCallback((fn: () => void, ms: number): void => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
  }, []);

  /** Shows an answer's feedback as the big status for the length of the Decode_Pause. */
  const showFeedback = useCallback(
    (kind: PossessionFeedback): void => {
      setFeedback(kind);
      setFeedbackActive(true);
      feedbackTokenRef.current += 1;
      const token = feedbackTokenRef.current;
      later(() => {
        if (token === feedbackTokenRef.current) setFeedbackActive(false);
      }, DECODE_PAUSE_MS);
    },
    [later],
  );

  const apply = useCallback((event: PossessionEvent): PossessionGameState => {
    const current = gameRef.current;
    const next = possessionReducer(current, event, LEVEL_SETTINGS[current.level]);
    gameRef.current = next;
    setGame(next);
    return next;
  }, []);

  /** Stops the screech, the mic and every timer. Does not touch React state. */
  const stopEverything = useCallback((): void => {
    runRef.current += 1;
    runningRef.current = false;
    busyRef.current = false;
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current.clear();
    const playback = playbackRef.current;
    playbackRef.current = null;
    playback?.stop();
    const capture = captureRef.current;
    captureRef.current = null;
    capture?.stop();
    setLive(null);
    setFeedbackActive(false);
    setChoosing(false);
    screechingRef.current = false;
    micOpenRef.current = false;
    pauseCountRef.current = 0;
    echoGuardUntilRef.current = 0;
    retryAtRef.current = 0;
    pushQuiet();
  }, [pushQuiet]);

  // ---- Reaction sounds and the Decode_Pause (Requirement 14) ----
  const reaction = useCallback(
    (name: OneShotName, then?: () => void): void => {
      const ctx = deps.currentContext();
      const canPlay = deps.soundOn() && ctx !== null && ctx.state === 'running';
      if (!canPlay) {
        // No sound, no pause (14.6).
        then?.();
        return;
      }
      const run = runRef.current;
      pauseCountRef.current += 1;
      pushQuiet(); // not quiet during the pause, so the player lets the sound through
      deps.hauntPlayer.play(name);
      later(() => {
        if (run !== runRef.current) return;
        pauseCountRef.current = Math.max(0, pauseCountRef.current - 1);
        pushQuiet();
        then?.();
        tickRef.current();
      }, DECODE_PAUSE_MS);
    },
    [deps, later, pushQuiet],
  );

  // ---- End of a game ----
  const finish = useCallback(
    (final: PossessionGameState): void => {
      const outcome = final.outcome === 'won' ? 'won' : 'lost';
      // Screech, mic and timers stop before the End_Screen shows (15.7).
      stopEverything();
      const timeMs = Math.round(gameTimeMs(final, final.endedAtMs ?? deps.now()));
      const stored = parseBestTimeMs(readItem(bestKey(final.level)));
      let best = stored;
      let newBest = false;
      if (outcome === 'won' && (stored === null || timeMs < stored)) {
        best = timeMs;
        newBest = true;
        writeItem(bestKey(final.level), serializeBestTimeMs(timeMs));
      }
      setEndInfo({
        outcome,
        demonName: final.demonName,
        gameTimeMs: timeMs,
        penaltiesMs: final.penaltiesMs,
        bestTimeMs: best,
        newBest,
      });
      setScreeching(false);
      setPhase('end');
      if (outcome === 'lost') {
        const ctx = deps.currentContext();
        if (deps.soundOn() && ctx !== null && ctx.state === 'running') {
          deps.hauntPlayer.play('awaken');
        }
      }
    },
    [deps, readItem, stopEverything, writeItem],
  );

  // ---- Riddles: seen lists and replacement ----
  const markSeen = useCallback(
    (riddle: Riddle): void => {
      const tier: Tier = riddle.tier;
      const list = seenRef.current[tier];
      if (list.includes(riddle.id)) return;
      seenRef.current = { ...seenRef.current, [tier]: [...list, riddle.id] };
      writeItem(seenKey(tier), serializeSeenList(seenRef.current[tier]));
    },
    [writeItem],
  );

  const chooseReplacement = useCallback((): void => {
    const g = gameRef.current;
    if (g.outcome !== 'running' || g.phase.kind !== 'replacement') return;
    // The riddles not shown yet count as shown, so a replacement never repeats one
    // of them or its category (Requirements 6.2, 6.6).
    const upcoming = g.riddles.slice(g.seals);
    const excludeIds: readonly string[] = [...g.shownRiddleIds, ...upcoming.map((r) => r.id)];
    const excludeCategories: readonly Category[] = [
      ...g.shownCategories,
      ...upcoming.map((r) => r.category),
    ];
    const picked = pickReplacement(
      g.phase.tier,
      excludeIds,
      excludeCategories,
      seenRef.current,
      deps.random,
    );
    seenRef.current = picked.seenLists;
    apply({
      type: 'replacementChosen',
      nowMs: deps.now(),
      riddle: picked.riddle,
      seenLists: picked.seenLists,
    });
  }, [apply, deps]);

  /** A round was lost (third wrong answer or the Final_Wait). */
  const afterRoundLoss = useCallback(
    (before: PossessionGameState, after: PossessionGameState): void => {
      if (after.outcome !== 'running') {
        finish(after);
        return;
      }
      if (before.phase.kind === 'round') {
        setLostAnswer(before.phase.round.riddle.primaryAnswer.toUpperCase());
      }
      setFeedback('lost');
      setReplacedAtSeals(after.seals);
      // Decoding stays paused while the answer is read, then while the demon chooses.
      const run = runRef.current;
      pauseCountRef.current += 1;
      pushQuiet(); // not quiet during the pause, so the whisper gets through
      const ctx = deps.currentContext();
      if (deps.soundOn() && ctx !== null && ctx.state === 'running') {
        deps.hauntPlayer.play('whisper'); // possession growth
      }
      later(() => {
        if (run !== runRef.current) return;
        setLostAnswer(null);
        setChoosing(true);
        later(() => {
          if (run !== runRef.current) return;
          setChoosing(false);
          pauseCountRef.current = Math.max(0, pauseCountRef.current - 1);
          pushQuiet();
          chooseReplacement();
          tickRef.current(); // the replacement screeches now
        }, LOST_CHOOSING_MS);
      }, LOST_REVEAL_MS);
    },
    [chooseReplacement, deps, finish, later, pushQuiet],
  );

  // ---- Screech ----
  const screech = useCallback(
    async (text: string): Promise<void> => {
      if (busyRef.current) return;
      busyRef.current = true;
      const run = runRef.current;
      const stale = (): boolean => run !== runRef.current;
      const fail = (message: string): void => {
        setTableError(message);
        retryAtRef.current = deps.now() + SCREECH_RETRY_MS;
      };
      try {
        await race(deps.ensureRunning(), RUNNING_CHECK_MS, undefined);
        if (stale()) return;
        const ctx = deps.currentContext();
        if (ctx === null || ctx.state !== 'running') {
          fail(AUDIO_STOPPED_MESSAGE);
          return;
        }
        const packet = encode({ type: 'text', text });
        if (!packet.ok) {
          fail(ENGINE_MESSAGE);
          return;
        }
        // The rate comes from the context at run time. Never hardcoded.
        const loaded = await deps.loadEngine(ctx.sampleRate);
        if (stale()) return;
        if (!loaded.ok) {
          fail(ENGINE_MESSAGE);
          return;
        }
        let wave: Float32Array;
        try {
          wave = loaded.engine.encode(packet.value, { volume: deps.transmitVolume });
        } catch {
          fail(ENGINE_MESSAGE);
          return;
        }
        if (stale()) return;

        const handle = deps.playWaveform(ctx, wave);
        playbackRef.current = handle;
        screechingRef.current = true;
        echoGuardUntilRef.current = Number.POSITIVE_INFINITY; // guard holds while it plays
        sentRef.current = [
          ...sentRef.current.filter((b) => !sameBytes(b, packet.value)),
          packet.value,
        ].slice(-SENT_KEEP);
        setTableError(null);
        setScreeching(true);
        const started = apply({ type: 'screechStarted', nowMs: deps.now() });
        if (started.phase.kind === 'round' && started.phase.round.screechCount === 1) {
          markSeen(started.phase.round.riddle);
        }
        pushQuiet();

        const result = await handle.finished;
        if (playbackRef.current === handle) playbackRef.current = null;
        if (stale()) return;
        const endedAt = deps.now();
        echoGuardUntilRef.current = endedAt + ECHO_GUARD_MS;
        screechingRef.current = false;
        setScreeching(false);
        apply({ type: 'screechEnded', nowMs: endedAt });
        pushQuiet();
        if (result === 'failed' && ctx.state !== 'running') fail(AUDIO_STOPPED_MESSAGE);
      } finally {
        // stop() already cleared the guard; a stale run must not clear a newer run's guard.
        if (!stale()) busyRef.current = false;
      }
    },
    [apply, deps, markSeen, pushQuiet],
  );

  // ---- The loop: repeat, final wait, name phase ----
  const tick = useCallback((): void => {
    if (!runningRef.current) return;
    const now = deps.now();
    setNowMs(now);
    const g = gameRef.current;
    if (g.outcome !== 'running') return;
    if (busyRef.current || g.screeching || pauseCountRef.current > 0) return;
    if (now < retryAtRef.current) return;
    const settings = LEVEL_SETTINGS[g.level];
    const phaseNow = g.phase;
    if (phaseNow.kind === 'round') {
      const count = phaseNow.round.screechCount;
      if (count === 0) {
        void screech(phaseNow.round.riddle.text);
      } else if (count < settings.screechLimit) {
        if (now - g.timerAnchorMs >= REPEAT_INTERVAL_MS) void screech(phaseNow.round.riddle.text);
      } else if (now - g.timerAnchorMs >= FINAL_WAIT_MS) {
        const after = apply({ type: 'finalWaitElapsed', nowMs: now });
        afterRoundLoss(g, after);
      }
    } else if (phaseNow.kind === 'name') {
      if (phaseNow.screechCount === 0 || now - g.timerAnchorMs >= REPEAT_INTERVAL_MS) {
        void screech(NAME_PACKET_TEXT);
      }
    }
  }, [afterRoundLoss, apply, deps, screech]);
  tickRef.current = tick;

  // ---- Listening ----
  const handlePacket = useCallback(
    (bytes: Uint8Array): void => {
      if (!runningRef.current) return;
      const now = deps.now();
      // Echo_Guard (10.4) and Decode_Pause (10.6): drop everything.
      if (screechingRef.current || now < echoGuardUntilRef.current) return;
      if (pauseCountRef.current > 0) return;
      const routed = possessionRoute(decode(bytes), sentRef.current, bytes);
      if (routed.kind === 'ignore') return;
      const deduped = dedupeStep(dedupeRef.current, hex(bytes), now);
      dedupeRef.current = deduped.state;
      if (!deduped.show) return; // same transmission heard twice (10.10)
      if (routed.kind === 'wrong-type') {
        setNote(WRONG_TYPE_NOTE);
        later(() => setNote((n) => (n === WRONG_TYPE_NOTE ? null : n)), NOTE_MS);
        return;
      }
      const before = gameRef.current;
      if (before.outcome !== 'running') return;
      if (before.phase.kind === 'round') {
        const correct = answerMatches(routed.text, candidatesForRiddle(before.phase.round.riddle)) !== 'none';
        setNote(null);
        setLostAnswer(null);
        const after = apply({ type: 'answer', nowMs: now, correct });
        if (after.outcome !== 'running' || after.phase.kind === 'replacement') {
          afterRoundLoss(before, after);
        } else if (correct) {
          showFeedback('sealed');
          reaction('sealed-thud'); // the next round starts when the pause ends
        } else {
          showFeedback('laugh');
          reaction('broken-crackle');
        }
      } else if (before.phase.kind === 'name') {
        const correct = answerMatches(routed.text, candidatesForName(before.demonName)) !== 'none';
        setNote(null);
        const after = apply({ type: 'nameAnswer', nowMs: now, correct });
        if (after.outcome !== 'running') {
          finish(after);
        } else {
          showFeedback('laugh');
          reaction('whisper'); // possession growth
        }
      }
    },
    [afterRoundLoss, apply, deps, finish, later, reaction, showFeedback],
  );
  packetRef.current = handlePacket;

  const handleMicLost = useCallback((): void => {
    if (!runningRef.current) return;
    micOpenRef.current = false;
    captureRef.current = null;
    setMicLost(MIC_LOST_MESSAGE);
    pushQuiet();
  }, [pushQuiet]);
  micLostRef.current = handleMicLost;

  // ---- Start ----
  const beginGame = useCallback((): void => {
    const chosen = levelRef.current;
    const seen: SeenLists = {
      easy: parseSeenList(readItem(seenKey('easy')), 'easy'),
      medium: parseSeenList(readItem(seenKey('medium')), 'medium'),
      hard: parseSeenList(readItem(seenKey('hard')), 'hard'),
    };
    const picked = pickRiddles(chosen, seen, deps.random);
    seenRef.current = picked.seenLists;
    const lastName = parseDemonName(readItem(demonKey(chosen)), chosen);
    const name = pickDemonName(chosen, lastName, deps.random);
    writeItem(demonKey(chosen), serializeDemonName(name));
    const order = drawFragmentOrder(deps.random);

    sentRef.current = [];
    dedupeRef.current = new Map();
    echoGuardUntilRef.current = 0;
    retryAtRef.current = 0;
    pauseCountRef.current = 0;
    const now = deps.now();
    gameRef.current = createIdleState(chosen);
    apply({
      type: 'start',
      nowMs: now,
      riddles: picked.riddles,
      demonName: name,
      fragmentOrder: order,
      seenLists: picked.seenLists,
    });
    runningRef.current = true;
    micOpenRef.current = true;
    setFeedback('none');
    setFeedbackActive(false);
    setLostAnswer(null);
    setChoosing(false);
    setReplacedAtSeals(null);
    setNote(null);
    setMicLost(null);
    setTableError(null);
    setEndInfo(null);
    setScreeching(false);
    setNowMs(now);
    setPhase('table');
    pushQuiet();
    tickRef.current(); // the first screech is due at once
  }, [apply, deps, pushQuiet, readItem, writeItem]);

  const start = useCallback((): void => {
    // First statements: unlock and mic request run inside the tap, before any await.
    const unlocking = deps.unlockAudio();
    const support = micSupport(deps.capabilities());
    const micPending = support === 'ok' ? deps.openMic() : null;
    if (startingRef.current) {
      // A second tap while starting: close the extra stream.
      void micPending?.then((mic) => {
        if (mic.ok) stopStream(mic.stream);
      });
      return;
    }
    startingRef.current = true;
    setStarting(true);
    setStartError(null);
    const run = runRef.current;

    const dropMic = async (): Promise<void> => {
      if (micPending === null) return;
      const mic = await micPending;
      if (mic.ok) stopStream(mic.stream);
    };

    void (async () => {
      try {
        const outcome = await race(unlocking, UNLOCK_TIMEOUT_MS, null);
        if (run !== runRef.current) {
          await dropMic();
          return;
        }
        if (outcome === null || !outcome.ok) {
          await dropMic();
          setStartError(MSG_UNLOCK_FAILED);
          return;
        }
        if (support === 'insecure-context') {
          setStartError(
            `${MSG_INSECURE} This page is not on a secure connection (HTTPS), so the microphone is blocked.`,
          );
          return;
        }
        if (support === 'no-getusermedia' || micPending === null) {
          setStartError(`${MSG_NO_GETUSERMEDIA} Microphone capture is not supported here.`);
          return;
        }
        const mic = await micPending;
        if (run !== runRef.current) {
          if (mic.ok) stopStream(mic.stream);
          return;
        }
        if (!mic.ok) {
          setStartError(mic.message);
          return;
        }
        const ctx = outcome.ctx;
        const loaded = await deps.loadEngine(ctx.sampleRate); // rate read from the context
        if (run !== runRef.current) {
          stopStream(mic.stream);
          return;
        }
        if (!loaded.ok) {
          stopStream(mic.stream);
          setStartError(loaded.message);
          return;
        }
        engineRef.current = loaded.engine;
        const capture = await deps.startCapture(ctx, mic.stream, (s) => loaded.engine.decode(s), {
          onPacketBytes: (bytes) => packetRef.current(bytes),
          onMicLost: () => micLostRef.current(),
        });
        if (run !== runRef.current) {
          if (capture.ok) capture.handle.stop();
          else stopStream(mic.stream);
          return;
        }
        if (!capture.ok) {
          stopStream(mic.stream);
          setStartError(capture.message);
          return;
        }
        captureRef.current = capture.handle;
        setLive(liveOf(capture.handle, ctx.sampleRate));
        beginGame();
      } finally {
        startingRef.current = false;
        setStarting(false);
      }
    })();
  }, [beginGame, deps]);

  /** Tap to listen again after the mic stopped. The game and its clock keep running. */
  const restartMic = useCallback((): void => {
    const unlocking = deps.unlockAudio();
    const micPending = deps.openMic();
    const run = runRef.current;
    void (async () => {
      const outcome = await race(unlocking, UNLOCK_TIMEOUT_MS, null);
      const mic = await micPending;
      const abandon = (): void => {
        if (mic.ok) stopStream(mic.stream);
      };
      if (run !== runRef.current || !runningRef.current) return abandon();
      if (outcome === null || !outcome.ok) {
        abandon();
        setMicLost(MSG_UNLOCK_FAILED);
        return;
      }
      if (!mic.ok) {
        setMicLost(mic.message);
        return;
      }
      const engine = engineRef.current ?? (await deps.loadEngine(outcome.ctx.sampleRate).then((r) => (r.ok ? r.engine : null)));
      if (run !== runRef.current || !runningRef.current) return abandon();
      if (engine === null) {
        abandon();
        setMicLost(ENGINE_MESSAGE);
        return;
      }
      engineRef.current = engine;
      captureRef.current?.stop();
      const capture = await deps.startCapture(outcome.ctx, mic.stream, (s) => engine.decode(s), {
        onPacketBytes: (bytes) => packetRef.current(bytes),
        onMicLost: () => micLostRef.current(),
      });
      if (run !== runRef.current || !runningRef.current) {
        if (capture.ok) capture.handle.stop();
        else abandon();
        return;
      }
      if (!capture.ok) {
        abandon();
        setMicLost(capture.message);
        return;
      }
      captureRef.current = capture.handle;
      setLive(liveOf(capture.handle, outcome.ctx.sampleRate));
      micOpenRef.current = true;
      setMicLost(null);
      pushQuiet();
    })();
  }, [deps, pushQuiet]);

  const leave = useCallback((): void => {
    stopEverything();
    gameRef.current = EMPTY_GAME;
    setGame(EMPTY_GAME);
    setScreeching(false);
    setEndInfo(null);
    setPhase('start');
  }, [stopEverything]);

  const playAgain = useCallback((): void => {
    // Back to the Start_Screen with the same Level selected.
    stopEverything();
    gameRef.current = EMPTY_GAME;
    setGame(EMPTY_GAME);
    setEndInfo(null);
    setStartError(null);
    setPhase('start');
  }, [stopEverything]);

  const selectLevel = useCallback(
    (next: Level): void => {
      levelRef.current = next;
      setLevelState(next);
      writeItem(LEVEL_KEY, serializeLevel(next));
    },
    [writeItem],
  );

  // The loop: read the clock every 250 ms while a game is on the table.
  useEffect(() => {
    if (phase !== 'table') return undefined;
    const id = setInterval(() => tickRef.current(), TICK_MS);
    return () => clearInterval(id);
  }, [phase]);

  // Coming back to the page: wake the context.
  useEffect(() => {
    if (phase !== 'table') return undefined;
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') void deps.ensureRunning();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [phase, deps]);

  // Leaving the screen stops everything.
  useEffect(
    () => () => {
      stopEverything();
    },
    [stopEverything],
  );

  // ---- Views ----
  const settings = LEVEL_SETTINGS[game.level];
  const roundNumber = Math.min(3, game.seals + 1);
  const positioned = settings.fragmentDisplay === 'positioned';
  const fragments: readonly string[] = positioned
    ? [0, 1, 2].map((i) =>
        game.revealedFragments.includes(i as 0 | 1 | 2) ? (game.fragments[i] ?? '').toUpperCase() : '_',
      )
    : game.revealedFragments.map((i) => (game.fragments[i] ?? '').toUpperCase());

  let hint: string | null = null;
  let countdownSeconds: number | null = null;
  let countdownKind: 'repeat' | 'final' | null = null;
  if (game.phase.kind === 'round') {
    hint = game.phase.round.hint;
  }
  if (game.outcome === 'running' && !game.screeching) {
    const left = (waitMs: number): number =>
      Math.max(0, Math.ceil((game.timerAnchorMs + waitMs - nowMs) / 1000));
    if (game.phase.kind === 'round' && game.phase.round.screechCount > 0) {
      if (game.phase.round.screechCount < settings.screechLimit) {
        countdownSeconds = left(REPEAT_INTERVAL_MS);
        countdownKind = 'repeat';
      } else {
        countdownSeconds = left(FINAL_WAIT_MS);
        countdownKind = 'final';
      }
    } else if (game.phase.kind === 'name' && game.phase.screechCount > 0) {
      countdownSeconds = left(REPEAT_INTERVAL_MS);
      countdownKind = 'repeat';
    }
  }

  const pickedLocation = deps.location();
  const startView: PossessionStartView = {
    level,
    levels: LEVELS,
    selectLevel,
    siteAddress: possessionPlayAddress(pickedLocation.origin, pickedLocation.pathname),
    loopback: isLoopbackHost(pickedLocation.hostname),
    starting,
    error: startError,
    start,
    leave,
  };

  const tableView: PossessionTableView = {
    level: game.level,
    speaking: screeching,
    roundNumber,
    seals: game.seals,
    strikes: game.strikes,
    strikeLimit: settings.strikeLimit,
    fragmentDisplay: settings.fragmentDisplay,
    fragments,
    hint,
    namePhase: game.phase.kind === 'name',
    countdownSeconds,
    countdownKind,
    feedback,
    feedbackActive,
    live,
    lostAnswer,
    choosing,
    newRiddle: replacedAtSeals !== null && replacedAtSeals === game.seals,
    note,
    micLost,
    error: tableError,
    restartMic,
    leave,
  };

  const endView: PossessionEndView = {
    outcome: endInfo?.outcome ?? null,
    level: endInfo === null ? level : game.level,
    demonName: (endInfo?.demonName ?? '').toUpperCase(),
    goetiaNumber: endInfo === null ? null : (GOETIA_NUMBERS[endInfo.demonName] ?? null),
    gameTimeMs: endInfo?.gameTimeMs ?? 0,
    penaltiesMs: endInfo?.penaltiesMs ?? 0,
    bestTimeMs: endInfo?.bestTimeMs ?? null,
    newBest: endInfo?.newBest ?? false,
    playAgain,
    leave,
  };

  return { phase, start: startView, table: tableView, end: endView };
}
