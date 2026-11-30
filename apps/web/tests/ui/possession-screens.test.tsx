// Feature: possession, task 12.5: PossessionStart, PossessionTable and PossessionEnd
// Validates: Requirements 2.1, 2.5, 2.6, 12.5, 12.6, 15.1, 15.2, 15.10, 18.7
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import PossessionStart, { MSG_LOOPBACK, MSG_QR_FAILED, QR_CAPTION } from '../../src/ui/screens/possession/PossessionStart';
import PossessionTable from '../../src/ui/screens/possession/PossessionTable';
import PossessionEnd from '../../src/ui/screens/possession/PossessionEnd';
import type {
  PossessionEndView,
  PossessionStartView,
  PossessionTableView,
} from '../../src/ui/hooks/usePossession';
import { setExorcise } from '../../src/ui/hooks/useMotion';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, String(v)),
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  setExorcise(false);
});

afterEach(() => {
  cleanup();
  setExorcise(false);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function startView(over: Partial<PossessionStartView> = {}): PossessionStartView {
  return {
    level: 'novice',
    levels: ['novice', 'adept', 'nightmare'],
    selectLevel: vi.fn(),
    siteAddress: 'https://screech.example/',
    loopback: false,
    starting: false,
    error: null,
    start: vi.fn(),
    leave: vi.fn(),
    ...over,
  };
}

function tableView(over: Partial<PossessionTableView> = {}): PossessionTableView {
  return {
    level: 'novice',
    speaking: false,
    roundNumber: 1,
    seals: 0,
    strikes: 0,
    strikeLimit: 3,
    fragmentDisplay: 'positioned',
    fragments: ['_', '_', '_'],
    hint: null,
    namePhase: false,
    countdownSeconds: null,
    countdownKind: null,
    feedback: 'none',
    feedbackActive: false,
    live: null,
    lostAnswer: null,
    choosing: false,
    newRiddle: false,
    note: null,
    micLost: null,
    error: null,
    restartMic: vi.fn(),
    leave: vi.fn(),
    ...over,
  };
}

function endView(over: Partial<PossessionEndView> = {}): PossessionEndView {
  return {
    outcome: 'won',
    level: 'novice',
    demonName: 'Bael',
    goetiaNumber: 1,
    gameTimeMs: 125_000,
    penaltiesMs: 0,
    bestTimeMs: null,
    newBest: false,
    playAgain: vi.fn(),
    leave: vi.fn(),
    ...over,
  };
}

describe('PossessionStart', () => {
  it('shows exactly three level options and marks the selected one', () => {
    render(createElement(PossessionStart, { view: startView({ level: 'adept' }) }));
    const options = screen.getAllByRole('button').filter((b) => b.getAttribute('data-testid')?.startsWith('possession-level-'));
    expect(options.map((b) => b.querySelector('.possession-level-name')?.textContent)).toEqual(['Novice', 'Adept', 'Nightmare']);
    expect(options.every((b) => (b.querySelector('.possession-level-desc')?.textContent ?? '').length > 10)).toBe(true);
    expect(screen.getByTestId('possession-level-adept').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('possession-level-novice').getAttribute('aria-pressed')).toBe('false');
  });

  it('calls selectLevel with the tapped level', () => {
    const view = startView();
    render(createElement(PossessionStart, { view }));
    fireEvent.click(screen.getByTestId('possession-level-nightmare'));
    expect(view.selectLevel).toHaveBeenCalledWith('nightmare');
  });

  it('calls start once per Start_Tap and leave from Back', () => {
    const view = startView();
    render(createElement(PossessionStart, { view }));
    fireEvent.click(screen.getByTestId('possession-start'));
    expect(view.start).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('possession-back'));
    expect(view.leave).toHaveBeenCalledTimes(1);
  });

  it('disables the controls while starting and offers a retry after an error', () => {
    const { rerender } = render(createElement(PossessionStart, { view: startView({ starting: true }) }));
    expect((screen.getByTestId('possession-start') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('possession-level-adept') as HTMLButtonElement).disabled).toBe(true);
    rerender(createElement(PossessionStart, { view: startView({ error: 'The microphone is blocked.' }) }));
    expect(screen.getByTestId('possession-error').textContent).toBe('The microphone is blocked.');
    expect(screen.getByTestId('possession-start').textContent).toBe('TRY AGAIN');
  });

  it('shows the caption and no loopback note for a public address', () => {
    render(createElement(PossessionStart, { view: startView() }));
    expect(screen.getByText(QR_CAPTION)).toBeTruthy();
    expect(screen.queryByTestId('possession-loopback')).toBeNull();
    expect(screen.queryByTestId('possession-qr-fallback')).toBeNull();
  });

  it('shows the localhost note when the address is loopback', () => {
    render(createElement(PossessionStart, { view: startView({ siteAddress: 'http://localhost:8888/', loopback: true }) }));
    expect(screen.getByTestId('possession-loopback').textContent).toBe(
      'This address works only on this device. Open the page through its public address to join with a phone.',
    );
    expect(MSG_LOOPBACK).toContain('works only on this device');
  });

  it('shows the address as text and the failure sentence when the QR cannot be drawn', () => {
    const address = `https://screech.example/${'a'.repeat(3000)}`;
    render(createElement(PossessionStart, { view: startView({ siteAddress: address }) }));
    const fallback = screen.getByTestId('possession-qr-fallback');
    expect(within(fallback).getByText(MSG_QR_FAILED).textContent).toBe(
      'The code could not be drawn. Type this address on your phone.',
    );
    expect(within(fallback).getByText(address)).toBeTruthy();
  });
});

describe('PossessionTable', () => {
  it('shows the speaker, round, seals, meter text and fragments in a polite live region', () => {
    render(createElement(PossessionTable, { table: tableView({ speaking: true, roundNumber: 2, seals: 1, strikes: 1 }) }));
    const live = screen.getByTestId('possession-live');
    expect(live.getAttribute('role')).toBe('status');
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(within(live).getByText('IT SPEAKS')).toBeTruthy();
    expect(within(live).getByText('Riddle 2 of 3')).toBeTruthy();
    expect(screen.getByTestId('possession-meter-text').textContent).toBe('Possession 1 of 3');
    const seals = screen.getAllByTestId('possession-seal');
    expect(seals.map((s) => s.getAttribute('data-broken'))).toEqual(['true', 'false', 'false']);
  });

  it('shows IT LISTENS when the demon is not speaking', () => {
    render(createElement(PossessionTable, { table: tableView() }));
    expect(screen.getByTestId('possession-speaker').textContent).toBe('IT LISTENS');
  });

  it('puts the laugh line and hint inside the live region', () => {
    render(
      createElement(PossessionTable, {
        table: tableView({ feedback: 'laugh', feedbackActive: true, hint: 'C _ _ _ _ _', namePhase: true }),
      }),
    );
    const live = screen.getByTestId('possession-live');
    expect(within(live).getByText('WRONG. IT LAUGHS.')).toBeTruthy();
    expect(within(live).getByTestId('possession-hint').textContent).toContain('C _ _ _ _ _');
  });
  it('after a lost round, the answer and the penalty are the big status, then the demon chooses', () => {
    const { rerender } = render(
      createElement(PossessionTable, { table: tableView({ feedback: 'lost', lostAnswer: 'CANDLE', newRiddle: true }) }),
    );
    const live = screen.getByTestId('possession-live');
    expect(screen.getByTestId('possession-speaker').textContent).toBe('IT WAS CANDLE.');
    expect(within(live).getByText('30 seconds added')).toBeTruthy();
    expect(screen.getByTestId('possession-round').textContent).toBe('Riddle 1 of 3 \u00b7 new riddle');
    rerender(createElement(PossessionTable, { table: tableView({ feedback: 'lost', choosing: true, newRiddle: true }) }));
    expect(screen.getByTestId('possession-speaker').textContent).toBe('IT CHOOSES ANOTHER RIDDLE.');
    expect(screen.queryByText('30 seconds added')).toBeNull();
  });

  it('shows SPEAK MY NAME as the big status in the name phase and hides the riddle line', () => {
    render(createElement(PossessionTable, { table: tableView({ namePhase: true }) }));
    expect(screen.getByTestId('possession-speaker').textContent).toBe('SPEAK MY NAME');
    expect(screen.queryByTestId('possession-round')).toBeNull();
  });
  it('shows A SEAL BREAKS. during the pause and never IT LISTENS', () => {
    render(createElement(PossessionTable, { table: tableView({ feedback: 'sealed', feedbackActive: true }) }));
    expect(screen.getByTestId('possession-speaker').textContent).toBe('A SEAL BREAKS.');
    expect(screen.queryByText('IT LISTENS')).toBeNull();
  });
  it('shows the meter with strikeLimit steps and the matching text', () => {
    const { container } = render(
      createElement(PossessionTable, { table: tableView({ level: 'nightmare', strikes: 2, strikeLimit: 2 }) }),
    );
    expect(container.querySelectorAll('.possession-step')).toHaveLength(2);
    expect(container.querySelectorAll('.possession-step.is-filled')).toHaveLength(2);
    expect(screen.getByTestId('possession-meter-text').textContent).toBe('Possession 2 of 2');
  });

  it('shows positioned fragments with underscores for hidden ones (Novice)', () => {
    render(createElement(PossessionTable, { table: tableView({ fragments: ['B', '_', 'L'] }) }));
    const row = screen.getByTestId('possession-fragments');
    expect(row.className).toContain('is-positioned');
    expect(row.textContent).toBe('B_L');
  });

  it('shows only revealed fragments in reveal order (Adept)', () => {
    render(
      createElement(PossessionTable, {
        table: tableView({ level: 'adept', fragmentDisplay: 'reveal-order', fragments: ['L', 'A'] }),
      }),
    );
    const row = screen.getByTestId('possession-fragments');
    expect(row.className).toContain('is-reveal-order');
    expect(row.textContent).toBe('LA');
    expect(row.textContent).not.toContain('_');
  });

  it('never shows riddle text, and shows no answer before a lost round', () => {
    const riddle = 'I have keys but open no locks. What am I?';
    const table = { ...tableView(), riddleText: riddle, riddle } as PossessionTableView;
    const { container } = render(createElement(PossessionTable, { table }));
    expect(container.textContent).not.toContain(riddle);
    expect(container.textContent).not.toContain('IT WAS');
    expect(screen.queryByTestId('possession-lost')).toBeNull();
  });

  it('shows the mic-lost message with a restart tap and wires leave', () => {
    const table = tableView({ micLost: 'The microphone stopped listening.' });
    render(createElement(PossessionTable, { table }));
    expect(screen.getByTestId('possession-mic-lost').textContent).toBe('The microphone stopped listening.');
    fireEvent.click(screen.getByTestId('possession-restart-mic'));
    fireEvent.click(screen.getByTestId('possession-leave'));
    expect(table.restartMic).toHaveBeenCalledTimes(1);
    expect(table.leave).toHaveBeenCalledTimes(1);
  });
});

describe('PossessionEnd', () => {
  it('won: shows EXORCISED, demon, number, time, penalty, best and New best', () => {
    render(
      createElement(PossessionEnd, {
        end: endView({ penaltiesMs: 30_000, bestTimeMs: 125_000, newBest: true, goetiaNumber: 9, demonName: 'Beleth' }),
      }),
    );
    expect(screen.getByTestId('possession-end-result').textContent).toBe('EXORCISED');
    expect(screen.getByTestId('possession-end-demon').textContent).toBe('BELETH');
    expect(screen.getByTestId('possession-end-number').textContent).toBe('demon 9 of 72');
    expect(screen.getByTestId('possession-end-time').textContent).toBe('2:05');
    expect(screen.getByTestId('possession-end-penalty').textContent).toBe(
      'Includes 0:30 of penalty time for lost rounds.',
    );
    expect(screen.getByTestId('possession-end-best').textContent).toBe('Best time 2:05');
    expect(screen.getByTestId('possession-end-new-best').textContent).toBe('New best');
    expect(screen.getByTestId('possession-end').getAttribute('data-animation')).toBe('calming');
  });

  it('won with no penalty shows no penalty line', () => {
    render(createElement(PossessionEnd, { end: endView() }));
    expect(screen.queryByTestId('possession-end-penalty')).toBeNull();
    expect(screen.queryByTestId('possession-end-new-best')).toBeNull();
  });

  it('lost: shows POSSESSED, demon, number and best, but no game time, penalty or New best', () => {
    render(
      createElement(PossessionEnd, {
        end: endView({ outcome: 'lost', penaltiesMs: 60_000, bestTimeMs: 99_000, newBest: true }),
      }),
    );
    expect(screen.getByTestId('possession-end-result').textContent).toBe('POSSESSED');
    expect(screen.getByTestId('possession-end-number').textContent).toBe('demon 1 of 72');
    expect(screen.getByTestId('possession-end-best').textContent).toBe('Best time 1:39');
    expect(screen.queryByTestId('possession-end-time')).toBeNull();
    expect(screen.queryByTestId('possession-end-penalty')).toBeNull();
    expect(screen.queryByTestId('possession-end-new-best')).toBeNull();
    expect(screen.getByTestId('possession-end').getAttribute('data-animation')).toBe('glitch');
  });

  it('lost without a best time omits the best line', () => {
    render(createElement(PossessionEnd, { end: endView({ outcome: 'lost' }) }));
    expect(screen.queryByTestId('possession-end-best')).toBeNull();
  });

  it('under Reduced_Motion shows static results with no glitch or calming', () => {
    setExorcise(true);
    const { unmount } = render(createElement(PossessionEnd, { end: endView({ outcome: 'lost' }) }));
    let result = screen.getByTestId('possession-end-result');
    expect(screen.getByTestId('possession-end').getAttribute('data-animation')).toBe('still');
    expect(result.textContent).toBe('POSSESSED');
    expect(result.className).not.toContain('possession-end-glitch');
    unmount();
    render(createElement(PossessionEnd, { end: endView({ outcome: 'won' }) }));
    result = screen.getByTestId('possession-end-result');
    expect(screen.getByTestId('possession-end').getAttribute('data-animation')).toBe('still');
    expect(result.textContent).toBe('EXORCISED');
    expect(result.className).not.toContain('possession-end-calming');
  });

  it('wires Play again and Leave', () => {
    const end = endView();
    render(createElement(PossessionEnd, { end }));
    fireEvent.click(screen.getByTestId('possession-end-play-again'));
    fireEvent.click(screen.getByTestId('possession-end-leave'));
    expect(end.playAgain).toHaveBeenCalledTimes(1);
    expect(end.leave).toHaveBeenCalledTimes(1);
  });
});
