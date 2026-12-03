// Fixed reference instant for the demo company. Detection tests in later phases
// must use this same value as `now`, not the wall clock.
const SEED_NOW_ISO = '2026-06-01T00:00:00.000Z';
const SEED_NOW = new Date(SEED_NOW_ISO);

function addDays(date, days) {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

module.exports = { SEED_NOW_ISO, SEED_NOW, addDays };
