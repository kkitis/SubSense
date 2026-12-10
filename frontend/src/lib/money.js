// Mirrors backend/src/money.js. The API sends money as strings such as "1788.52";
// sums are done in whole cents so totals such as 8.75 x 20 stay exact.
export function toCents(value) {
  return Math.round(Number(value) * 100);
}

export function formatCents(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export function money(value) {
  if (value == null) return null;
  return formatCents(toCents(value));
}

// Null entries are skipped: a flag with no savings estimate adds nothing.
export function sumMoney(values) {
  let cents = 0;
  for (const value of values) {
    if (value != null) cents += toCents(value);
  }
  return formatCents(cents);
}

const DISPLAY = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export function displayMoney(value) {
  if (value == null) return '—';
  return DISPLAY.format(toCents(value) / 100);
}
