import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { chartPoints } from '../lib/dashboard.js';
import { displayMoney } from '../lib/money.js';

const BAR_COLOR = '#b45309';
const ROW_HEIGHT = 34;

function shortMoney(value) {
  return value >= 1000 ? `$${(value / 1000).toFixed(1)}k` : `$${value}`;
}

// horizontal: one bar per row, for long category names such as app or vendor.
export default function SpendBarChart({ title, summary, horizontal = false }) {
  const points = chartPoints(summary);
  const height = horizontal
    ? Math.max(180, points.length * ROW_HEIGHT + 40)
    : 260;

  return (
    <figure className="chart">
      <figcaption>
        <h3>{title}</h3>
        <span className="muted">Total {displayMoney(summary.grandTotal)}</span>
      </figcaption>
      {points.length === 0 ? (
        <p className="muted">No spend recorded.</p>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <BarChart
            data={points}
            layout={horizontal ? 'vertical' : 'horizontal'}
            margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              horizontal={!horizontal}
              vertical={horizontal}
            />
            {horizontal ? (
              <>
                <XAxis type="number" tickFormatter={shortMoney} />
                <YAxis
                  type="category"
                  dataKey="key"
                  width={150}
                  interval={0}
                  tick={{ fontSize: 13 }}
                />
              </>
            ) : (
              <>
                <XAxis dataKey="key" tick={{ fontSize: 13 }} />
                <YAxis tickFormatter={shortMoney} width={64} />
              </>
            )}
            <Tooltip
              formatter={(value) => [displayMoney(value), 'Spend']}
              cursor={{ fill: 'rgba(180, 83, 9, 0.08)' }}
            />
            <Bar dataKey="total" fill={BAR_COLOR} radius={2} />
          </BarChart>
        </ResponsiveContainer>
      )}
      <details>
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">{summary.groupBy}</th>
              <th scope="col" className="num">
                Spend
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.totals.map((entry) => (
              <tr key={entry.key}>
                <td>{entry.key}</td>
                <td className="num">{displayMoney(entry.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
