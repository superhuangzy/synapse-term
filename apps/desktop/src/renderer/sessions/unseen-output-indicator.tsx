import { MessageSquareDot } from 'lucide-react';
import type { JSX } from 'react';

export function UnseenOutputIndicator(): JSX.Element {
  return (
    <span aria-label="有新输出" className="session-unseen-output" role="img" title="有新输出">
      <MessageSquareDot aria-hidden="true" size={12} />
    </span>
  );
}
