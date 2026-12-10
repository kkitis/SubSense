const { TRANSACTION_OPTIONS } = require('../db-direct');
const { money } = require('../money');
const { CsvImportError } = require('./csv');
const { parseAmount, parseDate } = require('./validate');

const SPEND_COLUMNS = ['vendor_name', 'amount', 'date', 'department'];

function spendKey(record) {
  return [
    record.vendorName.toLowerCase(),
    money(record.amount),
    record.date.toISOString(),
    record.department.toLowerCase(),
  ].join('|');
}

// A row is matched only when the vendor is a known tool and that tool has a
// subscription in the same department. Anything else stays null for the shadow-IT rule.
function validateSpendRows(rows, tools, subscriptions) {
  const toolByName = new Map(
    tools.map((tool) => [tool.name.toLowerCase(), tool]),
  );
  const errors = [];
  const records = [];

  for (const { row, values } of rows) {
    const vendorName = values.vendor_name;
    const department = values.department;
    const amount = parseAmount(values.amount);
    const date = parseDate(values.date);
    const rowErrors = [];

    if (!vendorName) rowErrors.push('vendor_name is required.');
    if (!amount) {
      rowErrors.push(
        `amount "${values.amount}" must be a positive number with at most 2 decimals, such as 150.00.`,
      );
    }
    if (!date) {
      rowErrors.push(
        `date "${values.date}" must be a real date in YYYY-MM-DD format.`,
      );
    }
    if (!department) rowErrors.push('department is required.');

    if (rowErrors.length > 0) {
      for (const message of rowErrors) errors.push({ row, message });
      continue;
    }

    const tool = toolByName.get(vendorName.toLowerCase());
    const match = tool
      ? subscriptions.find(
          (subscription) =>
            subscription.toolId === tool.id &&
            subscription.department.toLowerCase() === department.toLowerCase(),
        )
      : null;

    records.push({
      vendorName,
      amount,
      date,
      department,
      matchedSubscriptionId: match ? match.id : null,
    });
  }

  return { errors, records };
}

// Validates every row first. Nothing is written unless the whole file is valid.
async function importSpend(prisma, rows) {
  const [tools, subscriptions] = await Promise.all([
    prisma.tool.findMany(),
    prisma.subscription.findMany(),
  ]);
  const { errors, records } = validateSpendRows(rows, tools, subscriptions);
  if (errors.length > 0) throw new CsvImportError('Invalid CSV', errors);

  return prisma.$transaction(async (tx) => {
    const dates = [...new Set(records.map((record) => record.date.getTime()))];
    const existing = await tx.spendRecord.findMany({
      where: { date: { in: dates.map((time) => new Date(time)) } },
      select: { vendorName: true, amount: true, date: true, department: true },
    });
    // Re-uploading the same file should not double the spend or the shadow-IT flags.
    const seen = new Set(existing.map(spendKey));
    const fresh = records.filter((record) => !seen.has(spendKey(record)));

    if (fresh.length > 0) {
      await tx.spendRecord.createMany({ data: fresh });
    }

    return {
      created: fresh.length,
      skipped: records.length - fresh.length,
      matched: fresh.filter((record) => record.matchedSubscriptionId).length,
    };
  }, TRANSACTION_OPTIONS);
}

module.exports = { SPEND_COLUMNS, importSpend, validateSpendRows };
