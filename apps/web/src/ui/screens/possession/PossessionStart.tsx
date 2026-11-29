import { useMemo, type ReactElement } from 'react';
import QRCode from 'qrcode';
import type { Level } from '../../../logic/possession-levels';
import CrtFrame from '../../components/CrtFrame';
import ExorciseToggle from '../../components/ExorciseToggle';
import SetupQr from '../../components/SetupQr';
import type { PossessionStartView } from '../../hooks/usePossession';

export const QR_CAPTION = 'Open Screech on your phone';
export const MSG_LOOPBACK =
  'This address works only on this device. Open the page through its public address to join with a phone.';
export const MSG_QR_FAILED = 'The code could not be drawn. Type this address on your phone.';
export const MSG_VOLUME = 'Turn the volume up. The phone must hear the demon.';

const LEVEL_LABELS: Readonly<Record<Level, string>> = {
  novice: 'Novice',
  adept: 'Adept',
  nightmare: 'Nightmare',
};

/** One line per Level (Requirement 2.7). */
export const LEVEL_DESCRIPTIONS: Readonly<Record<Level, string>> = {
  novice: 'Novice: easy riddles, hints, 5 screeches each, 3 strikes.',
  adept: 'Adept: harder riddles, 1 hint, 4 screeches each, 3 strikes.',
  nightmare: 'Nightmare: hard riddles, no hints, 3 screeches each, 2 strikes.',
};

export interface PossessionStartProps {
  /** The `start` view returned by usePossession. */
  readonly view: PossessionStartView;
}

/** True when the QR code for this text can be built. */
function canDrawQr(text: string): boolean {
  try {
    QRCode.create(text, { errorCorrectionLevel: 'M' });
    return true;
  } catch {
    return false;
  }
}

/** Possession start screen: level, phone QR, volume note and the Start_Tap. */
export default function PossessionStart({ view }: PossessionStartProps): ReactElement {
  const { level, levels, selectLevel, siteAddress, loopback, starting, error, start, leave } = view;
  const qrOk = useMemo(() => canDrawQr(siteAddress), [siteAddress]);

  return (
    <CrtFrame>
      <main className="screen possession-screen possession-start-screen" aria-labelledby="possession-title">
        <div className="row">
          <button
            type="button"
            className="btn secondary hit"
            data-testid="possession-back"
            disabled={starting}
            onClick={leave}
          >
            Back
          </button>
          <span className="label grow">Screen: Possession</span>
          <div className="toggle-cluster">
            <ExorciseToggle />
          </div>
        </div>

        <h1 id="possession-title" className="title fx-boot-title possession-start-title">
          POSSESSION
        </h1>

        <div className="possession-start-body">
          <section className="possession-levels" aria-label="Level">
            <div className="possession-level-cards" role="group" aria-label="Level">
              {levels.map((l) => (
                <button
                  key={l}
                  type="button"
                  className={`possession-level${l === level ? ' is-selected' : ''}`}
                  aria-pressed={l === level}
                  data-testid={`possession-level-${l}`}
                  disabled={starting}
                  onClick={() => selectLevel(l)}
                >
                  <span className="possession-level-name">{LEVEL_LABELS[l]}</span>
                  <span className="possession-level-desc">{LEVEL_DESCRIPTIONS[l].slice(LEVEL_LABELS[l].length + 2)}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="col possession-qr" aria-label="Phone">
            {qrOk ? (
              <SetupQr link={siteAddress} alt={`QR code for ${siteAddress}`} />
            ) : (
              <div data-testid="possession-qr-fallback">
                <p className="note is-error" role="status">
                  {MSG_QR_FAILED}
                </p>
                <p className="qr-link" style={{ userSelect: 'text', overflowWrap: 'anywhere' }}>
                  {siteAddress}
                </p>
              </div>
            )}
            <p className="note" style={{ textAlign: 'center' }}>
              {QR_CAPTION}
            </p>
            {loopback ? (
              <p className="note panel" data-testid="possession-loopback">
                {MSG_LOOPBACK}
              </p>
            ) : null}
          </section>
        </div>
        <div className="possession-begin">
          <button
            type="button"
            className="btn hit fx-pulse possession-begin-btn"
            data-testid="possession-start"
            disabled={starting}
            onClick={start}
          >
            {starting ? 'WAKING' : error !== null ? 'TRY AGAIN' : 'BEGIN'}
          </button>
          <p className="note" data-testid="possession-volume">
            {MSG_VOLUME}
          </p>
        </div>
        {error !== null ? (
          <p className="note is-error panel" role="alert" data-testid="possession-error">
            {error}
          </p>
        ) : null}

      </main>
    </CrtFrame>
  );
}
