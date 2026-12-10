const { PrismaClient } = require('@prisma/client');

// Neon can take a few seconds to wake, so the 5 second Prisma default is too short.
const TRANSACTION_OPTIONS = { maxWait: 20000, timeout: 30000 };

// The Neon pooler drops interactive transactions (Prisma P2028), so multi-statement
// writes open a short-lived client on DIRECT_URL instead of using src/db.js.
function directClient() {
  const directUrl = process.env.DIRECT_URL;
  if (!directUrl) {
    const error = new Error('Missing DIRECT_URL');
    error.code = 'MISSING_DIRECT_URL';
    throw error;
  }
  return new PrismaClient({ datasourceUrl: directUrl });
}

async function withDirectClient(fn) {
  const prisma = directClient();
  try {
    return await fn(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { TRANSACTION_OPTIONS, withDirectClient };
