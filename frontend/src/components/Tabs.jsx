import { useEffect, useState } from 'react';

export const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'seats', label: 'Inactive seats' },
  { id: 'renewals', label: 'Renewals and trials' },
  { id: 'overlaps', label: 'Overlaps and shadow IT' },
  { id: 'savings', label: 'Suggested savings' },
];

function tabFromHash() {
  const id = window.location.hash.replace(/^#/, '');
  return TABS.some((tab) => tab.id === id) ? id : TABS[0].id;
}

// The URL hash holds the active view, so links and the back button work without a router.
export function useHashTab() {
  const [tab, setTab] = useState(tabFromHash);

  useEffect(() => {
    const onChange = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return tab;
}

export default function Tabs({ active, counts }) {
  return (
    <nav className="tabs" aria-label="Dashboard views">
      {TABS.map((tab) => (
        <a
          key={tab.id}
          href={`#${tab.id}`}
          className="tab"
          aria-current={tab.id === active ? 'page' : undefined}
        >
          {tab.label}
          {counts && counts[tab.id] > 0 && (
            <span className="tab-count" aria-label={`${counts[tab.id]} open`}>
              {counts[tab.id]}
            </span>
          )}
        </a>
      ))}
    </nav>
  );
}
