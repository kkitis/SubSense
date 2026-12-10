import { useState } from 'react';
import { patchFlag } from '../api.js';
import { formatDate } from '../lib/dashboard.js';

const CLOSED_LABEL = { resolved: 'Resolved', dismissed: 'Dismissed' };

export default function FlagActions({ flag, onUpdated }) {
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);

  if (flag.status !== 'open') {
    return (
      <span className="flag-closed">
        {CLOSED_LABEL[flag.status] ?? flag.status}
        {flag.resolvedAt && ` on ${formatDate(flag.resolvedAt)}`}
      </span>
    );
  }

  async function close(status) {
    setPending(status);
    setError(null);
    try {
      onUpdated(await patchFlag(flag.id, status));
    } catch (err) {
      setError(
        err.status === 404
          ? 'This flag no longer exists. Reload the data.'
          : err.message,
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flag-actions">
      <button
        type="button"
        onClick={() => close('resolved')}
        disabled={pending !== null}
      >
        {pending === 'resolved' ? 'Resolving…' : 'Resolve'}
      </button>
      <button
        type="button"
        className="secondary"
        onClick={() => close('dismissed')}
        disabled={pending !== null}
      >
        {pending === 'dismissed' ? 'Dismissing…' : 'Dismiss'}
      </button>
      {error && (
        <p className="flag-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
