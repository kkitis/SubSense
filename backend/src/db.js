const { PrismaClient } = require('@prisma/client');

// One client for the process. Connections open on the first query.
const prisma = new PrismaClient();

module.exports = { prisma };
