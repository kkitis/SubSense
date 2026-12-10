const { INACTIVE_AFTER_DAYS, DUE_WITHIN_DAYS } = require('./constants');
const { addUtcDays, daysBetween, formatUtcDate } = require('./dates');

function money(value) {
  return Number(value).toFixed(2);
}

function toolById(tools) {
  return new Map(tools.map((tool) => [tool.id, tool]));
}

function subscriptionById(subscriptions) {
  return new Map(
    subscriptions.map((subscription) => [subscription.id, subscription]),
  );
}

function usageBySeatId(usageEvents) {
  return new Map(usageEvents.map((usage) => [usage.seatId, usage]));
}

function toolsWithUsage(usageEvents) {
  return new Set(usageEvents.map((usage) => usage.toolId));
}

// The one definition of seat status. GET /api/seats and the inactive-seat rule both
// read it. A seat with no usage row is unknown even when its tool has other usage.
function seatStatuses(data, now) {
  const subscriptions = subscriptionById(data.subscriptions);
  const usage = usageBySeatId(data.usageEvents);
  const toolsThatHaveUsage = toolsWithUsage(data.usageEvents);
  const statuses = [];

  for (const seat of data.seats) {
    const subscription = subscriptions.get(seat.subscriptionId);
    if (!subscription) continue;

    const seatUsage = usage.get(seat.id);
    if (!toolsThatHaveUsage.has(subscription.toolId) || !seatUsage) {
      statuses.push({
        seatId: seat.id,
        status: 'unknown',
        daysInactive: null,
        lastActiveAt: null,
      });
      continue;
    }

    const daysInactive = daysBetween(seatUsage.lastActiveAt, now);
    statuses.push({
      seatId: seat.id,
      status: daysInactive >= INACTIVE_AFTER_DAYS ? 'inactive' : 'active',
      daysInactive,
      lastActiveAt: seatUsage.lastActiveAt,
    });
  }

  return statuses;
}

function inactiveSeats(data, now) {
  const tools = toolById(data.tools);
  const subscriptions = subscriptionById(data.subscriptions);
  const seats = new Map(data.seats.map((seat) => [seat.id, seat]));
  const flags = [];

  for (const entry of seatStatuses(data, now)) {
    if (entry.status !== 'inactive') continue;
    const seat = seats.get(entry.seatId);
    const subscription = subscriptions.get(seat.subscriptionId);
    if (!tools.has(subscription.toolId)) continue;

    flags.push({
      type: 'INACTIVE_SEAT',
      subscriptionId: subscription.id,
      seatId: seat.id,
      reason: `Inactive for ${entry.daysInactive} days.`,
      estimatedMonthlySavings: money(subscription.costPerSeatMonthly),
      ownerName: subscription.ownerName,
      dueDate: null,
      dedupeKey: `INACTIVE_SEAT:${seat.id}`,
    });
  }

  return flags;
}

function unknownUsage(data) {
  const toolsThatHaveUsage = toolsWithUsage(data.usageEvents);
  const flags = [];

  for (const subscription of data.subscriptions) {
    if (toolsThatHaveUsage.has(subscription.toolId)) continue;
    flags.push({
      type: 'UNKNOWN_USAGE',
      subscriptionId: subscription.id,
      seatId: null,
      reason: 'No usage data available.',
      estimatedMonthlySavings: null,
      ownerName: subscription.ownerName,
      dueDate: null,
      dedupeKey: `UNKNOWN_USAGE:${subscription.id}`,
    });
  }

  return flags;
}

