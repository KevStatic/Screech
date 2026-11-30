import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import Landing from '../../src/ui/screens/Landing';

function setWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
}
function mount(dispatch = vi.fn()) {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  render(<Landing flow={{ dispatch }} audio={{ unlockAudio: vi.fn(), getEngine: vi.fn() } as never} address="https://screech.test/" />);
  return dispatch;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setWidth(1024);
});

describe('Landing: Possession card', () => {
  it('on a laptop opens the Possession start screen at once', () => {
    setWidth(1024);
    const dispatch = mount();
    fireEvent.click(screen.getByTestId('mode-possession'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'openPossession' });
  });
  it('on a phone asks which device this is', () => {
    setWidth(390);
    const dispatch = mount();
    fireEvent.click(screen.getByTestId('mode-possession'));
    expect(dispatch).not.toHaveBeenCalled();
    expect(screen.getByText('Which device is this?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'The possessed laptop' }));
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'openPossession' });
    fireEvent.click(screen.getByRole('button', { name: "The player's phone" }));
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'openPossessionPlayer' });
  });
});
