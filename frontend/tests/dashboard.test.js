import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chartPoints,
  inactiveSeatRows,
  openCountsByTab,
  overlapRows,
  overviewStats,
  renewalTrialRows,
  replaceFlag,
  savingsRows,
  shadowItRows,
  unknownUsageRows,
  visibleFlags,
} from '../src/lib/dashboard.js';

// Shaped like GET /api/subscriptions, /api/seats, /api/flags and /api/spend/summary.
const subscriptions = [
  {
    id: 'sub_figma',
    toolName: 'Figma',
    category: 'design',
    department: 'Design',
    ownerName: 'Dana Example',
    monthlyCost: '150.00',
    seatsAssigned: 10,
    status: 'active',
    renewalDate: '2026-09-01T00:00:00.000Z',
    trialEndDate: null,
  },
  {
    id: 'sub_github',
    toolName: 'GitHub',
    category: 'engineering',
    department: 'Engineering',
    ownerName: 'Gus Example',
    monthlyCost: '8.75',
    seatsAssigned: 1,
    status: 'active',
    renewalDate: '2026-06-21T00:00:00.000Z',
    trialEndDate: null,
  },
  {
    id: 'sub_loom',
    toolName: 'Loom',
    category: 'communication',
    department: 'Marketing',
    ownerName: 'Lou Example',
    monthlyCost: '60.00',
    seatsAssigned: 4,
    status: 'trial',
    renewalDate: '2026-09-29T00:00:00.000Z',
    trialEndDate: '2026-06-15T00:00:00.000Z',
  },
  {
    id: 'sub_old',
    toolName: 'Oldtool',
    category: 'project-management',
    department: 'Finance',
    ownerName: 'Ola Example',
    monthlyCost: '99.00',
    seatsAssigned: 2,
    status: 'cancelled',
    renewalDate: '2026-06-05T00:00:00.000Z',
    trialEndDate: null,
  },
  {
    id: 'sub_linear',
    toolName: 'Linear',
    category: 'project-management',
    department: 'Engineering',
    ownerName: 'Lin Example',
    monthlyCost: '40.00',
    seatsAssigned: 5,
    status: 'active',
    renewalDate: '2026-10-01T00:00:00.000Z',
    trialEndDate: null,
  },
  {
    id: 'sub_jira',
    toolName: 'Jira',
    category: 'project-management',
    department: 'Marketing',
    ownerName: 'Jo Example',
    monthlyCost: '35.50',
    seatsAssigned: 4,
    status: 'active',
    renewalDate: '2026-11-01T00:00:00.000Z',
    trialEndDate: null,
  },
  {
    id: 'sub_amplitude',
    toolName: 'Amplitude',
    category: 'analytics',
    department: 'Marketing',
    ownerName: 'Amy Example',
    monthlyCost: '0.00',
    seatsAssigned: 3,
    status: 'active',
    renewalDate: '2026-12-01T00:00:00.000Z',
    trialEndDate: null,
  },
];

const seats = [
  {
    seatId: 'seat_figma_dead_60',
    subscriptionId: 'sub_figma',
    status: 'inactive',
    daysInactive: 60,
    lastActiveAt: '2026-04-02T00:00:00.000Z',
    monthlyCost: '15',
  },
  {
    seatId: 'seat_figma_dead_180',
    subscriptionId: 'sub_figma',
    status: 'inactive',
    daysInactive: 180,
    lastActiveAt: '2025-12-03T00:00:00.000Z',
    monthlyCost: '15',
  },
  {
    seatId: 'seat_amp_1',
    subscriptionId: 'sub_amplitude',
    status: 'unknown',
    daysInactive: null,
    lastActiveAt: null,
    monthlyCost: '0',
  },
  {
    seatId: 'seat_amp_2',
    subscriptionId: 'sub_amplitude',
    status: 'unknown',
    daysInactive: null,
    lastActiveAt: null,
    monthlyCost: '0',
  },
  {
    seatId: 'seat_figma_nousage',
    subscriptionId: 'sub_figma',
    status: 'unknown',
    daysInactive: null,
    lastActiveAt: null,
    monthlyCost: '15',
  },
];

