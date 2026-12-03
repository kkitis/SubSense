const { loadRootEnv } = require('../src/load-env');

loadRootEnv();

const { PrismaClient } = require('@prisma/client');
const { SEED_NOW_ISO } = require('../src/seed/clock');
const company = require('../src/seed/company');

// The API uses the pooled Neon URL. Interactive transactions need the direct
// URL; the pooler drops them, which Prisma reports as P2028.
const directUrl = process.env.DIRECT_URL;
if (!directUrl) {
  console.error('Missing DIRECT_URL in the repo-root .env.');
  process.exit(1);
}

const prisma = new PrismaClient({ datasourceUrl: directUrl });

async function main() {
  // Replaces the demo company so a second run does not duplicate seats.
  // maxWait covers Neon waking a suspended database before the transaction starts.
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
  }, {
    maxWait: 20000,
    timeout: 30000,
  });

  console.log(
    `Replaced demo company (synthetic data, reference date ${SEED_NOW_ISO}).`,
  );
  console.log(`tools: ${company.tools.length}`);
  console.log(`subscriptions: ${company.subscriptions.length}`);
  console.log(`seats: ${company.seats.length}`);
  console.log(`usageEvents: ${company.usageEvents.length}`);
  console.log(`contracts: ${company.contracts.length}`);
  console.log(`spendRecords: ${company.spendRecords.length}`);
  console.log('flags: 0');
}

function safeErrorText(err) {
  const raw = err && err.message ? err.message : 'Unknown error';
  return raw.replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted]');
}

main()
  .catch((err) => {
    const code = err && err.code ? ` (${err.code})` : '';
    console.error(`Seed failed${code}.`);
    console.error(safeErrorText(err));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
