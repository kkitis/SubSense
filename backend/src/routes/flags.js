const { prisma } = require('../db');
const { FLAG_STATUSES, FLAG_TYPES } = require('../detection/constants');
const { money } = require('../money');
const { sendDegraded } = require('./errors');

// A human may close a flag. Nothing in the API sets a flag back to open.
const CLOSING_STATUSES = ['resolved', 'dismissed'];

const FLAG_INCLUDE = {
  subscription: { include: { tool: true } },
  seat: true,
};

function toJson(flag) {
  return {
    id: flag.id,
    type: flag.type,
    status: flag.status,
    reason: flag.reason,
    estimatedMonthlySavings: money(flag.estimatedMonthlySavings),
    ownerName: flag.ownerName,
    dueDate: flag.dueDate,
    createdAt: flag.createdAt,
    resolvedAt: flag.resolvedAt,
    dedupeKey: flag.dedupeKey,
    subscriptionId: flag.subscriptionId,
    seatId: flag.seatId,
    toolName: flag.subscription ? flag.subscription.tool.name : null,
    department: flag.subscription ? flag.subscription.department : null,
    userEmail: flag.seat ? flag.seat.userEmail : null,
  };
}

function invalidFilter(value, allowed) {
  return (
    value !== undefined &&
    (typeof value !== 'string' || !allowed.includes(value))
  );
}

async function getFlags(req, res) {
  const { type, status } = req.query;
  if (invalidFilter(type, FLAG_TYPES)) {
    return res
      .status(400)
      .json({ error: `type must be one of: ${FLAG_TYPES.join(', ')}.` });
  }
  if (invalidFilter(status, FLAG_STATUSES)) {
    return res
      .status(400)
      .json({ error: `status must be one of: ${FLAG_STATUSES.join(', ')}.` });
  }

  const where = {};
  if (type !== undefined) where.type = type;
  if (status !== undefined) where.status = status;

  try {
    const flags = await prisma.flag.findMany({
      where,
      include: FLAG_INCLUDE,
      orderBy: [
        { dueDate: { sort: 'asc', nulls: 'last' } },
        { dedupeKey: 'asc' },
      ],
    });
    return res.json({ flags: flags.map(toJson) });
  } catch (err) {
    return sendDegraded(res, err, 'Flags read');
  }
}

function isClosingBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const keys = Object.keys(body);
  return (
    keys.length === 1 &&
    keys[0] === 'status' &&
    CLOSING_STATUSES.includes(body.status)
  );
}

// The only flag write the UI can make. It changes status and resolvedAt, nothing else.
async function patchFlag(req, res) {
  if (!isClosingBody(req.body)) {
    return res.status(400).json({
      error:
        'Body must be exactly { "status": "resolved" } or { "status": "dismissed" }.',
    });
  }

  try {
    const flag = await prisma.flag.update({
      where: { id: req.params.id },
      // Wall-clock time on purpose: this records when a person acted, not the demo date.
      data: { status: req.body.status, resolvedAt: new Date() },
      include: FLAG_INCLUDE,
    });
    return res.json({ flag: toJson(flag) });
  } catch (err) {
    if (err && err.code === 'P2025') {
      return res.status(404).json({ error: 'Flag not found.' });
    }
    return sendDegraded(res, err, 'Flag update');
  }
}

module.exports = { getFlags, patchFlag };
