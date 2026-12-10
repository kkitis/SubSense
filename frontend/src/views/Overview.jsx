import SpendBarChart from '../components/SpendBarChart.jsx';
import { overviewStats } from '../lib/dashboard.js';
import { displayMoney } from '../lib/money.js';

export default function Overview({ data }) {
  const stats = overviewStats(data.subscriptions, data.spend.month, data.flags);
  const range =
    stats.firstMonth && stats.latestMonth
      ? `${stats.firstMonth} to ${stats.latestMonth.month}`
      : null;

  return (
    <section aria-labelledby="overview-heading">
      <h2 id="overview-heading">Overview</h2>

      <div className="cards">
        <div className="card">
          <p className="card-label">Monthly run rate (demo data)</p>
          <p className="card-value">{displayMoney(stats.runRate)}</p>
          <p className="card-note">
            {stats.activeSubscriptionCount} active subscriptions, seat price x
            seats paid. Annual plans are shown per month. Trials are excluded.
          </p>
        </div>
        <div className="card">
          <p className="card-label">
            {stats.latestMonth
              ? `Spend in ${stats.latestMonth.month} (demo data)`
              : 'Latest month of spend (demo data)'}
          </p>
          <p className="card-value">
            {displayMoney(stats.latestMonth ? stats.latestMonth.total : null)}
          </p>
          <p className="card-note">
            Recorded invoices for the latest month, including one-off and
            unmatched charges.
          </p>
        </div>
        <div className="card">
          <p className="card-label">Open flags</p>
          <p className="card-value">{stats.openFlagCount}</p>
          <p className="card-note">
            Waiting for a person to resolve or dismiss.
          </p>
        </div>
        <div className="card">
          <p className="card-label">Potential monthly savings (demo data)</p>
          <p className="card-value">{displayMoney(stats.potentialSavings)}</p>
          <p className="card-note">
            Sum of estimates on open flags. Not a claim of real savings.
          </p>
        </div>
      </div>

      <p className="muted">
        Charts show all recorded spend
        {range ? `, ${range}` : ''} (demo data).
      </p>
      <div className="charts">
        <SpendBarChart
          title="Spend by app"
          summary={data.spend.app}
          horizontal
        />
        <SpendBarChart
          title="Spend by department"
          summary={data.spend.department}
          horizontal
        />
        <SpendBarChart title="Spend by month" summary={data.spend.month} />
      </div>
    </section>
  );
}
