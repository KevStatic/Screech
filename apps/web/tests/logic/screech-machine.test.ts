import { describe, it, expect } from 'vitest';
import {
  SCREECH_STOPPED,
  screechStep,
  type ScreechEvent,
  type ScreechState,
} from '../../src/logic/screech-machine';

function run(state: ScreechState, ...events: ScreechEvent[]) {
  let s = state;
  const commands: Array<'screech' | null> = [];
  for (const e of events) {
    const out = screechStep(s, e);
    s = out.state;
    commands.push(out.command);
  }
  return { state: s, commands };
}

describe('screech-machine', () => {
  it('asks for the first screech at once after start', () => {
    const { state, commands } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 1000 },
      { type: 'tick', now: 1000 },
    );
    expect(commands).toEqual([null, 'screech']);
    expect(state).toMatchObject({ kind: 'running', nextDueAt: 1000 });
  });

  it('delays the next screech while one is still playing past its due time', () => {
    const { commands, state } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'screechStarted', now: 0, random: 0 }, // next due at 10000
      { type: 'tick', now: 10000 },
      { type: 'tick', now: 12000 },
      { type: 'visible', now: 12500 },
    );
    expect(commands).toEqual([null, null, null, null, null]);
    expect(state).toMatchObject({ kind: 'running', playing: true, nextDueAt: 10000 });
  });

  it('starts the delayed screech within 1 s of the previous one ending', () => {
    const { commands } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'screechStarted', now: 0, random: 0 },
      { type: 'tick', now: 10500 },
      { type: 'screechEnded', now: 11000 },
      { type: 'tick', now: 11250 },
    );
    expect(commands).toEqual([null, null, null, null, 'screech']);
  });

  it('asks for the next screech as soon as it is due when nothing is playing', () => {
    const { commands } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'screechStarted', now: 0, random: 0 },
      { type: 'screechEnded', now: 2000 },
      { type: 'tick', now: 9999 },
      { type: 'tick', now: 10000 },
    );
    expect(commands.slice(3)).toEqual([null, 'screech']);
  });

  it('schedules the next screech from the start of the current one', () => {
    const { state } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'screechStarted', now: 20000, random: 0.5 },
    );
    expect(state).toMatchObject({ nextDueAt: 20000 + 12500 });
  });

  it('keeps looping after the audio context is blocked', () => {
    const { commands, state } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'tick', now: 0 },
      { type: 'contextFailed' },
      { type: 'tick', now: 500 },
    );
    expect(commands).toEqual([null, 'screech', null, 'screech']);
    expect(state.kind).toBe('running');
  });

  it('clears playing on contextFailed so a retry is not blocked', () => {
    const { state } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'screechStarted', now: 0, random: 0 },
      { type: 'contextFailed' },
    );
    expect(state).toMatchObject({ kind: 'running', playing: false });
  });

  it('reschedules after a skipped screech and keeps running', () => {
    const { state, commands } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'screechSkipped', now: 0, random: 0 },
      { type: 'tick', now: 9999 },
      { type: 'tick', now: 10000 },
    );
    expect(state).toMatchObject({ kind: 'running', playing: false, nextDueAt: 10000 });
    expect(commands).toEqual([null, null, null, 'screech']);
  });

  it('ignores events while stopped and stops on request', () => {
    expect(run(SCREECH_STOPPED, { type: 'tick', now: 5 }, { type: 'contextFailed' }).commands).toEqual([
      null,
      null,
    ]);
    const { state } = run(SCREECH_STOPPED, { type: 'start', now: 0 }, { type: 'stop' });
    expect(state).toEqual(SCREECH_STOPPED);
  });
});
describe('screech-machine: closed circle', () => {
  const running = [
    { type: 'start', now: 0 },
    { type: 'screechStarted', now: 0, random: 0 },
    { type: 'screechEnded', now: 3000 },
  ] satisfies ScreechEvent[];
  it('starts no screech while closed, however long it waits', () => {
    const { commands, state } = run(
      SCREECH_STOPPED,
      ...running,
      { type: 'close' },
      { type: 'tick', now: 10000 },
      { type: 'tick', now: 60000 },
      { type: 'visible', now: 120000 },
    );
    expect(commands.slice(3)).toEqual([null, null, null, null]);
    expect(state).toEqual({ kind: 'closed', playing: false });
  });
  it('lets a playing screech finish and does not schedule another one', () => {
    const { commands, state } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'screechStarted', now: 0, random: 0 },
      { type: 'close' },
      { type: 'tick', now: 20000 },
      { type: 'screechEnded', now: 3000 },
      { type: 'tick', now: 30000 },
    );
    expect(commands).toEqual([null, null, null, null, null, null]);
    expect(state).toEqual({ kind: 'closed', playing: false });
  });
  it('keeps playing true until the playing screech ends', () => {
    const { state } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'screechStarted', now: 0, random: 0 },
      { type: 'close' },
    );
    expect(state).toEqual({ kind: 'closed', playing: true });
  });
  it('opening makes the first screech due within 1 s (the next 250 ms tick)', () => {
    const { commands, state } = run(
      SCREECH_STOPPED,
      ...running,
      { type: 'close' },
      { type: 'open', now: 50000 },
      { type: 'tick', now: 50250 },
    );
    expect(commands[commands.length - 1]).toBe('screech');
    expect(state).toMatchObject({ kind: 'running', nextDueAt: 50000 });
  });
  it('opening while a screech is still playing waits for it, then screeches at once', () => {
    const { commands } = run(
      SCREECH_STOPPED,
      { type: 'start', now: 0 },
      { type: 'screechStarted', now: 0, random: 0 },
      { type: 'close' },
      { type: 'open', now: 1000 },
      { type: 'tick', now: 1250 },
      { type: 'screechEnded', now: 3000 },
      { type: 'tick', now: 3250 },
    );
    expect(commands).toEqual([null, null, null, null, null, null, 'screech']);
  });
  it('"once" asks for exactly one screech and stays closed', () => {
    const { commands, state } = run(
      SCREECH_STOPPED,
      ...running,
      { type: 'close' },
      { type: 'once' },
      { type: 'screechStarted', now: 9000, random: 0 },
      { type: 'tick', now: 20000 },
      { type: 'screechEnded', now: 12000 },
      { type: 'tick', now: 40000 },
    );
    expect(commands.filter((c) => c === 'screech')).toHaveLength(1);
    expect(state).toEqual({ kind: 'closed', playing: false });
  });
  it('ignores "once" while a screech is playing', () => {
    const { commands } = run(
      SCREECH_STOPPED,
      ...running,
      { type: 'close' },
      { type: 'once' },
      { type: 'screechStarted', now: 9000, random: 0 },
      { type: 'once' },
      { type: 'once' },
    );
    expect(commands.slice(5)).toEqual([null, null, null]);
  });
  it('ignores "once" while the circle is open or stopped', () => {
    expect(screechStep({ kind: 'running', nextDueAt: 5, playing: false }, { type: 'once' }).command).toBeNull();
    expect(screechStep(SCREECH_STOPPED, { type: 'once' }).command).toBeNull();
  });
  it('a failed or skipped "once" screech leaves the circle closed and idle', () => {
    for (const e of [
      { type: 'screechSkipped', now: 1, random: 0.5 },
      { type: 'contextFailed' },
    ] satisfies ScreechEvent[]) {
      expect(screechStep({ kind: 'closed', playing: false }, e).state).toEqual({ kind: 'closed', playing: false });
    }
  });
  it('stop leaves the closed state', () => {
    expect(screechStep({ kind: 'closed', playing: true }, { type: 'stop' }).state).toEqual(SCREECH_STOPPED);
  });
});
