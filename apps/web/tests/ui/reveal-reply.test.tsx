import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Payload } from '@screech/core';
import Reveal, { LABEL_REPLY } from '../../src/ui/screens/Reveal';
import { INITIAL_FLOW_STATE, type FlowState } from '../../src/logic/flow';
import { setExorcise } from '../../src/ui/hooks/useMotion';

function revealState(payload: Payload): FlowState {
  return {
    ...INITIAL_FLOW_STATE,
    screen: 'reveal',
    received: { kind: 'reveal', packet: { multipart: false, payload } },
  } as unknown as FlowState;
}

function renderReveal(payload: Payload, onReply?: () => void) {
  const dispatch = vi.fn();
  render(<Reveal flow={{ state: revealState(payload), dispatch }} onReply={onReply} />);
  return { dispatch };
}

const TEXT = { type: 'text', text: 'HELLO WORLD' } as Payload;
const NON_TEXT: ReadonlyArray<readonly [string, Payload]> = [
  ['url', { type: 'url', url: 'https://example.com' } as Payload],
  ['wifi', { type: 'wifi', ssid: 'Haunted', password: 'boo12345', security: 'WPA' } as unknown as Payload],
  ['contact', { type: 'contact', text: 'Mara\u001f555-0100' } as Payload],
  ['checkin', { type: 'checkin', text: 'ABC123' } as Payload],
  ['hunt-clue', { type: 'hunt-clue', text: 'Look under the stairs' } as Payload],
];

beforeEach(() => {
  setExorcise(true);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  setExorcise(false);
  vi.restoreAllMocks();
});

describe('Reveal Reply control', () => {
  it('is shown for text payloads with the Reply label', () => {
    renderReveal(TEXT, vi.fn());
    expect(screen.getByTestId('reveal-reply').textContent).toBe(LABEL_REPLY);
  });

  it.each(NON_TEXT)('is hidden for %s payloads', (_name, payload) => {
    renderReveal(payload, vi.fn());
    expect(screen.queryByTestId('reveal-reply')).toBeNull();
  });

  it('calls onReply once when tapped and does not dispatch a back event', () => {
    const onReply = vi.fn();
    const { dispatch } = renderReveal(TEXT, onReply);
    fireEvent.click(screen.getByTestId('reveal-reply'));
    expect(onReply).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('keeps the back controls working beside Reply', () => {
    const { dispatch } = renderReveal(TEXT, vi.fn());
    fireEvent.click(screen.getByTestId('reveal-back-listen'));
    fireEvent.click(screen.getByTestId('reveal-back-speak'));
    expect(dispatch).toHaveBeenNthCalledWith(1, { type: 'back', target: 'listen' });
    expect(dispatch).toHaveBeenNthCalledWith(2, { type: 'back', target: 'speak' });
  });

  it('does not throw when tapped without an onReply handler', () => {
    renderReveal(TEXT);
    expect(() => fireEvent.click(screen.getByTestId('reveal-reply'))).not.toThrow();
  });
});
