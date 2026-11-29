import { describe, it, expect } from 'vitest';
import { INITIAL_FLOW_STATE, flowReducer, type FlowState, type Screen } from '../../src/logic/flow';

const at = (screen: Screen, extra: Partial<FlowState> = {}): FlowState => ({
  ...INITIAL_FLOW_STATE,
  screen,
  mic: 'granted',
  ...extra,
});

describe('possession flow', () => {
  // Requirements 1.3, 1.4
  it.each(['awaken', 'speak'] as const)('opens from %s and remembers the origin', (origin) => {
    const s = flowReducer(at(origin, { notice: 'old', wakePending: true }), { type: 'openPossession' });
    expect(s.screen).toBe('possession');
    expect(s.huntReturn).toBe(origin);
    expect(s.notice).toBeNull();
    expect(s.wakePending).toBe(false);
  });

  // Requirement 1.6
  it.each([
    ['listening', { listening: true }],
    ['transmitting', { transmitting: true }],
  ] as const)('refuses to open while %s', (_name, extra) => {
    for (const origin of ['awaken', 'speak'] as const) {
      const state = at(origin, extra);
      expect(flowReducer(state, { type: 'openPossession' })).toBe(state);
    }
  });

  it.each(['screeching', 'listen', 'reveal', 'garbled', 'sealed', 'hunt-setup', 'seance-host', 'possession'] as const)(
    'ignores open from %s',
    (screen) => {
      const state = at(screen);
      expect(flowReducer(state, { type: 'openPossession' })).toBe(state);
    },
  );

  // Requirement 17.2
  it.each(['awaken', 'speak'] as const)('closing returns to %s', (origin) => {
    const open = flowReducer(at(origin), { type: 'openPossession' });
    const closed = flowReducer(open, { type: 'closePossession' });
    expect(closed.screen).toBe(origin);
    expect(closed.notice).toBeNull();
  });

  it('ignores close when not on possession', () => {
    const state = at('speak');
    expect(flowReducer(state, { type: 'closePossession' })).toBe(state);
  });

  // Requirement 20.3
  it.each([
    ['listening', { listening: true }],
    ['not listening', { listening: false }],
  ] as const)('replyFromReveal goes to speak when %s', (_name, extra) => {
    const state = at('reveal', { ...extra, notice: 'x' });
    const s = flowReducer(state, { type: 'replyFromReveal' });
    expect(s.screen).toBe('speak');
    expect(s.listening).toBe(false);
    expect(s.received).toBeNull();
    expect(s.notice).toBeNull();
  });

  it('replyFromReveal goes to speak even when mic is denied', () => {
    const s = flowReducer(at('reveal', { mic: 'denied' }), { type: 'replyFromReveal' });
    expect(s.screen).toBe('speak');
  });
});
