import { MIC_BLOCKED_MESSAGE, type MicFailureReason } from './mic-messages';
import type { HuntNavIntake } from './hunt-route';
import type { ScreenState } from './screen-state';

export type Screen =
  | 'landing'
  | 'awaken'
  | 'speak'
  | 'screeching'
  | 'listen'
  | 'reveal'
  | 'garbled'
  | 'sealed'
  | 'hunt-setup'
  | 'hunt-reveal'
  | 'hunt-complete'
  | 'seance-host'
  | 'possession'
  | 'possession-player';
export type MicStatus =
  | 'unprobed'
  | 'granted'
  | 'denied'
  | 'blocked'
  | 'insecure-context'
  | 'no-getusermedia'
  | 'skipped';

export interface FlowState {
  readonly screen: Screen;
  readonly mic: MicStatus;
  readonly transmitting: boolean;
  readonly listening: boolean;
  /** Plain-words message (15.6, 15.7). */
  readonly notice: string | null;
  /** Mic retry taps used, capped at MAX_MIC_ATTEMPTS (4.7). */
  readonly micAttempts: number;
  /** Hold fired while the context was not running; the wake control is shown. */
  readonly wakePending: boolean;
  readonly received: Extract<ScreenState, { kind: 'reveal' }> | null;
  /** Screen the Ghost Hunt setup returns to. */
  readonly huntReturn: 'landing' | 'awaken' | 'speak';
  /** The clue shown on hunt-reveal or hunt-complete. An `already` clue never lands here. */
  readonly hunt: HuntNavIntake | null;
}

export type FlowEvent =
  | { readonly type: 'enterApp' }
  | { readonly type: 'unlocked' }
  | { readonly type: 'micResult'; readonly status: MicStatus }
  | { readonly type: 'continueWithoutListening' }
  | { readonly type: 'retryMic' }
  | { readonly type: 'openListen' }
  | { readonly type: 'leaveListen' }
  | { readonly type: 'holdFired'; readonly contextRunning: boolean }
  | { readonly type: 'wakeTapped' }
  | { readonly type: 'startTransmit' }
  | { readonly type: 'transmitEnded' }
  | { readonly type: 'received'; readonly state: ScreenState }
  | { readonly type: 'back'; readonly target: 'speak' | 'listen' }
  | { readonly type: 'inputEdited' }
  | { readonly type: 'cardSelected' }
  | { readonly type: 'openHuntSetup' }
  | { readonly type: 'closeHuntSetup' }
  | { readonly type: 'openSeanceHost' }
  | { readonly type: 'closeSeanceHost' }
  | { readonly type: 'openPossession' }
  | { readonly type: 'closePossession' }
  | { readonly type: 'openPossessionPlayer' }
  | { readonly type: 'closePossessionPlayer' }
  | { readonly type: 'replyFromReveal' }
  | { readonly type: 'huntReceived'; readonly intake: HuntNavIntake }
  | { readonly type: 'huntRevealDone' }
  | { readonly type: 'huntBack'; readonly target: 'speak' | 'listen' }
  | { readonly type: 'huntRestart' };

export const MAX_MIC_ATTEMPTS = 3;
export const NOTICE_LISTEN_BLOCKED = 'Listening is unavailable until the transmission ends.';
export const NOTICE_SEND_BLOCKED = 'Sending is unavailable while listening.';

export const INITIAL_FLOW_STATE: FlowState = {
  screen: 'awaken',
  mic: 'unprobed',
  transmitting: false,
  listening: false,
  notice: null,
  micAttempts: 0,
  wakePending: false,
  received: null,
  huntReturn: 'awaken',
  hunt: null,
};

/** First screen for a visitor who skipped the landing page (`?app`). */
export const APP_FLOW_STATE: FlowState = INITIAL_FLOW_STATE;
/** First screen for everyone else: the landing page. */
export const LANDING_FLOW_STATE: FlowState = { ...INITIAL_FLOW_STATE, screen: 'landing' };

/** First screen for the phone player of Possession (`?play=possession`). */
export const POSSESSION_PLAYER_FLOW_STATE: FlowState = {
  ...INITIAL_FLOW_STATE,
  screen: 'possession-player',
  huntReturn: 'landing',
};
export function canTransmit(state: FlowState): boolean {
  return !state.listening && !state.transmitting;
}

export function canListen(state: FlowState): boolean {
  return state.mic === 'granted' && !state.transmitting;
}

/** Why Listen cannot open because of the mic, or null when the mic is not the cause. */
export function listenUnavailableReason(state: FlowState): string | null {
  return state.mic === 'blocked' ? MIC_BLOCKED_MESSAGE : null;
}

/** Maps a failed mic request to the flow status. 'unavailable' is treated as denied. */
export function micStatusForFailure(reason: MicFailureReason): MicStatus {
  return reason === 'blocked' ? 'blocked' : 'denied';
}

function startTransmit(state: FlowState): FlowState {
  if (state.listening) return { ...state, wakePending: false, notice: NOTICE_SEND_BLOCKED };
  if (state.transmitting) return { ...state, wakePending: false };
  return {
    ...state,
    screen: 'screeching',
    transmitting: true,
    wakePending: false,
    notice: null,
  };
}

function openListen(state: FlowState): FlowState {
  if (state.transmitting) return { ...state, wakePending: false, notice: NOTICE_LISTEN_BLOCKED };
  if (!canListen(state) || state.screen !== 'speak') return { ...state, wakePending: false };
  return { ...state, screen: 'listen', listening: true, wakePending: false, notice: null };
}

function leaveToSpeak(state: FlowState): FlowState {
  return { ...state, screen: 'speak', listening: false, received: null, hunt: null, notice: null };
}

