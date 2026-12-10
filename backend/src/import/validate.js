const { formatCents } = require('../money');

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const AMOUNT_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Decimal(10, 2) holds at most 8 digits before the point.
const MAX_WHOLE_DIGITS = 8;

// Strict YYYY-MM-DD at UTC midnight. Rejects dates that roll over, such as 2026-02-30.
function parseDate(text) {
  const match = DATE_PATTERN.exec(text || '');
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

// Returns a 2-decimal string such as "150.00". Zero and negative amounts are rejected.
function parseAmount(text) {
  const match = AMOUNT_PATTERN.exec(text || '');
  if (!match) return null;
  const whole = match[1].replace(/^0+(?=\d)/, '');
  if (whole.length > MAX_WHOLE_DIGITS) return null;
  const cents = Number(whole) * 100 + Number((match[2] || '').padEnd(2, '0'));
  if (cents <= 0) return null;
  return formatCents(cents);
}

function isEmail(text) {
  return EMAIL_PATTERN.test(text || '');
}

module.exports = { parseDate, parseAmount, isEmail };
