const { prisma } = require('../db');
const { GROUP_BY, summarizeSpend } = require('../spend/summary');
const { sendDegraded } = require('./errors');

async function getSpendSummary(req, res) {
  const { groupBy } = req.query;
  if (typeof groupBy !== 'string' || !GROUP_BY.includes(groupBy)) {
    return res
      .status(400)
      .json({ error: `groupBy must be one of: ${GROUP_BY.join(', ')}.` });
  }

  try {
    const spendRecords = await prisma.spendRecord.findMany({
      include: { matchedSubscription: { include: { tool: true } } },
    });
    const records = spendRecords.map((spend) => ({
      vendorName: spend.vendorName,
      toolName: spend.matchedSubscription
        ? spend.matchedSubscription.tool.name
        : null,
      department: spend.department,
      amount: spend.amount,
      date: spend.date,
    }));
    return res.json(summarizeSpend(records, groupBy));
  } catch (err) {
    return sendDegraded(res, err, 'Spend summary');
  }
}

module.exports = getSpendSummary;