function flag(overrides) {
  return {
    status: 'open',
    reason: 'reason',
    estimatedMonthlySavings: null,
    ownerName: 'Owner Example',
    dueDate: null,
    resolvedAt: null,
    subscriptionId: null,
    seatId: null,
    toolName: null,
    department: null,
    userEmail: null,
    ...overrides,
  };
}

const flags = [
  flag({
    id: 'f1',
    type: 'INACTIVE_SEAT',
    dedupeKey: 'INACTIVE_SEAT:seat_figma_dead_60',
    subscriptionId: 'sub_figma',
    seatId: 'seat_figma_dead_60',
    toolName: 'Figma',
    department: 'Design',
    userEmail: 'a@example.com',
    reason: 'Inactive for 60 days.',
    estimatedMonthlySavings: '15.00',
  }),
  flag({
    id: 'f2',
    type: 'INACTIVE_SEAT',
    dedupeKey: 'INACTIVE_SEAT:seat_figma_dead_180',
    subscriptionId: 'sub_figma',
    seatId: 'seat_figma_dead_180',
    toolName: 'Figma',
    department: 'Design',
    userEmail: 'b@example.com',
    reason: 'Inactive for 180 days.',
    estimatedMonthlySavings: '15.00',
    status: 'dismissed',
    resolvedAt: '2026-12-10T10:00:00.000Z',
  }),
  flag({
    id: 'f3',
    type: 'UNKNOWN_USAGE',
    dedupeKey: 'UNKNOWN_USAGE:sub_amplitude',
    subscriptionId: 'sub_amplitude',
    toolName: 'Amplitude',
    department: 'Marketing',
    reason: 'No usage data available.',
  }),
  flag({
    id: 'f4',
    type: 'RENEWAL_SOON',
    dedupeKey: 'RENEWAL_SOON:sub_github',
    subscriptionId: 'sub_github',
    toolName: 'GitHub',
    dueDate: '2026-06-07T00:00:00.000Z',
  }),
  flag({
    id: 'f5',
    type: 'TRIAL_ENDING',
    dedupeKey: 'TRIAL_ENDING:sub_loom',
    subscriptionId: 'sub_loom',
    toolName: 'Loom',
  }),
  flag({
    id: 'f6',
    type: 'REDUNDANT_TOOLS',
    dedupeKey: 'REDUNDANT_TOOLS:project-management',
    ownerName: 'Multiple',
    reason: 'possible overlap, review. project-management: ...',
  }),
  flag({
    id: 'f7',
    type: 'SHADOW_IT',
    dedupeKey: 'SHADOW_IT:spend_northwind',
    ownerName: 'Unknown',
    reason: 'Possible shadow IT. Northwind Analytics, Marketing.',
  }),
];

const monthSummary = {
  groupBy: 'month',
  totals: [
    { key: '2025-12', total: '1788.52' },
    { key: '2026-05', total: '4188.52' },
  ],
  grandTotal: '5977.04',
};

test('overviewStats: run rate counts active subscriptions only', () => {
  const stats = overviewStats(subscriptions, monthSummary, flags);
  // 150.00 + 8.75 + 40.00 + 35.50 + 0.00; trial Loom and cancelled Oldtool are left out.
  assert.equal(stats.runRate, '234.25');
  assert.equal(stats.activeSubscriptionCount, 5);
});

test('overviewStats: latest month is the last month entry', () => {
  const stats = overviewStats(subscriptions, monthSummary, flags);
  assert.deepEqual(stats.latestMonth, { month: '2026-05', total: '4188.52' });
  assert.equal(stats.firstMonth, '2025-12');
  const empty = overviewStats([], { totals: [] }, []);
  assert.equal(empty.latestMonth, null);
  assert.equal(empty.firstMonth, null);
  assert.equal(empty.runRate, '0.00');
});

test('overviewStats: counts and sums open flags only', () => {
  const stats = overviewStats(subscriptions, monthSummary, flags);
  assert.equal(stats.openFlagCount, 6);
  // f2 also has 15.00 savings but is dismissed.
  assert.equal(stats.potentialSavings, '15.00');
});

test('chartPoints converts string totals to numbers for plotting', () => {
  assert.deepEqual(chartPoints(monthSummary), [
    { key: '2025-12', total: 1788.52 },
    { key: '2026-05', total: 4188.52 },
  ]);
});

