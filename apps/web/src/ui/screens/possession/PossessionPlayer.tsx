import { useEffect, useRef } from 'react';
import type { ChangeEvent, KeyboardEvent, ReactElement } from 'react';
import CrtFrame from '../../components/CrtFrame';
import ExorciseToggle from '../../components/ExorciseToggle';
import KIIMeter from '../../components/KIIMeter';
import OuijaBoard from '../../components/OuijaBoard';
import ScreechKey from '../../components/ScreechKey';
import SoundHint from '../../components/SoundHint';
import { useHold } from '../../hooks/useHold';
import { useMotion } from '../../hooks/useMotion';
import { usePossessionPlayer } from '../../hooks/usePossessionPlayer';
import type { PossessionPlayerDeps } from '../../hooks/usePossessionPlayer';
import { useSpelling } from '../../hooks/useSpelling';

export const LABEL_JOIN = 'JOIN THE RITUAL';
export const LABEL_BACK = 'Back';
export const LABEL_SKIP = 'Skip the spelling';
export const LABEL_LISTEN_AGAIN = 'Tap to listen again';
export const TEXT_INTRO = 'Keep this phone near the laptop. It will hear the demon and carry your answers back.';
export const TEXT_LISTENING = 'IT LISTENS';
export const TEXT_SENDING = 'YOU SCREECH';
export const TEXT_WAKING = 'WAKING';
export const TEXT_WAITING = 'Waiting for the demon to speak.';
export const LABEL_SAID = 'The demon said';

export interface PossessionPlayerProps {
  /** Called when Back is tapped. */
  readonly onLeave?: () => void;
  /** Test seam: replaces parts of the hook's outside world. */
  readonly deps?: Partial<PossessionPlayerDeps>;
}

/**
 * Phone screen for Possession (`?play=possession`). Join with one tap, listen, read the
 * riddle on the Ouija board, type the answer and hold the key to screech it.
 * Plays no Haunting Sound. Styles: styles/possession.css.
 */
export default function PossessionPlayer({ onLeave, deps }: PossessionPlayerProps): ReactElement {
  const player = usePossessionPlayer(deps);
  const { reduced } = useMotion();
  const spelling = useSpelling(player.board ?? '');
  const hold = useHold({ disabled: !player.canSend, onFired: () => player.send() });
  const answerRef = useRef<HTMLDivElement>(null);
  const hasRiddle = player.board !== null;
  // A new riddle brings the answer field and key into view. No focus, so the keyboard stays down.
  useEffect(() => {
    if (player.board !== null) answerRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [player.board]);
  const joined = player.status === 'listening' || player.status === 'sending';
  const joining = player.status === 'joining';
  const lost = player.status === 'lost';
  const statusText = player.status === 'sending' ? TEXT_SENDING : joined ? TEXT_LISTENING : null;

  const onAnswer = (e: ChangeEvent<HTMLInputElement>): void => player.setAnswer(e.target.value);
  const onSkipKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      spelling.skip();
    }
  };

  return (
    <CrtFrame>
      <main
        className={`screen possession-player${hasRiddle ? ' has-riddle' : ''}`}
        aria-labelledby="possession-player-title"
        data-motion={reduced ? 'off' : 'on'}
      >
        <div className="row">
          <button
            type="button"
            className="btn secondary hit possession-leave"
            data-testid="player-back"
            onClick={() => onLeave?.()}
          >
            {LABEL_BACK}
          </button>
          <span className="label grow">Screen: Possession player</span>
          <div className="toggle-cluster">
            <ExorciseToggle />
          </div>
        </div>
        <SoundHint />
        <h1 id="possession-player-title" className="title possession-player-title">
          POSSESSION
        </h1>

        {!joined ? (
          <div className="col possession-player-join">
            <p className="note">{TEXT_INTRO}</p>
            {lost && player.error !== null ? (
              <p className="note is-error panel" role="alert" data-testid="player-error">
                {player.error}
              </p>
            ) : null}
            <button
              type="button"
              className="btn hit fx-pulse possession-player-join-btn"
              data-testid="player-join"
              disabled={joining}
              onClick={player.join}
            >
              {joining ? TEXT_WAKING : lost ? LABEL_LISTEN_AGAIN : LABEL_JOIN}
            </button>
            {!lost && player.error !== null ? (
              <p className="note is-error panel" role="alert" data-testid="player-error">
                {player.error}
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <p className="possession-player-status" role="status" data-testid="player-status">
              {statusText}
            </p>
            <div className="possession-player-meter" data-testid="player-meter">
              {player.live !== null ? (
                <KIIMeter
                  analyser={player.live.analyser}
                  sampleRate={player.live.sampleRate}
                  reducedMotion={reduced}
                />
              ) : null}
            </div>

            {player.board === null ? (
              <p className="note" data-testid="player-waiting">
                {TEXT_WAITING}
              </p>
            ) : (
              <section className="possession-player-board" aria-label="The riddle">
                {/* Full text for assistive technology from the first frame. */}
                <p className="sr-only" role="status" data-testid="player-full-text">
                  {player.board}
                </p>
                <OuijaBoard value={player.board} elapsedMs={spelling.elapsedMs} />
                {!spelling.finished ? (
                  <button
                    type="button"
                    className="btn secondary hit"
                    data-testid="player-skip"
                    onClick={spelling.skip}
                    onKeyDown={onSkipKey}
                  >
                    {LABEL_SKIP}
                  </button>
                ) : null}
              </section>
            )}

            {player.note !== null ? (
              <p className="possession-note" role="status" data-testid="player-note">
                {player.note}
              </p>
            ) : null}

            {player.board !== null ? (
              <div className="col possession-player-answer" ref={answerRef}>
                <label htmlFor="player-answer" className="label">
                  Your answer
                </label>
                <input
                  id="player-answer"
                  className="field"
                  type="text"
                  data-testid="player-answer"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  value={player.answer}
                  onChange={onAnswer}
                />
                {player.answerMessage !== null ? (
                  <p className="note is-error" role="alert" data-testid="player-answer-message">
                    {player.answerMessage}
                  </p>
                ) : null}
                <ScreechKey hold={hold} disabled={!player.canSend} />
              </div>
            ) : null}

            {player.said.length > 0 ? (
              <section className="possession-player-said" aria-label={LABEL_SAID}>
                <h2 className="label">{LABEL_SAID}</h2>
                <ol className="possession-player-said-list" data-testid="player-said">
                  {player.said.map((line, i) => (
                    <li key={`${i}-${line}`}>{line}</li>
                  ))}
                </ol>
              </section>
            ) : null}
            {player.error !== null ? (
              <p className="note is-error panel" role="alert" data-testid="player-error">
                {player.error}
              </p>
            ) : null}
          </>
        )}
      </main>
    </CrtFrame>
  );
}
