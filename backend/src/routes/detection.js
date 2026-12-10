const { SEED_NOW } = require('../seed/clock');
const { runDetectionOnDirect } = require('../detection/run');
const { sendDegraded } = require('./errors');

// The demo company is frozen on SEED_NOW. Today's date would miss the planted
// renewal and trial, and would flag the 59-day control seat.
async function postDetectionRun(_req, res) {
  try {
    const result = await runDetectionOnDirect(SEED_NOW);
    res.json(result);
  } catch (err) {
    sendDegraded(res, err, 'Detection run');
  }
}

module.exports = postDetectionRun;
