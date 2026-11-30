import type { ReactElement } from 'react';
import { useMotion } from '../../hooks/useMotion';
import KIIMeter from '../../components/KIIMeter';
import Spectrogram from '../../components/Spectrogram';
import CrtFrame from '../../components/CrtFrame';
import ExorciseToggle from '../../components/ExorciseToggle';
import type { PossessionTableView } from '../../hooks/usePossession';

export const TEXT_SPEAKS = 'IT SPEAKS';
export const TEXT_LISTENS = 'IT LISTENS';
export const TEXT_LAUGHS = 'WRONG. IT LAUGHS.';
export const TEXT_SPEAK_NAME = 'SPEAK MY NAME';
export const TEXT_SEAL_BREAKS = 'A SEAL BREAKS.';
export const TEXT_PENALTY = '30 seconds added';
export const TEXT_CHOOSING = 'IT CHOOSES ANOTHER RIDDLE.';
export const LABEL_LEAVE = 'Leave';
export const LABEL_LISTEN_AGAIN = 'Tap to listen again';

/** Round line, for example "Riddle 2 of 3". */
export function roundLine(roundNumber: number, newRiddle = false): string {
  return `Riddle ${roundNumber} of 3${newRiddle ? ' \u00b7 new riddle' : ''}`;
}

/** Meter text, for example "Possession 1 of 3". */
export function meterText(strikes: number, strikeLimit: number): string {
  return `Possession ${strikes} of ${strikeLimit}`;
}

/** "IT WAS CANDLE." */
export function lostAnswerLine(answer: string): string {
  return `IT WAS ${answer}.`;
}

/** Countdown text in whole seconds. */
export function countdownText(kind: 'repeat' | 'final', seconds: number): string {
  return kind === 'repeat' ? `It screeches again in ${seconds} s` : `The round ends in ${seconds} s`;
}

export interface PossessionTableProps {
  readonly table: PossessionTableView;
}

/** The big status and the effect class that goes with it. Feedback wins during the Decode_Pause. */
export function bigStatus(table: PossessionTableView): { text: string; kind: string } {
  if (table.lostAnswer !== null) return { text: lostAnswerLine(table.lostAnswer), kind: 'is-lost' };
  if (table.choosing) return { text: TEXT_CHOOSING, kind: 'is-choosing' };
  if (table.feedbackActive && table.feedback === 'sealed') return { text: TEXT_SEAL_BREAKS, kind: 'is-seal' };
  if (table.feedbackActive && table.feedback === 'laugh') return { text: TEXT_LAUGHS, kind: 'is-laugh' };
  if (table.namePhase) return { text: TEXT_SPEAK_NAME, kind: 'is-name' };
  if (table.speaking) return { text: TEXT_SPEAKS, kind: 'is-speaking' };
  return { text: TEXT_LISTENS, kind: 'is-listening' };
}

/** A sigil ring. Sealed: solid ring. Broken: dim ring with cracks. Drawn, never a button. */
function Sigil({ broken }: { readonly broken: boolean }): ReactElement {
  return (
    <svg viewBox="0 0 80 80" width="72" height="72" aria-hidden="true" focusable="false" className="possession-sigil-art">
      <circle cx="40" cy="40" r="32" fill="none" stroke="currentColor" strokeWidth={broken ? 3 : 7} strokeDasharray={broken ? '30 6 14 9 22 7 10 12' : undefined} />
      {broken ? (
        <path d="M40 8 L35 24 L45 34 L36 48 L42 72 M35 24 L20 30 M45 34 L62 30" fill="none" stroke="currentColor" strokeWidth="2" />
      ) : (
        <circle cx="40" cy="40" r="12" fill="none" stroke="currentColor" strokeWidth="2" />
      )}
    </svg>
  );
}

/**
 * The Table_Screen of Possession: a stage. Pure view of `usePossession().table`.
 * Never receives or shows riddle text. Styles: styles/possession.css.
 */
