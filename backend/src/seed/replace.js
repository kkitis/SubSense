const company = require('./company');

const TRANSACTION_OPTIONS = { maxWait: 20000, timeout: 30000 };

async function replaceDemoCompany(prisma) {
  await prisma.$transaction(async (tx) => {
    await tx.flag.deleteMany();
    await tx.usageEvent.deleteMany();
    await tx.spendRecord.deleteMany();
    await tx.contract.deleteMany();
    await tx.seat.deleteMany();
    await tx.subscription.deleteMany();
    await tx.tool.deleteMany();

    await tx.tool.createMany({ data: company.tools });
    await tx.subscription.createMany({ data: company.subscriptions });
    await tx.seat.createMany({ data: company.seats });
    await tx.usageEvent.createMany({ data: company.usageEvents });
    await tx.contract.createMany({ data: company.contracts });
    await tx.spendRecord.createMany({ data: company.spendRecords });
  }, TRANSACTION_OPTIONS);
}

module.exports = { replaceDemoCompany };
