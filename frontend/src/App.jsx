import { useState } from 'react';
import Banner from './components/Banner.jsx';
import Tabs, { useHashTab } from './components/Tabs.jsx';
import { openCountsByTab, visibleFlags } from './lib/dashboard.js';
import { useDashboardData } from './useDashboardData.js';
import InactiveSeats from './views/InactiveSeats.jsx';
import Overview from './views/Overview.jsx';
import OverlapsShadowIt from './views/OverlapsShadowIt.jsx';
import RenewalsTrials from './views/RenewalsTrials.jsx';
import SuggestedSavings from './views/SuggestedSavings.jsx';

const VIEWS = {
  overview: Overview,
  seats: InactiveSeats,
  renewals: RenewalsTrials,
  overlaps: OverlapsShadowIt,
  savings: SuggestedSavings,
};

export default function App() {
  const tab = useHashTab();
  const [showClosed, setShowClosed] = useState(false);
  const { status, data, error, reload, updateFlag } = useDashboardData();
  const View = VIEWS[tab];

  return (
    <main>
      <Banner />
      <header className="page-header">
        <div>
          <h1>SubSense</h1>
          <p className="lede">
            What a fictional company pays for, who uses it, and what could be
            reviewed. All data is synthetic.
          </p>
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={showClosed}
            onChange={(event) => setShowClosed(event.target.checked)}
          />
          Show resolved and dismissed
        </label>
      </header>

      <Tabs
        active={tab}
        counts={data ? openCountsByTab(data.flags) : undefined}
      />

      {status === 'loading' && (
        <p className="status" aria-live="polite">
          Loading demo data…
        </p>
      )}

      {status === 'error' && (
        <div className="status error-box" role="alert">
          <p>{error}</p>
          <button type="button" onClick={reload}>
            Retry
          </button>
        </div>
      )}

      {status === 'ready' && (
        <>
          {data.flags.length === 0 && (
            <p className="status empty">
              No flags yet. Run detection from the backend; see README.
            </p>
          )}
          <View
            data={data}
            flags={visibleFlags(data.flags, showClosed)}
            onFlagUpdated={updateFlag}
          />
        </>
      )}
    </main>
  );
}
