import { useCallback, useEffect, useState } from 'react';
import { getJson } from './api.js';
import { replaceFlag } from './lib/dashboard.js';

const REQUESTS = [
  '/api/subscriptions',
  '/api/seats',
  // No status filter: the "show closed" toggle and the counts filter on the client.
  '/api/flags',
  '/api/spend/summary?groupBy=app',
  '/api/spend/summary?groupBy=department',
  '/api/spend/summary?groupBy=month',
];

const LOADING = { status: 'loading', data: null, error: null };

export function useDashboardData() {
  const [state, setState] = useState(LOADING);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    Promise.all(REQUESTS.map((path) => getJson(path)))
      .then(([subs, seats, flags, byApp, byDepartment, byMonth]) => {
        if (cancelled) return;
        setState({
          status: 'ready',
          error: null,
          data: {
            subscriptions: subs.subscriptions,
            seats: seats.seats,
            flags: flags.flags,
            spend: { app: byApp, department: byDepartment, month: byMonth },
          },
        });
      })
      .catch((err) => {
        if (!cancelled)
          setState({ status: 'error', data: null, error: err.message });
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setState(LOADING);
    setAttempt((n) => n + 1);
  }, []);

  const updateFlag = useCallback((flag) => {
    setState((current) =>
      current.data
        ? {
            ...current,
            data: {
              ...current.data,
              flags: replaceFlag(current.data.flags, flag),
            },
          }
        : current,
    );
  }, []);

  return { ...state, reload, updateFlag };
}
