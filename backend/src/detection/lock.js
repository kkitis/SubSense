const DETECTION_LOCK_NAME = 'subsense:detection';
const DETECTION_BUSY = 'DETECTION_BUSY';

class DetectionBusyError extends Error {
  constructor() {
    super('A detection run is already in progress.');
    this.name = 'DetectionBusyError';
    this.code = DETECTION_BUSY;
  }
}

// Checked by code rather than instanceof so callers work when run.js is mocked.
function isDetectionBusy(err) {
  return Boolean(err) && err.code === DETECTION_BUSY;
}

// Transaction-scoped: Postgres releases it on commit or rollback, so it cannot leak.
// The try variant returns at once instead of queueing behind the running detection.
async function acquireDetectionLock(tx) {
  const rows =
    await tx.$queryRaw`SELECT pg_try_advisory_xact_lock(hashtext(${DETECTION_LOCK_NAME})) AS locked`;
  if (!Array.isArray(rows) || !rows[0] || rows[0].locked !== true) {
    throw new DetectionBusyError();
  }
}

module.exports = {
  DETECTION_LOCK_NAME,
  DetectionBusyError,
  acquireDetectionLock,
  isDetectionBusy,
};
