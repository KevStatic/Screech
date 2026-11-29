// Property: once the circle is closed, no event sequence without 'open' or 'once'
// can ever produce a screech command, and the machine stays closed.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { screechStep } from '../../src/logic/screech-machine';
import type { ScreechEvent, ScreechState } from '../../src/logic/screech-machine';
const quietEvent: fc.Arbitrary<ScreechEvent> = fc.oneof(
  fc.record({ type: fc.constant('tick' as const), now: fc.nat(1_000_000) }),
  fc.record({ type: fc.constant('visible' as const), now: fc.nat(1_000_000) }),
  fc.record({ type: fc.constant('start' as const), now: fc.nat(1_000_000) }),
  fc.record({ type: fc.constant('close' as const) }),
  fc.record({ type: fc.constant('contextFailed' as const) }),
  fc.record({ type: fc.constant('screechEnded' as const), now: fc.nat(1_000_000) }),
  fc.record({
    type: fc.constant('screechStarted' as const),
    now: fc.nat(1_000_000),
    random: fc.double({ min: 0, max: 0.999, noNaN: true }),
  }),
  fc.record({
    type: fc.constant('screechSkipped' as const),
    now: fc.nat(1_000_000),
    random: fc.double({ min: 0, max: 0.999, noNaN: true }),
  }),
);
describe('screech machine: closed circle', () => {
  it('never asks for a screech until opened or asked for once', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.array(quietEvent, { maxLength: 60 }), (playing, events) => {
        let state: ScreechState = { kind: 'closed', playing };
        for (const event of events) {
          const step = screechStep(state, event);
          expect(step.command).toBeNull();
          expect(step.state.kind).toBe('closed');
          state = step.state;
        }
      }),
    );
  });
  it('one "once" gives exactly one screech however many extra taps follow', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 20 }), (extraTaps) => {
        let state: ScreechState = { kind: 'closed', playing: false };
        let screeches = 0;
        const first = screechStep(state, { type: 'once' });
        if (first.command === 'screech') screeches += 1;
        state = screechStep(first.state, { type: 'screechStarted', now: 0, random: 0 }).state;
        for (let i = 0; i < extraTaps; i += 1) {
          const step = screechStep(state, { type: 'once' });
          if (step.command === 'screech') screeches += 1;
          state = step.state;
        }
        expect(screeches).toBe(1);
      }),
    );
  });
});
