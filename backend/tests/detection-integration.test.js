const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { PrismaClient } = require('@prisma/client');
const { loadRootEnv } = require('../src/load-env');
const { SEED_NOW } = require('../src/seed/clock');
const { replaceDemoCompany } = require('../src/seed/replace');
const { runDetection } = require('../src/detection/run');
const { FLAG_TYPES } = require('../src/detection/constants');
const { isDetectionBusy } = require('../src/detection/lock');

function testDatabaseUrl() {
  const envPath = path.join(__dirname, '../../.env');
  if (!fs.existsSync(envPath)) return null;
  loadRootEnv();
  const url = process.env.TEST_DATABASE_URL;
  if (!url || url.includes('EXAMPLE')) return null;
  return url;
}

function emptyCounts() {
  return Object.fromEntries(FLAG_TYPES.map((type) => [type, 0]));
}

const databaseUrl = testDatabaseUrl();
const suite = databaseUrl ? describe : describe.skip;

suite('detection against the test database', () => {
  let prisma;

  beforeAll(async () => {
    if (databaseUrl.includes('-pooler')) {
      throw new Error(
        'TEST_DATABASE_URL must be a direct Neon connection, not the pooler.',
      );
    }

    const deploy = spawnSync('npx prisma migrate deploy', {
      cwd: path.join(__dirname, '..'),
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        DIRECT_URL: databaseUrl,
      },
      shell: true,
      encoding: 'utf8',
    });
    if (deploy.status !== 0) {
      const text = `${deploy.stdout || ''}\n${deploy.stderr || ''}`.replace(
        /postgres(?:ql)?:\/\/\S+/gi,
        '[redacted]',
      );
      throw new Error(text);
    }

    prisma = new PrismaClient({ datasourceUrl: databaseUrl });
    await replaceDemoCompany(prisma);
  }, 120000);

  afterAll(async () => {
    if (prisma) await prisma.$disconnect();
  });

  async function flagKeys() {
    const flags = await prisma.flag.findMany({ orderBy: { dedupeKey: 'asc' } });
    return flags.map((flag) => flag.dedupeKey);
  }

  it('writes each planted flag and skips the controls', async () => {
    const first = await runDetection(prisma, SEED_NOW);
    expect(first.created).toEqual({
      INACTIVE_SEAT: 5,
      UNKNOWN_USAGE: 1,
      RENEWAL_SOON: 1,
      TRIAL_ENDING: 1,
      REDUNDANT_TOOLS: 1,
      SHADOW_IT: 1,
    });

    const keys = await flagKeys();
    expect(keys).toEqual([
      'INACTIVE_SEAT:seat_figma_dead_120',
      'INACTIVE_SEAT:seat_figma_dead_180',
      'INACTIVE_SEAT:seat_figma_dead_60',
      'INACTIVE_SEAT:seat_figma_dead_75',
      'INACTIVE_SEAT:seat_figma_dead_90',
      'REDUNDANT_TOOLS:project-management',
      'RENEWAL_SOON:sub_github',
      'SHADOW_IT:spend_northwind',
      'TRIAL_ENDING:sub_loom',
      'UNKNOWN_USAGE:sub_amplitude',
    ]);

    const github = await prisma.flag.findUnique({
      where: { dedupeKey: 'RENEWAL_SOON:sub_github' },
    });
    expect(github.dueDate.toISOString()).toBe('2026-06-07T00:00:00.000Z');
    expect(github.status).toBe('open');
  }, 60000);

  it('does not duplicate flags or reopen a dismissed one', async () => {
    const second = await runDetection(prisma, SEED_NOW);
    expect(second.created).toEqual(emptyCounts());
    expect(await prisma.flag.count()).toBe(10);

    await prisma.flag.update({
      where: { dedupeKey: 'INACTIVE_SEAT:seat_figma_dead_60' },
      data: {
        status: 'dismissed',
        resolvedAt: new Date('2026-06-02T00:00:00.000Z'),
      },
    });

    const third = await runDetection(prisma, SEED_NOW);
    expect(third.created).toEqual(emptyCounts());

    const dismissed = await prisma.flag.findUnique({
      where: { dedupeKey: 'INACTIVE_SEAT:seat_figma_dead_60' },
    });
    expect(dismissed.status).toBe('dismissed');
    expect(dismissed.resolvedAt.toISOString()).toBe('2026-06-02T00:00:00.000Z');
    expect(await prisma.flag.count()).toBe(10);
  }, 60000);

  it('lets only one of two overlapping runs proceed', async () => {
    const other = new PrismaClient({ datasourceUrl: databaseUrl });
    try {
      await other.$connect();
      const results = await Promise.allSettled([
        runDetection(prisma, SEED_NOW),
        runDetection(other, SEED_NOW),
      ]);

      // When the runs overlap, the loser is refused. On a fast database the first may
      // commit before the second starts, and then both succeed with zero new flags.
      for (const result of results) {
        if (result.status === 'rejected') {
          expect(isDetectionBusy(result.reason)).toBe(true);
        } else {
          expect(result.value.created).toEqual(emptyCounts());
        }
      }
      expect(results.some((result) => result.status === 'fulfilled')).toBe(
        true,
      );

      const keys = await flagKeys();
      expect(keys).toHaveLength(10);
      expect(new Set(keys).size).toBe(10);
    } finally {
      await other.$disconnect();
    }
  }, 60000);
});
