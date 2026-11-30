import { describe, expect, it } from 'vitest';
import {
  LANDING_FLOW_STATE,
  APP_FLOW_STATE,
  INITIAL_FLOW_STATE,
  flowReducer,
} from '../../src/logic/flow';
import { appAddress, hasAppFlag, isLaptopWidth, possessionPlayAddress, startFlowState } from '../../src/logic/landing';

describe('start routing', () => {
  it('opens the landing page on a plain address', () => {
    expect(startFlowState('').screen).toBe('landing');
    expect(startFlowState('?lab=1').screen).toBe('landing');
    expect(startFlowState('?application=1').screen).toBe('landing');
  });
  it('?app skips the landing page', () => {
    for (const search of ['?app', '?app=1', '?x=1&app', '?lab=1&app=']) {
      expect(hasAppFlag(search)).toBe(true);
      expect(startFlowState(search).screen).toBe('awaken');
    }
  });
  it('the app state is the old initial state', () => {
    expect(APP_FLOW_STATE).toEqual(INITIAL_FLOW_STATE);
    expect(INITIAL_FLOW_STATE.screen).toBe('awaken');
  });
});

describe('laptop width', () => {
  it('starts at 900 px', () => {
    expect(isLaptopWidth(899)).toBe(false);
    expect(isLaptopWidth(900)).toBe(true);
    expect(isLaptopWidth(1280)).toBe(true);
    expect(isLaptopWidth(390)).toBe(false);
    expect(isLaptopWidth(Number.NaN)).toBe(false);
  });
});

describe('appAddress', () => {
  it('adds ?app, drops the fragment and keeps the path', () => {
    expect(appAddress('https://screech.example/')).toBe('https://screech.example/?app');
    expect(appAddress('https://screech.example/x/#hunt=AB')).toBe('https://screech.example/x/?app');
  });
  it('keeps other query values and does not repeat app', () => {
    expect(appAddress('https://screech.example/?lab=1')).toBe('https://screech.example/?lab=1&app');
    expect(appAddress('https://screech.example/?app')).toBe('https://screech.example/?app');
  });
  it('returns the input when it is not a URL', () => {
    expect(appAddress('')).toBe('');
  });
});

describe('landing in the flow reducer', () => {
  const landing = LANDING_FLOW_STATE;
  it('enterApp moves to Awaken and does nothing elsewhere', () => {
    expect(flowReducer(landing, { type: 'enterApp' }).screen).toBe('awaken');
    expect(flowReducer(APP_FLOW_STATE, { type: 'enterApp' })).toBe(APP_FLOW_STATE);
  });
  it.each([
    ['openPossession', 'possession'],
    ['openSeanceHost', 'seance-host'],
    ['openHuntSetup', 'hunt-setup'],
  ] as const)('%s opens its screen and the matching close returns to landing', (type, screen) => {
    const open = flowReducer(landing, { type });
    expect(open.screen).toBe(screen);
    const closeType =
      type === 'openPossession'
        ? 'closePossession'
        : type === 'openSeanceHost'
          ? 'closeSeanceHost'
          : 'closeHuntSetup';
    expect(flowReducer(open, { type: closeType }).screen).toBe('landing');
  });
  it('Speak events do nothing on the landing page', () => {
    expect(flowReducer(landing, { type: 'back', target: 'speak' })).toBe(landing);
    expect(flowReducer(landing, { type: 'startTransmit' })).toBe(landing);
    expect(flowReducer(landing, { type: 'micResult', status: 'granted' })).toBe(landing);
  });
});
describe('Possession player route', () => {
  it('?play=possession opens the player screen, even with ?app', () => {
    expect(startFlowState('?play=possession').screen).toBe('possession-player');
    expect(startFlowState('?app&play=possession').screen).toBe('possession-player');
    expect(startFlowState('?play=other').screen).toBe('landing');
  });
  it('builds the QR address', () => {
    expect(possessionPlayAddress('https://screech.example', '/')).toBe('https://screech.example/?play=possession');
  });
  it('opens from the landing page only and closes back to it', () => {
    const open = flowReducer(LANDING_FLOW_STATE, { type: 'openPossessionPlayer' });
    expect(open.screen).toBe('possession-player');
    expect(flowReducer(open, { type: 'closePossessionPlayer' }).screen).toBe('landing');
    expect(flowReducer(INITIAL_FLOW_STATE, { type: 'openPossessionPlayer' })).toBe(INITIAL_FLOW_STATE);
  });
});
