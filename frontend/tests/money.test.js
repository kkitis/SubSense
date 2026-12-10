import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  displayMoney,
  formatCents,
  money,
  sumMoney,
  toCents,
} from '../src/lib/money.js';

test('sums in whole cents so 8.75 x 20 is exact', () => {
  assert.equal(sumMoney(Array(20).fill('8.75')), '175.00');
  assert.equal(sumMoney(['0.10', '0.20']), '0.30');
});

test('sumMoney skips null and handles an empty list', () => {
  assert.equal(sumMoney(['15.00', null, '12.50', undefined]), '27.50');
  assert.equal(sumMoney([]), '0.00');
});

test('money normalises API decimals and keeps null', () => {
  assert.equal(money('15'), '15.00');
  assert.equal(money(0), '0.00');
  assert.equal(money(null), null);
  assert.equal(toCents('1788.52'), 178852);
  assert.equal(formatCents(-5), '-0.05');
});

test('displayMoney formats dollars and shows a dash for null', () => {
  assert.equal(displayMoney('4188.52'), '$4,188.52');
  assert.equal(displayMoney('0.00'), '$0.00');
  assert.equal(displayMoney(null), '—');
});
