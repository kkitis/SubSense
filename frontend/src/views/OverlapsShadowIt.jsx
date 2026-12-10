import FlagActions from '../components/FlagActions.jsx';
import MoneyCell from '../components/MoneyCell.jsx';
import { overlapRows, shadowItRows } from '../lib/dashboard.js';

function rowClass(flag) {
  return flag.status === 'open' ? undefined : 'is-closed';
}

export default function OverlapsShadowIt({ data, flags, onFlagUpdated }) {
  const overlaps = overlapRows(flags, data.subscriptions);
  const shadow = shadowItRows(flags);

  return (
    <section aria-labelledby="overlaps-heading">
      <h2 id="overlaps-heading">Possible overlaps</h2>
      <p className="muted">
        Different departments paying for different tools in the same category.
        This is a possible overlap to review, not a finding.
      </p>
      {overlaps.length === 0 ? (
        <p className="empty">No overlapping tools found.</p>
      ) : (
        overlaps.map((row) => (
          <article
            key={row.flag.id}
            className={`group ${rowClass(row.flag) ?? ''}`}
          >
            <header className="group-header">
              <h3>{row.category ?? 'Unknown category'}</h3>
              <FlagActions flag={row.flag} onUpdated={onFlagUpdated} />
            </header>
            <p>{row.flag.reason}</p>
            {row.subscriptions.length > 0 && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Tool</th>
                      <th scope="col">Department</th>
                      <th scope="col">Owner</th>
                      <th scope="col" className="num">
                        Monthly cost
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {row.subscriptions.map((sub) => (
                      <tr key={sub.id}>
                        <td>{sub.toolName}</td>
                        <td>{sub.department}</td>
                        <td>{sub.ownerName}</td>
                        <MoneyCell value={sub.monthlyCost} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        ))
      )}

      <h2 id="shadow-heading">Possible shadow IT</h2>
      <p className="muted">Spend that matches no known tool or subscription.</p>
      {shadow.length === 0 ? (
        <p className="empty">No unmatched spend.</p>
      ) : (
        <div className="table-wrap">
          <table aria-labelledby="shadow-heading">
            <thead>
              <tr>
                <th scope="col">Reason</th>
                <th scope="col">Owner</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {shadow.map((row) => (
                <tr key={row.flag.id} className={rowClass(row.flag)}>
                  <td className="reason">{row.reason}</td>
                  <td>{row.ownerName}</td>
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
