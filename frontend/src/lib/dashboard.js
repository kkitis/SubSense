// Pure joins over raw API payloads. No React and no fetch, so node:test can cover them.
import { money, sumMoney, toCents } from './money.js';

const REDUNDANT_PREFIX = 'REDUNDANT_TOOLS:';

export function isOpen(flag) {
  return flag.status === 'open';
}

export function visibleFlags(flags, showClosed) {
  return showClosed ? flags : flags.filter(isOpen);
}

export function replaceFlag(flags, updated) {
  return flags.map((flag) => (flag.id === updated.id ? updated : flag));
}

export function formatDate(value) {
  if (!value) return null;
  return String(value).slice(0, 10);
}

function ofType(flags, type) {
  return flags.filter((flag) => flag.type === type);
}

function byId(rows, key) {
  return new Map(rows.map((row) => [row[key], row]));
}

function byDedupeKey(a, b) {
  return a.flag.dedupeKey.localeCompare(b.flag.dedupeKey);
}

// subscriptions: GET /api/subscriptions; monthSummary: GET /api/spend/summary?groupBy=month.
export function overviewStats(subscriptions, monthSummary, flags) {
  const active = subscriptions.filter((sub) => sub.status === 'active');
  const months = monthSummary.totals;
  const latest = months.length > 0 ? months[months.length - 1] : null;
  const open = flags.filter(isOpen);

  return {
    runRate: sumMoney(active.map((sub) => sub.monthlyCost)),
    activeSubscriptionCount: active.length,
    latestMonth: latest ? { month: latest.key, total: latest.total } : null,
    firstMonth: months.length > 0 ? months[0].key : null,
    openFlagCount: open.length,
    potentialSavings: sumMoney(
      open.map((flag) => flag.estimatedMonthlySavings),
    ),
  };
}

const TAB_TYPES = {
  seats: ['INACTIVE_SEAT', 'UNKNOWN_USAGE'],
  renewals: ['RENEWAL_SOON', 'TRIAL_ENDING'],
  overlaps: ['REDUNDANT_TOOLS', 'SHADOW_IT'],
};

export function openCountsByTab(flags) {
  const open = flags.filter(isOpen);
  const counts = {
    savings: open.filter((flag) => flag.estimatedMonthlySavings != null).length,
  };
  for (const [tab, types] of Object.entries(TAB_TYPES)) {
    counts[tab] = open.filter((flag) => types.includes(flag.type)).length;
  }
  return counts;
}

export function chartPoints(summary) {
  return summary.totals.map((entry) => ({
    key: entry.key,
    total: Number(entry.total),
  }));
}

export function inactiveSeatRows(flags, seats) {
  const seatById = byId(seats, 'seatId');
  return ofType(flags, 'INACTIVE_SEAT')
    .map((flag) => {
      const seat = seatById.get(flag.seatId);
      return {
        flag,
        toolName: flag.toolName,
        userEmail: flag.userEmail,
        department: flag.department,
        daysInactive: seat ? seat.daysInactive : null,
        lastActiveAt: seat ? formatDate(seat.lastActiveAt) : null,
        monthlyCost: seat
          ? money(seat.monthlyCost)
          : flag.estimatedMonthlySavings,
      };
    })
    .sort(
      (a, b) =>
        (b.daysInactive ?? -1) - (a.daysInactive ?? -1) || byDedupeKey(a, b),
    );
}

export function unknownUsageRows(flags, subscriptions, seats) {
  const subById = byId(subscriptions, 'id');
  return ofType(flags, 'UNKNOWN_USAGE')
    .map((flag) => {
      const sub = subById.get(flag.subscriptionId);
      return {
        flag,
        toolName: flag.toolName,
        department: flag.department,
        ownerName: flag.ownerName,
        seatsAssigned: sub ? sub.seatsAssigned : null,
        unknownSeatCount: seats.filter(
          (seat) =>
            seat.subscriptionId === flag.subscriptionId &&
            seat.status === 'unknown',
        ).length,
      };
    })
    .sort(
      (a, b) =>
        (a.toolName ?? '').localeCompare(b.toolName ?? '') || byDedupeKey(a, b),
    );
}

// Trial flags carry no dueDate, so both dates come from the subscription.
export function renewalTrialRows(flags, subscriptions) {
  const subById = byId(subscriptions, 'id');
  return flags
    .filter(
      (flag) => flag.type === 'RENEWAL_SOON' || flag.type === 'TRIAL_ENDING',
    )
    .map((flag) => {
      const sub = subById.get(flag.subscriptionId);
      const isTrial = flag.type === 'TRIAL_ENDING';
      const date = sub ? (isTrial ? sub.trialEndDate : sub.renewalDate) : null;
      return {
        flag,
        kind: isTrial ? 'Trial ending' : 'Renewal',
        toolName: flag.toolName,
        department: flag.department,
        ownerName: flag.ownerName,
        date: formatDate(date),
        dueDate: formatDate(flag.dueDate),
      };
    })
    .sort((a, b) => {
      if (a.date !== b.date) {
        if (a.date === null) return 1;
        if (b.date === null) return -1;
        return a.date.localeCompare(b.date);
      }
      return byDedupeKey(a, b);
    });
}

export function overlapRows(flags, subscriptions) {
  return ofType(flags, 'REDUNDANT_TOOLS')
    .map((flag) => {
      const category = flag.dedupeKey.startsWith(REDUNDANT_PREFIX)
        ? flag.dedupeKey.slice(REDUNDANT_PREFIX.length)
        : null;
      const members = subscriptions
        .filter((sub) => sub.status === 'active' && sub.category === category)
        .map((sub) => ({
          id: sub.id,
          toolName: sub.toolName,
          department: sub.department,
          ownerName: sub.ownerName,
          monthlyCost: sub.monthlyCost,
        }))
        .sort(
          (a, b) =>
            a.toolName.localeCompare(b.toolName) ||
            a.department.localeCompare(b.department),
        );
      return { flag, category, subscriptions: members };
    })
    .sort(byDedupeKey);
}

// A shadow IT flag has no amount, and no endpoint lists spend records, so only the reason is shown.
export function shadowItRows(flags) {
  return ofType(flags, 'SHADOW_IT')
    .map((flag) => ({ flag, reason: flag.reason, ownerName: flag.ownerName }))
    .sort(byDedupeKey);
}

export function savingsRows(flags) {
  return flags
    .filter((flag) => flag.estimatedMonthlySavings != null)
    .map((flag) => ({
      flag,
      toolName: flag.toolName,
      userEmail: flag.userEmail,
      department: flag.department,
      reason: flag.reason,
      savings: flag.estimatedMonthlySavings,
    }))
    .sort(
      (a, b) => toCents(b.savings) - toCents(a.savings) || byDedupeKey(a, b),
    );
}
