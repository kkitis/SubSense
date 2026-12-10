const { loadRootEnv } = require('../src/load-env');

loadRootEnv();

const { PrismaClient } = require('@prisma/client');
const { SEED_NOW_ISO } = require('../src/seed/clock');
const company = require('../src/seed/company');
const { replaceDemoCompany } = require('../src/seed/replace');

// The API uses the pooled Neon URL. Interactive transactions need the direct
// URL; the pooler drops them, which Prisma reports as P2028.
const directUrl = process.env.DIRECT_URL;
if (!directUrl) {
  console.error('Missing DIRECT_URL in the repo-root .env.');
  process.exit(1);
}

const prisma = new PrismaClient({ datasourceUrl: directUrl });

function safeErrorText(err) {
  const raw = err && err.message ? err.message : 'Unknown error';
  return raw.replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted]');
}

replaceDemoCompany(prisma)
  .then(() => {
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
  })
  .catch((err) => {
    const code = err && err.code ? ` (${err.code})` : '';
    console.error(`Seed failed${code}.`);
    console.error(safeErrorText(err));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
