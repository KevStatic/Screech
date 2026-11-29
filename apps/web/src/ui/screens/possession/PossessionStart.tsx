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
      <main className="screen possession-screen" aria-labelledby="possession-title">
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

        <h1 id="possession-title" className="title fx-boot-title" style={{ fontSize: 56 }}>
          POSSESSION
        </h1>

        <section className="col possession-levels" aria-label="Level">
          <div className="row" role="group" aria-label="Level">
            {levels.map((l) => (
              <button
                key={l}
                type="button"
                className="btn hit possession-level"
                aria-pressed={l === level}
                data-testid={`possession-level-${l}`}
                disabled={starting}
                onClick={() => selectLevel(l)}
              >
                {LEVEL_LABELS[l]}
              </button>
            ))}
          </div>
          <ul className="possession-level-notes">
            {levels.map((l) => (
              <li key={l} className="note">
                {LEVEL_DESCRIPTIONS[l]}
              </li>
            ))}
          </ul>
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

        <p className="note" data-testid="possession-volume">
          {MSG_VOLUME}
        </p>

        {error !== null ? (
          <p className="note is-error panel" role="alert" data-testid="possession-error">
            {error}
          </p>
        ) : null}

        <div className="col" style={{ marginTop: 'auto' }}>
          <button
            type="button"
            className="btn hit fx-pulse"
            style={{ minHeight: 64, fontSize: 32, letterSpacing: 6 }}
            data-testid="possession-start"
            disabled={starting}
            onClick={start}
          >
            {starting ? 'WAKING' : error !== null ? 'TRY AGAIN' : 'BEGIN'}
          </button>
        </div>
      </main>
    </CrtFrame>
  );
}
