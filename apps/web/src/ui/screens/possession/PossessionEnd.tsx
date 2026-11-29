import type { ReactElement } from 'react';
import { useMotion } from '../../hooks/useMotion';
import type { PossessionEndView } from '../../hooks/usePossession';

export const LABEL_EXORCISED = 'EXORCISED';
export const LABEL_POSSESSED = 'POSSESSED';
export const LABEL_NEW_BEST = 'New best';
export const LABEL_PLAY_AGAIN = 'Play again';
export const LABEL_LEAVE = 'Leave';
/** Total number of demons in the Ars Goetia. */
export const GOETIA_TOTAL = 72;

/** 'm:ss', minutes uncapped. Rounds down to whole seconds. */
export function formatGameTime(ms: number): string {
  const whole = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

/** Plain-words penalty total, or null when there is none. */
export function penaltyText(penaltiesMs: number): string | null {
  if (!(penaltiesMs > 0)) return null;
  return `Includes ${formatGameTime(penaltiesMs)} of penalty time for lost rounds.`;
}

export interface PossessionEndProps {
  readonly end: PossessionEndView;
}

/**
 * End screen of a Possession game. Won: EXORCISED in phosphor green, the screen calms to steady green.
 * Lost: POSSESSED in blood red with a glitch. Both animations are off under Reduced_Motion.
 */
export default function PossessionEnd({ end }: PossessionEndProps): ReactElement {
  const { reduced } = useMotion();
  const won = end.outcome === 'won';
  const lost = end.outcome === 'lost';
  const result = won ? LABEL_EXORCISED : LABEL_POSSESSED;
  const penalty = won ? penaltyText(end.penaltiesMs) : null;
  const animation = reduced ? 'still' : won ? 'calming' : lost ? 'glitch' : 'still';
  const outcomeClass = won ? 'is-won' : 'is-lost';

  return (
    <main
      className={`screen possession-end ${outcomeClass}`}
      data-testid="possession-end"
      data-outcome={end.outcome ?? 'none'}
      data-animation={animation}
      aria-labelledby="possession-end-title"
    >
      <div className="col possession-end-hero">
        <h1
          id="possession-end-title"
          className={`title possession-end-result ${outcomeClass}${
            animation === 'still' ? '' : ` possession-end-${animation}`
          }`}
          data-testid="possession-end-result"
          role="status"
        >
          {result}
        </h1>
        {won ? (
          <div className="possession-end-clock">
            <p className="possession-end-time" data-testid="possession-end-time" aria-label={`Game time ${formatGameTime(end.gameTimeMs)}`}>
              {formatGameTime(end.gameTimeMs)}
            </p>
            <p className="possession-end-time-label">Game time</p>
          </div>
        ) : null}
        <p className="possession-end-line">
          <span className="possession-end-demon" data-testid="possession-end-demon">
            {end.demonName.toUpperCase()}
          </span>
          {end.goetiaNumber !== null ? (
            <>
              <span aria-hidden="true"> · </span>
              <span className="possession-end-number" data-testid="possession-end-number">
                demon {end.goetiaNumber} of {GOETIA_TOTAL}
              </span>
            </>
          ) : null}
        </p>
      </div>
      <div className="col possession-end-times">
        {penalty !== null ? (
          <p className="possession-end-penalty" data-testid="possession-end-penalty">
            {penalty}
          </p>
        ) : null}
        {end.bestTimeMs !== null ? (
          <p className="possession-end-best" data-testid="possession-end-best">
            Best time {formatGameTime(end.bestTimeMs)}
          </p>
        ) : null}
        {won && end.newBest ? (
          <p className="possession-end-new-best" data-testid="possession-end-new-best">
            {LABEL_NEW_BEST}
          </p>
        ) : null}
      </div>
      <div className="col possession-end-controls" style={{ marginTop: 'auto' }}>
        <button
          type="button"
          className="btn hit"
          data-testid="possession-end-play-again"
          onClick={end.playAgain}
        >
          {LABEL_PLAY_AGAIN}
        </button>
        <button
          type="button"
          className="btn secondary hit"
          data-testid="possession-end-leave"
          onClick={end.leave}
        >
          {LABEL_LEAVE}
        </button>
      </div>
    </main>
  );
}
