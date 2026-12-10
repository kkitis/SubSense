const { TRANSACTION_OPTIONS } = require('../db-direct');
const { formatUtcDate } = require('../detection/dates');
const { CsvImportError } = require('./csv');
const { isEmail, parseDate } = require('./validate');

const USAGE_COLUMNS = ['user_email', 'tool', 'last_active_date'];

function seatKey(email, toolId) {
  return `${email.toLowerCase()}|${toolId}`;
}

// Usage attaches to existing seats only. A row that names no seat is rejected rather
// than creating one, because imports never change seats.
function validateUsageRows(rows, company, now) {
  const toolByName = new Map(
    company.tools.map((tool) => [tool.name.toLowerCase(), tool]),
  );
  const toolIdBySubscription = new Map(
    company.subscriptions.map((subscription) => [
      subscription.id,
      subscription.toolId,
    ]),
  );
  const seatsByKey = new Map();
  for (const seat of company.seats) {
    const key = seatKey(
      seat.userEmail,
      toolIdBySubscription.get(seat.subscriptionId),
    );
    if (!seatsByKey.has(key)) seatsByKey.set(key, []);
    seatsByKey.get(key).push(seat);
  }

  const errors = [];
  const latestBySeat = new Map();

  for (const { row, values } of rows) {
    const email = values.user_email;
    const toolName = values.tool;
    const lastActiveAt = parseDate(values.last_active_date);
    const tool = toolName ? toolByName.get(toolName.toLowerCase()) : null;
    const rowErrors = [];

    if (!isEmail(email)) {
      rowErrors.push(`user_email "${email}" is not a valid email address.`);
    }
    if (!toolName) rowErrors.push('tool is required.');
    else if (!tool) rowErrors.push(`tool "${toolName}" is not a known tool.`);
    if (!lastActiveAt) {
      rowErrors.push(
        `last_active_date "${values.last_active_date}" must be a real date in YYYY-MM-DD format.`,
      );
    } else if (lastActiveAt > now) {
      rowErrors.push(
        `last_active_date ${values.last_active_date} is after the demo date ${formatUtcDate(now)}.`,
      );
    }

    const seats =
      rowErrors.length === 0 ? seatsByKey.get(seatKey(email, tool.id)) : null;
    if (rowErrors.length === 0 && !seats) {
      rowErrors.push(`No seat for ${email} on ${tool.name}.`);
    }

    if (rowErrors.length > 0) {
      for (const message of rowErrors) errors.push({ row, message });
      continue;
    }

    for (const seat of seats) {
      const previous = latestBySeat.get(seat.id);
      if (previous && previous.lastActiveAt >= lastActiveAt) continue;
      latestBySeat.set(seat.id, {
        seatId: seat.id,
        toolId: tool.id,
        lastActiveAt,
      });
    }
  }

  return { errors, records: [...latestBySeat.values()] };
}

// Keeps one latest-activity row per seat: an older date never overwrites a newer one.
async function importUsage(prisma, rows, now) {
  const [tools, subscriptions, seats] = await Promise.all([
    prisma.tool.findMany(),
    prisma.subscription.findMany(),
    prisma.seat.findMany(),
  ]);
  const { errors, records } = validateUsageRows(
    rows,
    { tools, subscriptions, seats },
    now,
  );
  if (errors.length > 0) throw new CsvImportError('Invalid CSV', errors);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.usageEvent.findMany({
      where: { seatId: { in: records.map((record) => record.seatId) } },
    });
    const storedBySeat = new Map(
      existing.map((usage) => [usage.seatId, usage]),
    );

    const toCreate = [];
    const seatIdsByDate = new Map();
    let unchanged = 0;

    for (const record of records) {
      const stored = storedBySeat.get(record.seatId);
      if (!stored) {
        toCreate.push(record);
      } else if (record.lastActiveAt > stored.lastActiveAt) {
        const time = record.lastActiveAt.getTime();
        if (!seatIdsByDate.has(time)) seatIdsByDate.set(time, []);
        seatIdsByDate.get(time).push(record.seatId);
      } else {
        unchanged += 1;
      }
    }

    if (toCreate.length > 0) {
      await tx.usageEvent.createMany({ data: toCreate });
    }
    // One statement per distinct date rather than one per seat.
    let updated = 0;
    for (const [time, seatIds] of seatIdsByDate) {
      await tx.usageEvent.updateMany({
        where: { seatId: { in: seatIds } },
        data: { lastActiveAt: new Date(time) },
      });
      updated += seatIds.length;
    }

    return { created: toCreate.length, updated, unchanged };
  }, TRANSACTION_OPTIONS);
}

module.exports = { USAGE_COLUMNS, importUsage, validateUsageRows };
