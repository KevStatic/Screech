import type { ReactElement } from 'react';
import CrtFrame from '../../components/CrtFrame';
import { usePossession } from '../../hooks/usePossession';
import type { PossessionDeps } from '../../hooks/usePossession';
import PossessionEnd from './PossessionEnd';
import PossessionStart from './PossessionStart';
import PossessionTable from './PossessionTable';

export interface PossessionProps {
  /** Called after the hook has stopped everything, to return to the screen it came from. */
  readonly onLeave?: () => void;
  /** Test seam: replaces parts of the hook's outside world. */
  readonly deps?: Partial<PossessionDeps>;
}

/**
 * Container for the Possession solo game. Calls usePossession and shows the
 * start, table or end screen for the hook's phase. Start and table draw their
 * own CrtFrame; the end screen is wrapped here so all three share the same frame.
 */
export default function Possession({ deps, onLeave }: PossessionProps): ReactElement {
  const possession = usePossession(deps);
  const leaveThen = (leave: () => void) => (): void => {
    leave();
    onLeave?.();
  };
  switch (possession.phase) {
    case 'start':
      return (
        <PossessionStart
          view={{ ...possession.start, leave: leaveThen(possession.start.leave) }}
        />
      );
    case 'table':
      return (
        <PossessionTable
          table={{ ...possession.table, leave: leaveThen(possession.table.leave) }}
        />
      );
    case 'end':
      return (
        <CrtFrame>
          <PossessionEnd end={{ ...possession.end, leave: leaveThen(possession.end.leave) }} />
        </CrtFrame>
      );
  }
}
