import FlagActions from '../components/FlagActions.jsx';
import MoneyCell from '../components/MoneyCell.jsx';
import { inactiveSeatRows, unknownUsageRows } from '../lib/dashboard.js';

function rowClass(flag) {
  return flag.status === 'open' ? undefined : 'is-closed';
}

export default function InactiveSeats({ data, flags, onFlagUpdated }) {
  const inactive = inactiveSeatRows(flags, data.seats);
  const unknown = unknownUsageRows(flags, data.subscriptions, data.seats);

  return (
    <section aria-labelledby="seats-heading">
      <h2 id="seats-heading">Inactive seats</h2>
      <p className="muted">
        Seats with no activity for 60 days or more, on tools that report usage.
        Monthly cost is potential savings (demo data).
      </p>
      {inactive.length === 0 ? (
        <p className="empty">No inactive seats to review.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Tool</th>
                <th scope="col">User</th>
                <th scope="col">Department</th>
                <th scope="col" className="num">
                  Days inactive
                </th>
                <th scope="col">Last active</th>
                <th scope="col" className="num">
                  Monthly cost
                </th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {inactive.map((row) => (
                <tr key={row.flag.id} className={rowClass(row.flag)}>
                  <td>{row.toolName}</td>
                  <td>{row.userEmail}</td>
                  <td>{row.department}</td>
                  <td className="num">{row.daysInactive ?? '—'}</td>
                  <td className="date">{row.lastActiveAt ?? '—'}</td>
                  <MoneyCell value={row.monthlyCost} />
                  <td>
                    <FlagActions flag={row.flag} onUpdated={onFlagUpdated} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 id="unknown-heading">Unknown usage</h2>
      <p className="muted">
        These tools have no usage data at all, so SubSense does not guess which
        seats are idle. Unknown is not inactive, and no savings are estimated.
      </p>
      {unknown.length === 0 ? (
        <p className="empty">No tools with missing usage data.</p>
      ) : (
        <div className="table-wrap">
          <table aria-labelledby="unknown-heading">
            <thead>
              <tr>
                <th scope="col">Tool</th>
                <th scope="col">Department</th>
                <th scope="col">Owner</th>
                <th scope="col" className="num">
                  Seats with unknown usage
                </th>
                <th scope="col">Reason</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {unknown.map((row) => (
                <tr key={row.flag.id} className={rowClass(row.flag)}>
                  <td>{row.toolName}</td>
                  <td>{row.department}</td>
                  <td>{row.ownerName}</td>
                  <td className="num">
                    {row.unknownSeatCount}
                    {row.seatsAssigned != null && ` of ${row.seatsAssigned}`}
                  </td>
                  <td>{row.flag.reason}</td>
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
