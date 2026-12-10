const { prisma } = require('../db');
const { SEAT_STATUSES } = require('../detection/constants');
const { loadCompany } = require('../detection/run');
const { seatStatuses } = require('../detection/rules');
const { SEED_NOW } = require('../seed/clock');
const { sendDegraded } = require('./errors');

const STATUS_ORDER = Object.fromEntries(
  SEAT_STATUSES.map((status, index) => [status, index]),
);

// Status comes from the same rule function detection uses, at the same demo date.
async function getSeats(req, res) {
  const { status } = req.query;
  if (
    status !== undefined &&
    (typeof status !== 'string' || !SEAT_STATUSES.includes(status))
  ) {
    return res
      .status(400)
      .json({ error: `status must be one of: ${SEAT_STATUSES.join(', ')}.` });
  }

  try {
    const data = await loadCompany(prisma);
    const seats = new Map(data.seats.map((seat) => [seat.id, seat]));
    const subscriptions = new Map(
      data.subscriptions.map((subscription) => [subscription.id, subscription]),
    );
    const tools = new Map(data.tools.map((tool) => [tool.id, tool]));

    const rows = seatStatuses(data, SEED_NOW)
      .filter((entry) => status === undefined || entry.status === status)
      .map((entry) => {
        const seat = seats.get(entry.seatId);
        const subscription = subscriptions.get(seat.subscriptionId);
        const tool = tools.get(subscription.toolId);
        return {
          seatId: seat.id,
          userEmail: seat.userEmail,
          subscriptionId: subscription.id,
          toolName: tool ? tool.name : null,
          department: subscription.department,
          status: entry.status,
          daysInactive: entry.daysInactive,
          lastActiveAt: entry.lastActiveAt,
          monthlyCost: subscription.costPerSeatMonthly,
        };
      })
      .sort(
        (a, b) =>
          STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
          (b.daysInactive ?? 0) - (a.daysInactive ?? 0) ||
          a.seatId.localeCompare(b.seatId),
      );

    return res.json({ seats: rows });
  } catch (err) {
    return sendDegraded(res, err, 'Seats read');
  }
}

module.exports = getSeats;
