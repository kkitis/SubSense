const { SEED_NOW, addDays } = require('./clock');
const { formatCents, toCents } = require('../money');

const FIRST_NAMES = [
  'Alex',
  'Blake',
  'Casey',
  'Drew',
  'Emery',
  'Finley',
  'Gray',
  'Harper',
  'Indigo',
  'Jules',
  'Kai',
  'Logan',
  'Morgan',
  'Noel',
  'Oakley',
  'Parker',
  'Quinn',
  'Riley',
  'Sawyer',
  'Taylor',
  'Uma',
  'Val',
  'Winter',
  'Xen',
  'Yael',
  'Zephyr',
  'Avery',
  'Blair',
  'Cameron',
  'Dakota',
  'Ellis',
  'Frankie',
  'Greer',
  'Hayden',
  'Ira',
  'Jordan',
  'Kendall',
  'Lane',
  'Marlow',
  'Nico',
  'Ocean',
  'Perry',
  'Reese',
  'Shiloh',
  'Tatum',
  'Uri',
  'Vesper',
  'Wren',
];

function userEmail(userNumber) {
  return `user${String(userNumber).padStart(2, '0')}@example.com`;
}

const people = FIRST_NAMES.map((first, index) => ({
  email: userEmail(index + 1),
  name: `${first} Example`,
}));

const ASSIGNED_AT = addDays(SEED_NOW, -400);

const tools = [
  { id: 'tool_figma', name: 'Figma', category: 'design', vendorKnown: true },
  {
    id: 'tool_linear',
    name: 'Linear',
    category: 'project-management',
    vendorKnown: true,
  },
  {
    id: 'tool_jira',
    name: 'Jira',
    category: 'project-management',
    vendorKnown: true,
  },
  {
    id: 'tool_slack',
    name: 'Slack',
    category: 'communication',
    vendorKnown: true,
  },
  {
    id: 'tool_notion',
    name: 'Notion',
    category: 'knowledge',
    vendorKnown: true,
  },
  {
    id: 'tool_github',
    name: 'GitHub',
    category: 'developer-tools',
    vendorKnown: true,
  },
  { id: 'tool_zoom', name: 'Zoom', category: 'meetings', vendorKnown: true },
  {
    id: 'tool_workspace',
    name: 'Google Workspace',
    category: 'productivity',
    vendorKnown: true,
  },
  {
    id: 'tool_loom',
    name: 'Loom',
    category: 'async-video',
    vendorKnown: true,
  },
  {
    id: 'tool_amplitude',
    name: 'Amplitude',
    category: 'analytics',
    vendorKnown: true,
  },
  {
    id: 'tool_1password',
    name: '1Password',
    category: 'security',
    vendorKnown: true,
  },
];

function subscription(fields) {
  return {
    billingCycle: 'monthly',
    trialEndDate: null,
    status: 'active',
    ...fields,
  };
}

