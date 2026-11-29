import type { ReactElement } from 'react';
import CrtFrame from '../../components/CrtFrame';
import ExorciseToggle from '../../components/ExorciseToggle';
import type { PossessionTableView } from '../../hooks/usePossession';

export const TEXT_SPEAKS = 'IT SPEAKS';
export const TEXT_LISTENS = 'IT LISTENS';
export const TEXT_LAUGHS = 'WRONG. IT LAUGHS.';
export const TEXT_SPEAK_NAME = 'Speak my name';
export const TEXT_PENALTY = '30 seconds added';
export const LABEL_LEAVE = 'Leave';
export const LABEL_LISTEN_AGAIN = 'Tap to listen again';

/** Round line, for example "Riddle 2 of 3". */
export function roundLine(roundNumber: number): string {
  return `Riddle ${roundNumber} of 3`;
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

/**
 * The Table_Screen of Possession. Pure view of `usePossession().table`.
 * Never receives or shows riddle text. Styles: styles/possession.css.
 */
export default function PossessionTable({ table }: PossessionTableProps): ReactElement {
  const sealCount = 3;
  const strikeSlots = Array.from({ length: table.strikeLimit }, (_, i) => i < table.strikes);
  const seals = Array.from({ length: sealCount }, (_, i) => i < table.seals);
  const positioned = table.fragmentDisplay === 'positioned';
  const showLost = table.lostAnswer !== null;
  const showLaugh = table.feedback === 'laugh';
  const showCountdown = table.countdownSeconds !== null && table.countdownKind !== null;

  return (
    <CrtFrame>
      <main className="screen possession-table" aria-labelledby="possession-table-title">
        <div className="row">
          <button type="button" className="btn hit possession-leave" data-testid="possession-leave" onClick={table.leave}>
            {LABEL_LEAVE}
          </button>
          <span className="label grow">Screen: Possession</span>
          <div className="toggle-cluster">
            <ExorciseToggle />
          </div>
        </div>

        <h1 id="possession-table-title" className="possession-title">
          POSSESSION
        </h1>

        <div className="possession-status" role="status" aria-live="polite" aria-atomic="false" data-testid="possession-live">
          <p className="possession-speaker" data-testid="possession-speaker">
            {table.speaking ? TEXT_SPEAKS : TEXT_LISTENS}
          </p>
          <p className="possession-round" data-testid="possession-round">
            {roundLine(table.roundNumber)}
          </p>
          {table.namePhase ? (
            <p className="possession-name-line" data-testid="possession-name-line">
              {TEXT_SPEAK_NAME}
            </p>
          ) : null}
          {showLaugh ? (
            <p className="possession-laugh" data-testid="possession-laugh">
              {TEXT_LAUGHS}
            </p>
          ) : null}
          {showLost && table.lostAnswer !== null ? (
            <>
              <p className="possession-lost" data-testid="possession-lost">
                {lostAnswerLine(table.lostAnswer)}
              </p>
              <p className="possession-penalty" data-testid="possession-penalty">
                {TEXT_PENALTY}
              </p>
            </>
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

        {showCountdown && table.countdownSeconds !== null && table.countdownKind !== null ? (
          <p className="possession-countdown" data-testid="possession-countdown" data-kind={table.countdownKind}>
            {countdownText(table.countdownKind, table.countdownSeconds)}
          </p>
        ) : null}

        <section className="panel possession-seals" aria-label={`Seals broken: ${table.seals} of ${sealCount}`}>
          <ul className="possession-seal-list">
            {seals.map((broken, i) => (
              <li
                key={i}
                className={broken ? 'possession-seal is-broken' : 'possession-seal'}
                data-testid="possession-seal"
                data-broken={broken ? 'true' : 'false'}
              >
                {broken ? `Seal ${i + 1}: broken` : `Seal ${i + 1}: sealed`}
              </li>
            ))}
          </ul>
        </section>

        <section className="panel possession-fragments" aria-label="Fragments of the name">
          <p className="label">Fragments</p>
          <p
            className={positioned ? 'possession-fragment-row is-positioned' : 'possession-fragment-row is-reveal-order'}
            data-testid="possession-fragments"
          >
            {table.fragments.map((fragment, i) => (
              <span
                key={i}
                className={fragment === '_' ? 'possession-fragment is-hidden' : 'possession-fragment'}
              >
                {fragment}
              </span>
            ))}
          </p>
        </section>

        <section className="panel possession-meter" aria-label="Possession meter">
          <div className="possession-meter-steps" aria-hidden="true">
            {strikeSlots.map((filled, i) => (
              <span key={i} className={filled ? 'possession-step is-filled' : 'possession-step'} />
            ))}
          </div>
          <p className="possession-meter-text" data-testid="possession-meter-text">
            {meterText(table.strikes, table.strikeLimit)}
          </p>
        </section>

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
