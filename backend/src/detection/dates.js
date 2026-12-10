const MS_PER_DAY = 24 * 60 * 60 * 1000;

function utcDayNumber(date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

// Whole calendar days from earlier to later, in UTC. Positive when later is after earlier.
function daysBetween(earlier, later) {
  return Math.round((utcDayNumber(later) - utcDayNumber(earlier)) / MS_PER_DAY);
}

function addUtcDays(date, days) {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function formatUtcDate(date) {
  return date.toISOString().slice(0, 10);
}

module.exports = { daysBetween, addUtcDays, formatUtcDate };
