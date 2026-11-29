const { prisma } = require('../db');

// SELECT 1 checks that Neon is reachable without reading app data.
async function getHealth(_req, res) {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', db: 'up' });
  } catch {
    // Prisma errors can include the connection string, so the details stay off the log.
    console.error('Health check failed: database unreachable');
    res.status(503).json({ status: 'degraded', db: 'down' });
  }
}

module.exports = getHealth;