test('inactiveSeatRows joins seats on seatId, longest idle first', () => {
  const rows = inactiveSeatRows(flags, seats);
  assert.deepEqual(
    rows.map((row) => [row.flag.id, row.daysInactive, row.monthlyCost]),
    [
      ['f2', 180, '15.00'],
      ['f1', 60, '15.00'],
    ],
  );
  assert.equal(rows[1].lastActiveAt, '2026-04-02');
  assert.equal(rows[1].userEmail, 'a@example.com');
});

test('inactiveSeatRows falls back to the flag when the seat is missing', () => {
  const [row] = inactiveSeatRows([flags[0]], []);
  assert.equal(row.daysInactive, null);
  assert.equal(row.monthlyCost, '15.00');
});

test('unknownUsageRows lists only unknown-usage flags with their unknown seats', () => {
  const rows = unknownUsageRows(flags, subscriptions, seats);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].flag.type, 'UNKNOWN_USAGE');
  assert.equal(rows[0].unknownSeatCount, 2);
  assert.equal(rows[0].seatsAssigned, 3);
  assert.ok(rows.every((row) => row.flag.type !== 'INACTIVE_SEAT'));
});

test('renewalTrialRows dates trials by trialEndDate and sorts by date', () => {
  const rows = renewalTrialRows(flags, subscriptions);
  assert.deepEqual(
    rows.map((row) => [row.kind, row.date, row.dueDate]),
    [
      ['Trial ending', '2026-06-15', null],
      ['Renewal', '2026-06-21', '2026-06-07'],
    ],
  );
});

test('renewalTrialRows puts rows without a subscription last', () => {
  const orphan = flag({
    id: 'f9',
    type: 'RENEWAL_SOON',
    dedupeKey: 'RENEWAL_SOON:gone',
    subscriptionId: 'gone',
  });
  const rows = renewalTrialRows([orphan, ...flags], subscriptions);
  assert.equal(rows[rows.length - 1].flag.id, 'f9');
  assert.equal(rows[rows.length - 1].date, null);
});

test('overlapRows lists active subscriptions in the flagged category', () => {
  const [row] = overlapRows(flags, subscriptions);
  assert.equal(row.category, 'project-management');
  assert.deepEqual(
    row.subscriptions.map((sub) => `${sub.toolName} (${sub.department})`),
    ['Jira (Marketing)', 'Linear (Engineering)'],
  );
});

test('shadowItRows keeps the reason and owner', () => {
  const rows = shadowItRows(flags);
  assert.deepEqual(
    rows.map((row) => [row.flag.id, row.ownerName]),
    [['f7', 'Unknown']],
  );
  assert.match(rows[0].reason, /Northwind Analytics/);
});

test('savingsRows excludes flags with no estimate and sorts highest first', () => {
  const big = flag({
    id: 'f8',
    type: 'INACTIVE_SEAT',
    dedupeKey: 'INACTIVE_SEAT:seat_big',
    estimatedMonthlySavings: '45.00',
  });
  const rows = savingsRows([...flags, big]);
  assert.deepEqual(
    rows.map((row) => row.flag.id),
    ['f8', 'f2', 'f1'],
  );
  assert.ok(rows.every((row) => row.savings != null));
});

test('openCountsByTab counts open flags per view', () => {
  // f2 is dismissed, so only one inactive seat plus Amplitude count for seats.
  assert.deepEqual(openCountsByTab(flags), {
    seats: 2,
    renewals: 2,
    overlaps: 2,
    savings: 1,
  });
});

test('visibleFlags hides closed flags unless asked', () => {
  assert.equal(visibleFlags(flags, false).length, 6);
  assert.ok(visibleFlags(flags, false).every((f) => f.status === 'open'));
  assert.equal(visibleFlags(flags, true).length, flags.length);
});

test('replaceFlag swaps in the PATCH result by id', () => {
  const updated = {
    ...flags[0],
    status: 'resolved',
    resolvedAt: '2026-12-10T12:00:00.000Z',
  };
  const next = replaceFlag(flags, updated);
  assert.equal(next.length, flags.length);
  assert.equal(next[0].status, 'resolved');
  assert.equal(next[1], flags[1]);
  assert.equal(flags[0].status, 'open');
});
