import FlagActions from '../components/FlagActions.jsx';
import MoneyCell from '../components/MoneyCell.jsx';
import { isOpen, savingsRows } from '../lib/dashboard.js';
import { displayMoney, sumMoney } from '../lib/money.js';

export default function SuggestedSavings({ flags, onFlagUpdated }) {
  const rows = savingsRows(flags);
  const openTotal = sumMoney(
    rows.filter((row) => isOpen(row.flag)).map((row) => row.savings),
  );

  return (
    <section aria-labelledby="savings-heading">
      <h2 id="savings-heading">Suggested savings</h2>
      <p className="savings-total">
        Potential monthly savings (demo data):{' '}
        <strong>{displayMoney(openTotal)}</strong>
        <span className="muted"> across open items</span>
      </p>
      <p className="muted">
        Each item is a recommendation for a person to review. SubSense never
        removes a seat or changes a subscription. Renewals, trials, overlaps,
        shadow IT and unknown usage also need review but carry no estimate.
      </p>
      {rows.length === 0 ? (
        <p className="empty">No savings suggestions right now.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Tool</th>
                <th scope="col">User</th>
                <th scope="col">Department</th>
                <th scope="col">Reason</th>
                <th scope="col" className="num">
                  Potential savings / month
                </th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.flag.id}
                  className={isOpen(row.flag) ? undefined : 'is-closed'}
                >
                  <td>{row.toolName ?? '—'}</td>
                  <td>{row.userEmail ?? '—'}</td>
                  <td>{row.department ?? '—'}</td>
                  <td className="reason">{row.reason}</td>
                  <MoneyCell value={row.savings} />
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
