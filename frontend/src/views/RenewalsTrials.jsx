import FlagActions from '../components/FlagActions.jsx';
import { renewalTrialRows } from '../lib/dashboard.js';

export default function RenewalsTrials({ data, flags, onFlagUpdated }) {
  const rows = renewalTrialRows(flags, data.subscriptions);

  return (
    <section aria-labelledby="renewals-heading">
      <h2 id="renewals-heading">Renewals and trials</h2>
      <p className="muted">
        Renewals and trial end dates in the next 30 days, soonest first. The
        notice due date is the last day to give notice before an auto-renewal.
      </p>
      {rows.length === 0 ? (
        <p className="empty">No renewals or trials coming up.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Type</th>
                <th scope="col">Tool</th>
                <th scope="col">Department</th>
                <th scope="col">Owner</th>
                <th scope="col">Date</th>
                <th scope="col">Notice due</th>
                <th scope="col">Reason</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.flag.id}
                  className={
                    row.flag.status === 'open' ? undefined : 'is-closed'
                  }
                >
                  <td>{row.kind}</td>
                  <td>{row.toolName}</td>
                  <td>{row.department}</td>
                  <td>{row.ownerName}</td>
                  <td className="date">{row.date ?? '—'}</td>
                  <td className="date">{row.dueDate ?? '—'}</td>
                  <td className="reason">{row.flag.reason}</td>
                  <td>
                    <FlagActions flag={row.flag} onUpdated={onFlagUpdated} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
