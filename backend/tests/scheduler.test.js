const cron = require('node-cron');
const { DetectionBusyError } = require('../src/detection/lock');
const { SEED_NOW } = require('../src/seed/clock');
const {
  DEFAULT_CRON,
  readSchedulerConfig,
  runScheduledDetection,
  startScheduler,
} = require('../src/scheduler');

const CREATED = {
  INACTIVE_SEAT: 5,
  UNKNOWN_USAGE: 1,
  RENEWAL_SOON: 1,
  TRIAL_ENDING: 1,
  REDUNDANT_TOOLS: 1,
  SHADOW_IT: 1,
};

function fakeLog() {
  return { log: jest.fn(), error: jest.fn() };
}

function logged(log) {
  return [...log.log.mock.calls, ...log.error.mock.calls]
    .map((args) => args.join(' '))
    .join('\n');
}

function fakeCron() {
  return {
    validate: jest.fn(cron.validate),
    schedule: jest.fn(() => ({ stop: jest.fn() })),
  };
}

describe('readSchedulerConfig', () => {
  it('stays off when unset, false, 0, or an unknown value', () => {
    expect(readSchedulerConfig({})).toEqual(
      expect.objectContaining({ enabled: false }),
    );
    expect(readSchedulerConfig({ DETECTION_ENABLED: 'false' })).toEqual({
      enabled: false,
      expression: DEFAULT_CRON,
      problem: null,
    });
    expect(readSchedulerConfig({ DETECTION_ENABLED: '0' }).enabled).toBe(false);

    const typo = readSchedulerConfig({ DETECTION_ENABLED: 'yes' });
    expect(typo.enabled).toBe(false);
    expect(typo.problem).toContain('DETECTION_ENABLED="yes"');
  });

  it('turns on for true, TRUE with spaces, and 1', () => {
    for (const value of ['true', ' TRUE ', '1']) {
      expect(readSchedulerConfig({ DETECTION_ENABLED: value })).toEqual({
        enabled: true,
        expression: DEFAULT_CRON,
        problem: null,
      });
    }
  });

  it('falls back to the daily default for a blank cron and rejects an invalid one', () => {
    expect(
      readSchedulerConfig({ DETECTION_ENABLED: 'true', DETECTION_CRON: '  ' })
        .expression,
    ).toBe('0 2 * * *');
    expect(
      readSchedulerConfig({
        DETECTION_ENABLED: 'true',
        DETECTION_CRON: '*/5 * * * *',
      }),
    ).toEqual({ enabled: true, expression: '*/5 * * * *', problem: null });

    const invalid = readSchedulerConfig({
      DETECTION_ENABLED: 'true',
      DETECTION_CRON: '61 * * * *',
    });
    expect(invalid.enabled).toBe(false);
    expect(invalid.problem).toContain('"61 * * * *" is not a valid cron');
  });
});

describe('startScheduler', () => {
  it('does not schedule when disabled and logs one line', () => {
    const deps = { cron: fakeCron(), log: fakeLog() };

    expect(startScheduler({ DETECTION_ENABLED: 'false' }, deps)).toBeNull();
    expect(deps.cron.schedule).not.toHaveBeenCalled();
    expect(deps.log.log).toHaveBeenCalledWith(
      '[detection-job] disabled (DETECTION_ENABLED=false)',
    );
    expect(deps.log.error).not.toHaveBeenCalled();
  });

  it('does not schedule an invalid cron and keeps going', () => {
    const deps = { cron: fakeCron(), log: fakeLog() };

    expect(
      startScheduler(
        { DETECTION_ENABLED: 'true', DETECTION_CRON: 'every day' },
        deps,
      ),
    ).toBeNull();
    expect(deps.cron.schedule).not.toHaveBeenCalled();
    expect(deps.log.error).toHaveBeenCalledTimes(1);
    expect(logged(deps.log)).toContain('not scheduled');
  });

  it('schedules in UTC without overlap and runs detection at the demo date', async () => {
    const run = jest.fn().mockResolvedValue({ created: CREATED });
    const deps = { cron: fakeCron(), log: fakeLog(), run };

    const task = startScheduler(
      { DETECTION_ENABLED: 'true', DETECTION_CRON: '0 2 * * *' },
      deps,
    );

    expect(task).not.toBeNull();
    expect(deps.cron.schedule).toHaveBeenCalledWith(
      '0 2 * * *',
      expect.any(Function),
      expect.objectContaining({ timezone: 'Etc/UTC', noOverlap: true }),
    );
    expect(deps.log.log).toHaveBeenCalledWith(
      '[detection-job] scheduled "0 2 * * *" (UTC)',
    );

    const tick = deps.cron.schedule.mock.calls[0][1];
    await tick();
    expect(run).toHaveBeenCalledWith(SEED_NOW);
    expect(logged(deps.log)).toContain('10 new flags');
  });
});

describe('runScheduledDetection', () => {
  it('logs start, finish and counts', async () => {
    const log = fakeLog();
    const run = jest.fn().mockResolvedValue({ created: CREATED });

    const result = await runScheduledDetection({ run, log });

    expect(result).toEqual({ created: CREATED });
    expect(run).toHaveBeenCalledWith(SEED_NOW);
    expect(log.log.mock.calls[0][0]).toBe(
      '[detection-job] started (demo date 2026-06-01)',
    );
    expect(log.log.mock.calls[1][0]).toMatch(
      /^\[detection-job\] finished in \d+ ms: 10 new flags \(INACTIVE_SEAT=5, UNKNOWN_USAGE=1, RENEWAL_SOON=1, TRIAL_ENDING=1, REDUNDANT_TOOLS=1, SHADOW_IT=1\)$/,
    );
  });

  it('logs a skip, not a failure, when another run holds the lock', async () => {
    const log = fakeLog();
    const run = jest.fn().mockRejectedValue(new DetectionBusyError());

    await expect(runScheduledDetection({ run, log })).resolves.toBeNull();
    expect(log.log).toHaveBeenLastCalledWith(
      '[detection-job] skipped: another detection run is in progress',
    );
    expect(log.error).not.toHaveBeenCalled();
  });

  it('resolves to null on failure and never logs the connection string', async () => {
    const log = fakeLog();
    const run = jest
      .fn()
      .mockRejectedValue(
        new Error('connect failed postgresql://user:secret@host/db'),
      );

    await expect(runScheduledDetection({ run, log })).resolves.toBeNull();
    expect(log.error.mock.calls[0][0]).toMatch(
      /^\[detection-job\] failed after \d+ ms$/,
    );
    expect(logged(log)).toContain('[redacted]');
    expect(logged(log)).not.toMatch(/secret/);
  });
});

describe('app.js', () => {
  it('does not start the scheduler when imported', () => {
    jest.isolateModules(() => {
      jest.doMock('node-cron', () => ({
        validate: jest.fn(() => true),
        schedule: jest.fn(),
      }));
      require('../src/app');
      const mockedCron = require('node-cron');
      expect(mockedCron.schedule).not.toHaveBeenCalled();
    });
  });
});
