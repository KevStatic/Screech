import type { ReactElement } from 'react';

export const POSSESSION_CONTROL_LABEL = 'Possession';

export interface PossessionControlProps {
  /** Opens the Possession game. */
  readonly onClick: () => void;
  readonly disabled?: boolean;
}

/** Control on Awaken and Speak that opens the Possession game. */
export default function PossessionControl({
  onClick,
  disabled = false,
}: PossessionControlProps): ReactElement {
  return (
    <button
      type="button"
      className="btn secondary hit possession-control"
      style={{ minHeight: 48 }}
      data-testid="possession-entry"
      onClick={onClick}
      disabled={disabled}
    >
      {POSSESSION_CONTROL_LABEL}
    </button>
  );
}
