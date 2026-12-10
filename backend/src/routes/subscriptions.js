const { prisma } = require('../db');
const { formatCents, money, toCents } = require('../money');
const { sendDegraded } = require('./errors');

function toJson(subscription) {
  return {
    id: subscription.id,
    toolId: subscription.toolId,
    toolName: subscription.tool.name,
    category: subscription.tool.category,
    department: subscription.department,
    ownerName: subscription.ownerName,
    ownerEmail: subscription.ownerEmail,
    costPerSeatMonthly: money(subscription.costPerSeatMonthly),
    seatsPaid: subscription.seatsPaid,
    seatsAssigned: subscription._count.seats,
    monthlyCost: formatCents(
      toCents(subscription.costPerSeatMonthly) * subscription.seatsPaid,
    ),
    billingCycle: subscription.billingCycle,
    renewalDate: subscription.renewalDate,
    trialEndDate: subscription.trialEndDate,
    status: subscription.status,
    noticePeriodDays: subscription.contract
      ? subscription.contract.noticePeriodDays
      : null,
    autoRenew: subscription.contract ? subscription.contract.autoRenew : null,
  };
}

async function getSubscriptions(_req, res) {
  try {
    const subscriptions = await prisma.subscription.findMany({
      include: {
        tool: true,
        contract: true,
        _count: { select: { seats: true } },
      },
      orderBy: [{ renewalDate: 'asc' }, { id: 'asc' }],
    });
    res.json({ subscriptions: subscriptions.map(toJson) });
  } catch (err) {
    sendDegraded(res, err, 'Subscriptions read');
  }
}

module.exports = getSubscriptions;
