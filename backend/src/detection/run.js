const { TRANSACTION_OPTIONS, withDirectClient } = require('../db-direct');
const { money } = require('../money');
const { FLAG_TYPES } = require('./constants');
const { acquireDetectionLock } = require('./lock');
const { detectFlags } = require('./rules');

function emptyCounts() {
  return Object.fromEntries(FLAG_TYPES.map((type) => [type, 0]));
}

function loadCompany(prisma) {
  return Promise.all([
    prisma.tool.findMany(),
    prisma.subscription.findMany(),
    prisma.seat.findMany(),
    prisma.usageEvent.findMany(),
    prisma.contract.findMany(),
    prisma.spendRecord.findMany(),
  ]).then(
    ([tools, subscriptions, seats, usageEvents, contracts, spendRecords]) => ({
      tools,
      subscriptions: subscriptions.map((subscription) => ({
        ...subscription,
        costPerSeatMonthly: money(subscription.costPerSeatMonthly),
      })),
      seats,
      usageEvents,
      contracts,
      spendRecords: spendRecords.map((spend) => ({
        ...spend,
        amount: money(spend.amount),
      })),
    }),
  );
}

async function runDetection(prisma, now) {
  return prisma.$transaction(async (tx) => {
    // Before any read, so two overlapping runs cannot both treat a dedupeKey as new.
    await acquireDetectionLock(tx);
    const data = await loadCompany(tx);
    const drafts = detectFlags(data, now);
    const existing = await tx.flag.findMany({ select: { dedupeKey: true } });
    const seen = new Set(existing.map((flag) => flag.dedupeKey));
    const fresh = drafts.filter((draft) => !seen.has(draft.dedupeKey));
    const created = emptyCounts();

    if (fresh.length > 0) {
      await tx.flag.createMany({
        data: fresh.map((draft) => ({
          type: draft.type,
          subscriptionId: draft.subscriptionId,
          seatId: draft.seatId,
          reason: draft.reason,
          estimatedMonthlySavings: draft.estimatedMonthlySavings,
          ownerName: draft.ownerName,
          dueDate: draft.dueDate,
          dedupeKey: draft.dedupeKey,
        })),
      });
    }

    for (const draft of fresh) {
      created[draft.type] += 1;
    }

    return { created };
  }, TRANSACTION_OPTIONS);
}

function runDetectionOnDirect(now) {
  return withDirectClient((prisma) => runDetection(prisma, now));
}

module.exports = { loadCompany, runDetection, runDetectionOnDirect };