const subscriptions = [
  subscription({
    id: 'sub_figma',
    toolId: 'tool_figma',
    department: 'Design',
    ownerName: 'Dana Example',
    ownerEmail: 'dana.design@example.com',
    costPerSeatMonthly: '15.00',
    seatsPaid: 10,
    renewalDate: addDays(SEED_NOW, 90),
  }),
  subscription({
    id: 'sub_linear',
    toolId: 'tool_linear',
    department: 'Engineering',
    ownerName: 'Reese Example',
    ownerEmail: 'reese.eng@example.com',
    costPerSeatMonthly: '10.00',
    seatsPaid: 8,
    renewalDate: addDays(SEED_NOW, 90),
  }),
  subscription({
    id: 'sub_jira',
    toolId: 'tool_jira',
    department: 'Marketing',
    ownerName: 'Morgan Example',
    ownerEmail: 'morgan.mkt@example.com',
    costPerSeatMonthly: '12.00',
    seatsPaid: 8,
    renewalDate: addDays(SEED_NOW, 90),
  }),
  subscription({
    id: 'sub_slack',
    toolId: 'tool_slack',
    department: 'Engineering',
    ownerName: 'Reese Example',
    ownerEmail: 'reese.eng@example.com',
    costPerSeatMonthly: '8.75',
    seatsPaid: 20,
    renewalDate: addDays(SEED_NOW, 100),
  }),
  subscription({
    id: 'sub_notion',
    toolId: 'tool_notion',
    department: 'Design',
    ownerName: 'Dana Example',
    ownerEmail: 'dana.design@example.com',
    costPerSeatMonthly: '10.00',
    seatsPaid: 10,
    renewalDate: addDays(SEED_NOW, 110),
  }),
  subscription({
    id: 'sub_github',
    toolId: 'tool_github',
    department: 'Engineering',
    ownerName: 'Reese Example',
    ownerEmail: 'reese.eng@example.com',
    costPerSeatMonthly: '4.00',
    seatsPaid: 10,
    billingCycle: 'annual',
    // Inside 30 days, with a notice period on the contract below.
    renewalDate: addDays(SEED_NOW, 20),
  }),
  subscription({
    id: 'sub_zoom',
    toolId: 'tool_zoom',
    department: 'Finance',
    ownerName: 'Quinn Example',
    ownerEmail: 'quinn.fin@example.com',
    costPerSeatMonthly: '13.00',
    seatsPaid: 6,
    renewalDate: addDays(SEED_NOW, 80),
  }),
  subscription({
    id: 'sub_workspace',
    toolId: 'tool_workspace',
    department: 'Finance',
    ownerName: 'Quinn Example',
    ownerEmail: 'quinn.fin@example.com',
    costPerSeatMonthly: '12.00',
    seatsPaid: 48,
    // 31 days out: control case, must not be treated as a soon renewal.
    renewalDate: addDays(SEED_NOW, 31),
  }),
  subscription({
    id: 'sub_loom',
    toolId: 'tool_loom',
    department: 'Design',
    ownerName: 'Dana Example',
    ownerEmail: 'dana.design@example.com',
    costPerSeatMonthly: '15.00',
    seatsPaid: 5,
    // Far enough out that only the trial date should matter later.
    renewalDate: addDays(SEED_NOW, 120),
    trialEndDate: addDays(SEED_NOW, 14),
    status: 'trial',
  }),
  subscription({
    id: 'sub_amplitude',
    toolId: 'tool_amplitude',
    department: 'Marketing',
    ownerName: 'Morgan Example',
    ownerEmail: 'morgan.mkt@example.com',
    costPerSeatMonthly: '30.00',
    seatsPaid: 5,
    renewalDate: addDays(SEED_NOW, 75),
  }),
  subscription({
    id: 'sub_1password',
    toolId: 'tool_1password',
    department: 'Engineering',
    ownerName: 'Reese Example',
    ownerEmail: 'reese.eng@example.com',
    costPerSeatMonthly: '7.99',
    seatsPaid: 48,
    renewalDate: addDays(SEED_NOW, 200),
  }),
];

function seat(id, subscriptionId, userNumber) {
  return {
    id,
    subscriptionId,
    userEmail: userEmail(userNumber),
    assignedAt: ASSIGNED_AT,
  };
}

function seatsFor(subscriptionId, prefix, userNumbers) {
  return userNumbers.map((userNumber) =>
    seat(`${prefix}_${userNumber}`, subscriptionId, userNumber),
  );
}

// Figma has usage, including five seats idle for 60 or more days and one at 59.
const figmaSeats = [
  seat('seat_figma_dead_60', 'sub_figma', 1),
  seat('seat_figma_dead_75', 'sub_figma', 2),
  seat('seat_figma_dead_90', 'sub_figma', 3),
  seat('seat_figma_dead_120', 'sub_figma', 4),
  seat('seat_figma_dead_180', 'sub_figma', 5),
  seat('seat_figma_control_59', 'sub_figma', 6),
  seat('seat_figma_recent_7', 'sub_figma', 7),
  seat('seat_figma_recent_8', 'sub_figma', 8),
];

const seats = [
  ...figmaSeats,
  ...seatsFor('sub_linear', 'seat_linear', [9, 10, 11, 12, 13, 14, 15, 16]),
  ...seatsFor('sub_jira', 'seat_jira', [17, 18, 19, 20, 21, 22]),
  ...seatsFor(
    'sub_slack',
    'seat_slack',
    [23, 24, 25, 26, 27, 28, 29, 30, 31, 32],
  ),
  ...seatsFor('sub_notion', 'seat_notion', [23, 24, 25, 26, 27, 28]),
  ...seatsFor('sub_github', 'seat_github', [9, 10, 11, 12, 13, 14, 15, 16]),
  ...seatsFor('sub_zoom', 'seat_zoom', [33, 34, 35, 36, 37, 38]),
  ...seatsFor('sub_workspace', 'seat_workspace', [39, 40, 41, 42, 43, 44]),
  ...seatsFor('sub_loom', 'seat_loom', [45, 46]),
  // Seats exist, but this tool has no usage rows at all.
  ...seatsFor('sub_amplitude', 'seat_amplitude', [47, 48, 17, 18]),
  ...seatsFor('sub_1password', 'seat_1password', [1, 2, 3, 4, 5, 6, 7, 8]),
];

