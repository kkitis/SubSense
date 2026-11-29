import { useEffect, useState } from 'react';

export default function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/health')
      .then(async (response) => {
        const body = await response.json();
        if (!cancelled) setHealth(body);
      })
      .catch(() => {
        if (!cancelled) {
          setError(
            'The API did not respond. Start the backend on port 3001 and refresh.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main>
      <p className="banner">
        Demo with synthetic data. SubSense only recommends; it never changes
        subscriptions.
      </p>
      <h1>SubSense</h1>
      <p className="lede">
        API health check. Subscription data and savings flags come in later
        phases. Any data in this project is synthetic.
      </p>
      {error && <p role="alert">{error}</p>}
      {!error && !health && <p>Checking the API…</p>}
      {health && <pre>{JSON.stringify(health, null, 2)}</pre>}
    </main>
  );
}
