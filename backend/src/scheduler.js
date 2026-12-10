const cron = require('node-cron');
const { runDetectionOnDirect } = require('./detection/run');
const { formatUtcDate } = require('./detection/dates');
const { isDetectionBusy } = require('./detection/lock');
const { safeErrorText } = require('./routes/errors');
const { SEED_NOW } = require('./seed/clock');

const DEFAULT_CRON = '0 2 * * *';
const TAG = '[detection-job]';

const ON_VALUES = ['true', '1'];
const OFF_VALUES = ['false', '0'];

// Off unless DETECTION_ENABLED says otherwise, so a missing or mistyped value
// never starts writes against the database.
function readSchedulerConfig(env, validate = cron.validate) {
  const rawEnabled = env.DETECTION_ENABLED;
  const enabledText = (rawEnabled || '').trim().toLowerCase();
  const expression = (env.DETECTION_CRON || '').trim() || DEFAULT_CRON;

  if (!enabledText) {
    return {
      enabled: false,
      expression,
      problem: 'DETECTION_ENABLED is not set',
    };
  }
  if (OFF_VALUES.includes(enabledText)) {
    return { enabled: false, expression, problem: null };
  }
  if (!ON_VALUES.includes(enabledText)) {
    return {
      enabled: false,
      expression,
      problem: `DETECTION_ENABLED="${rawEnabled}" is not true or false`,
    };
  }
  if (!validate(expression)) {
    return {
      enabled: false,
      expression,
      problem: `DETECTION_CRON="${expression}" is not a valid cron expression`,
    };
  }
  return { enabled: true, expression, problem: null };
}

function countSummary(created) {
  const entries = Object.entries(created);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  const parts = entries.map(([type, count]) => `${type}=${count}`).join(', ');
  return `${total} new flags (${parts})`;
}

// Uses the same function and demo date as POST /api/detection/run. Never throws,
// so a failed run cannot take the server down.
async function runScheduledDetection({
  run = runDetectionOnDirect,
  now = SEED_NOW,
  log = console,
} = {}) {
  const startedAt = Date.now();
  log.log(`${TAG} started (demo date ${formatUtcDate(now)})`);
  try {
    const result = await run(now);
    const ms = Date.now() - startedAt;
    log.log(`${TAG} finished in ${ms} ms: ${countSummary(result.created)}`);
    return result;
  } catch (err) {
    if (isDetectionBusy(err)) {
      log.log(`${TAG} skipped: another detection run is in progress`);
      return null;
    }
    const ms = Date.now() - startedAt;
    log.error(`${TAG} failed after ${ms} ms`);
    log.error(safeErrorText(err));
    return null;
  }
}

function startScheduler(env = process.env, deps = {}) {
  const scheduler = deps.cron || cron;
  const log = deps.log || console;
  const config = readSchedulerConfig(env, scheduler.validate);

  if (!config.enabled) {
    if (config.problem) {
      log.error(`${TAG} not scheduled: ${config.problem}`);
    } else {
      log.log(`${TAG} disabled (DETECTION_ENABLED=${env.DETECTION_ENABLED})`);
    }
    return null;
  }

  // UTC to match the UTC day math in detection. noOverlap skips a tick while a
  // previous run is still going.
  const task = scheduler.schedule(
    config.expression,
    () => runScheduledDetection({ run: deps.run, log }),
    { name: 'daily-detection', timezone: 'Etc/UTC', noOverlap: true },
  );
  log.log(`${TAG} scheduled "${config.expression}" (UTC)`);
  return task;
}

module.exports = {
  DEFAULT_CRON,
  readSchedulerConfig,
  runScheduledDetection,
  startScheduler,
};