const toolIdBySubscription = Object.fromEntries(
  subscriptions.map((item) => [item.id, item.toolId]),
);

const daysInactiveBySeatId = {
  seat_figma_dead_60: 60,
  seat_figma_dead_75: 75,
  seat_figma_dead_90: 90,
  seat_figma_dead_120: 120,
  seat_figma_dead_180: 180,
  seat_figma_control_59: 59,
  seat_figma_recent_7: 2,
  seat_figma_recent_8: 5,
};

const recentDaysByPrefix = {
  seat_linear: 3,
  seat_jira: 4,
  seat_slack: 1,
  seat_notion: 6,
  seat_github: 2,
  seat_zoom: 7,
  seat_workspace: 8,
  seat_loom: 9,
  seat_1password: 4,
};

function daysInactiveFor(seatId) {
  if (Object.prototype.hasOwnProperty.call(daysInactiveBySeatId, seatId)) {
    return daysInactiveBySeatId[seatId];
  }
  const prefix = Object.keys(recentDaysByPrefix).find((key) =>
    seatId.startsWith(`${key}_`),
  );
  if (!prefix) return null;
  return recentDaysByPrefix[prefix];
}

const usageEvents = seats.flatMap((item) => {
  const daysInactive = daysInactiveFor(item.id);
  // Amplitude seats return null and are omitted on purpose.
  if (daysInactive === null) return [];
  return [
    {
      id: `usage_${item.id}`,
      seatId: item.id,
      toolId: toolIdBySubscription[item.subscriptionId],
      lastActiveAt: addDays(SEED_NOW, -daysInactive),
    },
  ];
});

const contracts = [
  {
    id: 'contract_github',
    subscriptionId: 'sub_github',
    startDate: addDays(SEED_NOW, -345),
    endDate: addDays(SEED_NOW, 20),
    noticePeriodDays: 14,
    autoRenew: true,
  },
];

const toolById = Object.fromEntries(tools.map((item) => [item.id, item]));

// The six months before SEED_NOW, as UTC midnight on the 1st: 2025-12 to 2026-05.
const INVOICE_MONTHS = [6, 5, 4, 3, 2, 1].map(
  (monthsBack) =>
    new Date(
      Date.UTC(
        SEED_NOW.getUTCFullYear(),
        SEED_NOW.getUTCMonth() - monthsBack,
        1,
      ),
    ),
);

function invoiceId(subscriptionId, date) {
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `spend_${subscriptionId}_${date.getUTCFullYear()}_${month}`;
}

// Matched monthly invoices give the spend charts something to draw. The trial and the
// annual GitHub plan are left out. Figma's May invoice is spend_figma below.
const monthlyInvoices = subscriptions
  .filter((item) => item.status === 'active' && item.billingCycle === 'monthly')
  .flatMap((item) =>
    INVOICE_MONTHS.map((date) => ({
      id: invoiceId(item.id, date),
      vendorName: toolById[item.toolId].name,
      amount: formatCents(toCents(item.costPerSeatMonthly) * item.seatsPaid),
      date,
      department: item.department,
      matchedSubscriptionId: item.id,
    })),
  )
  .filter((item) => item.id !== 'spend_sub_figma_2026_05');

const spendRecords = [
  ...monthlyInvoices,
  {
    id: 'spend_northwind',
    vendorName: 'Northwind Analytics',
    amount: '2400.00',
    date: addDays(SEED_NOW, -12),
    department: 'Finance',
    matchedSubscriptionId: null,
  },
  {
    id: 'spend_figma',
    vendorName: 'Figma',
    amount: '150.00',
    date: addDays(SEED_NOW, -5),
    department: 'Design',
    matchedSubscriptionId: 'sub_figma',
  },
];

module.exports = {
  people,
  tools,
  subscriptions,
  seats,
  usageEvents,
  contracts,
  spendRecords,
};
