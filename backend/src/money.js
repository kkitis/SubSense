// Money is added in whole cents so totals such as 8.75 x 20 stay exact.
function toCents(value) {
  return Math.round(Number(value) * 100);
}

function formatCents(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

function money(value) {
  if (value == null) return null;
  return formatCents(toCents(value));
}

module.exports = { toCents, formatCents, money };
