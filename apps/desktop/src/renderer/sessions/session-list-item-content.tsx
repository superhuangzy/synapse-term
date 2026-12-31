import type { JSX } from 'react';
import { Share2 } from 'lucide-react';

import type { SessionSummary } from '../../preload/preload-api.js';
import type { SessionAvailability } from '../session-status.js';
import { UnseenOutputIndicator } from './unseen-output-indicator.js';

export function SessionListItemContent({
  availability,
  session,
  shared,
  showShareIcon,
  suffix,
  unseen,
}: {
  availability: SessionAvailability;
  session: SessionSummary;
  shared: boolean;
  showShareIcon: boolean;
  suffix: string | undefined;
  unseen: boolean;
}): JSX.Element {
  return (
    <>
      <span className="session-all-primary">
        <span
          aria-label={availability.label}
          className={`session-status-dot is-${availability.tone}`}
          title={availability.label}
        />
        <span className="session-all-title">{session.title}</span>
        {unseen && <UnseenOutputIndicator />}
        {shared && (
          <span aria-label="已共享到 MCP" className="session-shared-pill" title="已共享到 MCP">
            {showShareIcon && <Share2 aria-hidden="true" size={11} />}
            已共享
          </span>
        )}
      </span>
      <span className="session-all-status">
        <span className="session-all-type">{session.terminalType}</span>
        {suffix && <span className="session-all-id">…{suffix}</span>}
        <span>{availability.label}</span>
      </span>
    </>
  );
}