/** Back to Listen with capture wanted again, or to Speak when Listen is unavailable. */
function huntToListen(state: FlowState): FlowState {
  if (!canListen(state)) return leaveToSpeak(state);
  return { ...state, screen: 'listen', listening: true, received: null, hunt: null, notice: null };
}

export function flowReducer(state: FlowState, event: FlowEvent): FlowState {
  switch (event.type) {
    case 'enterApp':
      return state.screen === 'landing' ? { ...state, screen: 'awaken', notice: null } : state;
    case 'unlocked':
      return state.screen === 'awaken' ? { ...state, notice: null } : state;

    case 'micResult':
      if (state.screen !== 'awaken') return state;
      if (event.status === 'granted') {
        return { ...state, mic: 'granted', screen: 'speak', notice: null };
      }
      return { ...state, mic: event.status, notice: null };

    case 'continueWithoutListening':
      if (state.screen !== 'awaken' || state.mic === 'granted') return state;
      return { ...state, mic: 'skipped', screen: 'speak', notice: null };

    case 'retryMic':
      if (state.screen !== 'awaken' || state.mic === 'granted') return state;
      if (state.micAttempts >= MAX_MIC_ATTEMPTS) return state;
      return { ...state, mic: 'unprobed', micAttempts: state.micAttempts + 1, notice: null };

    case 'openListen':
      return openListen(state);

    case 'leaveListen':
      return state.screen === 'listen' ? leaveToSpeak(state) : state;

    case 'holdFired':
      if (state.screen !== 'speak') return state;
      if (event.contextRunning) return startTransmit(state);
      if (state.listening) return { ...state, notice: NOTICE_SEND_BLOCKED };
      return { ...state, wakePending: true };

    case 'wakeTapped':
      if (state.screen !== 'speak') return state;
      return startTransmit(state);

    case 'startTransmit':
      if (state.screen !== 'speak' && !state.listening) return state;
      return startTransmit(state);

    case 'transmitEnded':
      if (!state.transmitting) return state;
      return {
        ...state,
        transmitting: false,
        screen: state.screen === 'screeching' ? 'speak' : state.screen,
        notice: null,
      };

    case 'received': {
      const s = event.state;
      if (s.kind === 'ignore') return state;
      const base = { ...state, listening: false, notice: null };
      if (s.kind === 'reveal') return { ...base, screen: 'reveal', received: s };
      if (s.kind === 'garbled') return { ...base, screen: 'garbled', received: null };
      return { ...base, screen: 'sealed', received: null };
    }

    case 'back':
      if (event.target === 'speak') {
        return state.screen === 'landing' || state.screen === 'awaken' || state.screen === 'screeching'
          ? state
          : leaveToSpeak(state);
      }
      if (state.screen !== 'reveal' && state.screen !== 'garbled' && state.screen !== 'sealed') {
        return state;
      }
      if (!canListen(state)) return leaveToSpeak(state);
      return { ...state, screen: 'listen', listening: true, received: null, notice: null };

    case 'inputEdited':
    case 'cardSelected':
      return state.wakePending ? { ...state, wakePending: false } : state;

    case 'openHuntSetup':
      if (state.screen !== 'landing' && state.screen !== 'awaken' && state.screen !== 'speak') {
        return state;
      }
      if (state.transmitting || state.listening) return state;
      return { ...state, screen: 'hunt-setup', huntReturn: state.screen, wakePending: false, notice: null };

    case 'closeHuntSetup':
      if (state.screen !== 'hunt-setup') return state;
      return { ...state, screen: state.huntReturn, notice: null };

    case 'openSeanceHost':
      if (state.screen !== 'landing' && state.screen !== 'awaken' && state.screen !== 'speak') {
        return state;
      }
      if (state.transmitting || state.listening) return state;
      return { ...state, screen: 'seance-host', huntReturn: state.screen, wakePending: false, notice: null };

    case 'closeSeanceHost':
      if (state.screen !== 'seance-host') return state;
      return { ...state, screen: state.huntReturn, notice: null };

    case 'openPossession':
      if (state.screen !== 'landing' && state.screen !== 'awaken' && state.screen !== 'speak') {
        return state;
      }
      if (state.transmitting || state.listening) return state;
      return { ...state, screen: 'possession', huntReturn: state.screen, wakePending: false, notice: null };

    case 'closePossession':
      if (state.screen !== 'possession') return state;
      return { ...state, screen: state.huntReturn, notice: null };

    case 'openPossessionPlayer':
      if (state.screen !== 'landing') return state;
      return { ...state, screen: 'possession-player', huntReturn: 'landing', wakePending: false, notice: null };
    case 'closePossessionPlayer':
      if (state.screen !== 'possession-player') return state;
      return { ...state, screen: 'landing', notice: null };
    case 'replyFromReveal':
      if (state.screen !== 'reveal') return state;
      return { ...state, screen: 'speak', listening: false, received: null, notice: null };

    case 'huntReceived': {
      const base = { ...state, listening: false, received: null, hunt: event.intake, notice: null };
      return { ...base, screen: event.intake.kind === 'new' ? 'hunt-reveal' : 'hunt-complete' };
    }

    case 'huntRevealDone':
      if (state.screen !== 'hunt-reveal' || state.hunt === null) return state;
      if (state.hunt.state.completedAt === null) return state;
      return { ...state, screen: 'hunt-complete' };

    case 'huntBack':
      if (state.screen !== 'hunt-reveal' && state.screen !== 'hunt-complete') return state;
      return event.target === 'speak' ? leaveToSpeak(state) : huntToListen(state);

    case 'huntRestart':
      if (state.screen !== 'hunt-complete') return state;
      return huntToListen(state);
  }
}
