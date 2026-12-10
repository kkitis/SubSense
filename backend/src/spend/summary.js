const { formatCents, toCents } = require('../money');

const GROUP_BY = ['app', 'department', 'month'];

const KEY_FOR = {
  // A matched invoice is grouped under its tool; unmatched spend keeps the vendor name.
  app: (record) => record.toolName || record.vendorName,
  department: (record) => record.department,
  month: (record) => record.date.toISOString().slice(0, 7),
};

// records: [{ vendorName, toolName, department, amount, date }]
function summarizeSpend(records, groupBy) {
  const keyFor = KEY_FOR[groupBy];
  if (!keyFor) throw new Error(`Unknown groupBy: ${groupBy}`);

  const centsByKey = new Map();
  let grandCents = 0;
  for (const record of records) {
    const key = keyFor(record);
    const cents = toCents(record.amount);
    centsByKey.set(key, (centsByKey.get(key) || 0) + cents);
    grandCents += cents;
  }

  const groups = [...centsByKey.entries()];
  if (groupBy === 'month') {
    groups.sort(([a], [b]) => a.localeCompare(b));
  } else {
    groups.sort(([keyA, a], [keyB, b]) => b - a || keyA.localeCompare(keyB));
  }

  return {
    groupBy,
    totals: groups.map(([key, cents]) => ({ key, total: formatCents(cents) })),
    grandTotal: formatCents(grandCents),
  };
}

module.exports = { GROUP_BY, summarizeSpend };