export default function PossessionTable({ table }: PossessionTableProps): ReactElement {
  const { reduced } = useMotion();
  const sealCount = 3;
  const strikeSlots = Array.from({ length: table.strikeLimit }, (_, i) => i < table.strikes);
  const seals = Array.from({ length: sealCount }, (_, i) => i < table.seals);
  const positioned = table.fragmentDisplay === 'positioned';
  const showLost = table.lostAnswer !== null;
  const showCountdown = table.countdownSeconds !== null && table.countdownKind !== null;
  const status = bigStatus(table);
  const feedbackOn = table.feedbackActive && (table.feedback === 'sealed' || table.feedback === 'laugh');
  const showRound = !table.namePhase;
  const showSignal = table.live !== null && !table.speaking;
  const motionClass = reduced ? '' : ` ${status.kind}-fx`;
  return (
    <CrtFrame>
      <main
        className={`screen possession-table${feedbackOn && table.feedback === 'sealed' && !reduced ? ' is-shaking' : ''}`}
        aria-labelledby="possession-table-title"
        data-motion={reduced ? 'off' : 'on'}
      >
        <div className="row">
          <button type="button" className="btn secondary hit possession-leave" data-testid="possession-leave" onClick={table.leave}>
            {LABEL_LEAVE}
          </button>
          <span className="label grow">Screen: Possession</span>
          <div className="toggle-cluster">
            <ExorciseToggle />
          </div>
        </div>
        <h1 id="possession-table-title" className="sr-only">
          POSSESSION
        </h1>
        <div className="possession-stage">
          <div className="possession-status" role="status" aria-live="polite" aria-atomic="false" data-testid="possession-live">
            <p
              className={`possession-speaker ${status.kind}${motionClass}`}
              data-testid="possession-speaker"
              data-kind={status.kind}
            >
              {status.text}
            </p>
            {showRound ? (
              <p className="possession-round" data-testid="possession-round">
                {roundLine(table.roundNumber, table.newRiddle)}
              </p>
            ) : null}
            {showCountdown && table.countdownSeconds !== null && table.countdownKind !== null ? (
              <p className="possession-countdown" data-testid="possession-countdown" data-kind={table.countdownKind}>
                {countdownText(table.countdownKind, table.countdownSeconds)}
              </p>
            ) : null}
            {showLost ? (
              <p className="possession-penalty" data-testid="possession-penalty">
                {TEXT_PENALTY}
              </p>
            ) : null}
            {table.hint !== null ? (
              <p className="possession-hint" data-testid="possession-hint">
                <span className="label">Hint </span>
                <span className="possession-hint-value">{table.hint}</span>
              </p>
            ) : null}
            {table.note !== null ? (
              <p className="possession-note" data-testid="possession-note">
                {table.note}
              </p>
            ) : null}
          </div>
          <div className="possession-signal" data-testid="possession-signal">
            {showSignal && table.live !== null ? (
              <>
                <div className="possession-signal-spectrum">
                  <Spectrogram analyser={table.live.analyser} sampleRate={table.live.sampleRate} reducedMotion={reduced} />
                </div>
                <div className="possession-signal-kii">
                  <KIIMeter analyser={table.live.analyser} sampleRate={table.live.sampleRate} reducedMotion={reduced} />
                </div>
              </>
            ) : null}
          </div>
          <section className="possession-fragments" aria-label="Fragments of the name">
            <p
              className={positioned ? 'possession-fragment-row is-positioned' : 'possession-fragment-row is-reveal-order'}
              data-testid="possession-fragments"
            >
              {table.fragments.map((fragment, i) =>
                fragment === '_' ? (
                  <span key={i} className="possession-fragment is-hidden" role="img" aria-label="hidden fragment">
                    _
                  </span>
                ) : (
                  <span key={i} className="possession-fragment">
                    {fragment}
                  </span>
                ),
              )}
            </p>
          </section>
          <section className="possession-seals" aria-label={`Seals broken: ${table.seals} of ${sealCount}`}>
            <ul className="possession-seal-list">
              {seals.map((broken, i) => (
                <li
                  key={i}
                  className={broken ? 'possession-seal is-broken' : 'possession-seal'}
                  data-testid="possession-seal"
                  data-broken={broken ? 'true' : 'false'}
                >
                  <Sigil broken={broken} />
                  <span className="sr-only">{broken ? `Seal ${i + 1}: broken` : `Seal ${i + 1}: sealed`}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="possession-meter" aria-label="Possession meter">
            <p className="possession-meter-text" data-testid="possession-meter-text">
              {meterText(table.strikes, table.strikeLimit)}
            </p>
            <div className="possession-meter-steps" aria-hidden="true">
              {strikeSlots.map((filled, i) => (
                <span key={i} className={filled ? 'possession-step is-filled' : 'possession-step'} />
              ))}
            </div>
          </section>
        </div>
        {table.micLost !== null ? (
          <div className="col">
            <p className="note is-error" role="alert" data-testid="possession-mic-lost">
              {table.micLost}
            </p>
            <button type="button" className="btn hit" data-testid="possession-restart-mic" onClick={table.restartMic}>
              {LABEL_LISTEN_AGAIN}
            </button>
          </div>
        ) : null}
        {table.error !== null ? (
          <p className="note is-error" role="alert" data-testid="possession-error">
            {table.error}
          </p>
        ) : null}
      </main>
    </CrtFrame>
  );
}
