const { runDetection } = require('../src/detection/run');
const {
  DetectionBusyError,
  isDetectionBusy,
} = require('../src/detection/lock');
const { SEED_NOW } = require('../src/seed/clock');
const company = require('../src/seed/company');

function fakePrisma(lockRows) {
  const calls = [];
  const findMany = (name, rows) =>
    jest.fn(() => {
      calls.push(name);
      return Promise.resolve(rows);
    });

  const tx = {
    $queryRaw: jest.fn(() => {
      calls.push('lock');
      return Promise.resolve(lockRows);
    }),
    tool: { findMany: findMany('tool', company.tools) },
    subscription: { findMany: findMany('subscription', company.subscriptions) },
    seat: { findMany: findMany('seat', company.seats) },
    usageEvent: { findMany: findMany('usageEvent', company.usageEvents) },
    contract: { findMany: findMany('contract', company.contracts) },
    spendRecord: { findMany: findMany('spendRecord', company.spendRecords) },
    flag: {
      findMany: findMany('flag', []),
      createMany: jest.fn().mockResolvedValue({ count: 10 }),
    },
  };

  return {
    calls,
    tx,
    $transaction: jest.fn((fn) => fn(tx)),
  };
}

function readCalls(prisma) {
  return [
    prisma.tx.tool.findMany,
    prisma.tx.subscription.findMany,
    prisma.tx.seat.findMany,
    prisma.tx.usageEvent.findMany,
    prisma.tx.contract.findMany,
    prisma.tx.spendRecord.findMany,
    prisma.tx.flag.findMany,
  ];
}

describe('runDetection lock', () => {
  it('takes the advisory lock before reading, then writes the new flags', async () => {
    const prisma = fakePrisma([{ locked: true }]);

    const result = await runDetection(prisma, SEED_NOW);

    expect(prisma.calls[0]).toBe('lock');
    const [sql, lockName] = prisma.tx.$queryRaw.mock.calls[0];
    expect(sql.join('?')).toContain('pg_try_advisory_xact_lock(hashtext(?))');
    expect(lockName).toBe('subsense:detection');
    expect(result.created).toEqual({
      INACTIVE_SEAT: 5,
      UNKNOWN_USAGE: 1,
      RENEWAL_SOON: 1,
      TRIAL_ENDING: 1,
      REDUNDANT_TOOLS: 1,
      SHADOW_IT: 1,
    });
    expect(prisma.tx.flag.createMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['taken', [{ locked: false }]],
    ['empty result', []],
    ['missing column', [{}]],
  ])(
    'reports busy and touches no data when the lock is %s',
    async (_label, rows) => {
      const prisma = fakePrisma(rows);

      const error = await runDetection(prisma, SEED_NOW).catch((err) => err);

      expect(error).toBeInstanceOf(DetectionBusyError);
      expect(isDetectionBusy(error)).toBe(true);
      expect(error.code).toBe('DETECTION_BUSY');
      expect(prisma.calls).toEqual(['lock']);
      for (const read of readCalls(prisma)) {
        expect(read).not.toHaveBeenCalled();
      }
      expect(prisma.tx.flag.createMany).not.toHaveBeenCalled();
    },
  );

  it('does not treat other errors as busy', () => {
    expect(isDetectionBusy(new Error('connect failed'))).toBe(false);
    expect(isDetectionBusy(null)).toBe(false);
  });
});