function renewalSoon(data, now) {
  const contracts = new Map(
    data.contracts.map((contract) => [contract.subscriptionId, contract]),
  );
  const flags = [];

  for (const subscription of data.subscriptions) {
    if (subscription.status !== 'active') continue;
    const daysUntil = daysBetween(now, subscription.renewalDate);
    if (daysUntil < 0 || daysUntil > DUE_WITHIN_DAYS) continue;

    const renewalDate = formatUtcDate(subscription.renewalDate);
    let reason = `Renewal on ${renewalDate}. Owner: ${subscription.ownerName}.`;
    let dueDate = null;
    const contract = contracts.get(subscription.id);

    if (contract && contract.noticePeriodDays != null) {
      const noticeDate = addUtcDays(
        subscription.renewalDate,
        -contract.noticePeriodDays,
      );
      if (daysBetween(now, noticeDate) > 0) {
        dueDate = noticeDate;
        reason += ` Notice deadline is ${formatUtcDate(noticeDate)}, ${contract.noticePeriodDays} days before renewal.`;
      }
    }

    flags.push({
      type: 'RENEWAL_SOON',
      subscriptionId: subscription.id,
      seatId: null,
      reason,
      estimatedMonthlySavings: null,
      ownerName: subscription.ownerName,
      dueDate,
      dedupeKey: `RENEWAL_SOON:${subscription.id}`,
    });
  }

  return flags;
}

function trialEnding(data, now) {
  const flags = [];

  for (const subscription of data.subscriptions) {
    if (subscription.status !== 'trial' || !subscription.trialEndDate) continue;
    const daysUntil = daysBetween(now, subscription.trialEndDate);
    if (daysUntil < 0 || daysUntil > DUE_WITHIN_DAYS) continue;

    flags.push({
      type: 'TRIAL_ENDING',
      subscriptionId: subscription.id,
      seatId: null,
      reason: `Trial ends on ${formatUtcDate(subscription.trialEndDate)}. Owner: ${subscription.ownerName}.`,
      estimatedMonthlySavings: null,
      ownerName: subscription.ownerName,
      dueDate: null,
      dedupeKey: `TRIAL_ENDING:${subscription.id}`,
    });
  }

  return flags;
}

function redundantTools(data) {
  const tools = toolById(data.tools);
  const groups = new Map();

  for (const subscription of data.subscriptions) {
    if (subscription.status !== 'active') continue;
    const tool = tools.get(subscription.toolId);
    if (!tool) continue;
    if (!groups.has(tool.category)) groups.set(tool.category, []);
    groups.get(tool.category).push({ subscription, tool });
  }

  const flags = [];
  const categories = [...groups.keys()].sort((a, b) => a.localeCompare(b));

  for (const category of categories) {
    const entries = groups.get(category);
    const departments = new Set(
      entries.map((entry) => entry.subscription.department),
    );
    const toolIds = new Set(entries.map((entry) => entry.tool.id));
    if (departments.size < 2 || toolIds.size < 2) continue;

    const seen = new Set();
    const parts = [];
    for (const entry of entries) {
      const label = `${entry.tool.name} (${entry.subscription.department})`;
      if (seen.has(label)) continue;
      seen.add(label);
      parts.push(label);
    }
    parts.sort((a, b) => a.localeCompare(b));

    flags.push({
      type: 'REDUNDANT_TOOLS',
      subscriptionId: null,
      seatId: null,
      reason: `possible overlap, review. ${category}: ${parts.join(', ')}.`,
      estimatedMonthlySavings: null,
      ownerName: 'Multiple',
      dueDate: null,
      dedupeKey: `REDUNDANT_TOOLS:${category}`,
    });
  }

  return flags;
}

function shadowIt(data) {
  const toolNames = new Set(data.tools.map((tool) => tool.name.toLowerCase()));
  const flags = [];

  for (const spend of data.spendRecords) {
    if (spend.matchedSubscriptionId) continue;
    if (toolNames.has(spend.vendorName.toLowerCase())) continue;

    flags.push({
      type: 'SHADOW_IT',
      subscriptionId: null,
      seatId: null,
      reason: `Possible shadow IT. ${spend.vendorName}, ${spend.department}.`,
      estimatedMonthlySavings: null,
      ownerName: 'Unknown',
      dueDate: null,
      dedupeKey: `SHADOW_IT:${spend.id}`,
    });
  }

  return flags;
}

function detectFlags(data, now) {
  const flags = [
    ...inactiveSeats(data, now),
    ...unknownUsage(data),
    ...renewalSoon(data, now),
    ...trialEnding(data, now),
    ...redundantTools(data),
    ...shadowIt(data),
  ];
  flags.sort((a, b) => a.dedupeKey.localeCompare(b.dedupeKey));
  return flags;
}

module.exports = { detectFlags, seatStatuses };
