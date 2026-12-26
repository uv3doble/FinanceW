import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, balance, demoData, emptyData, monthly, money, parseMoney, saved, today } from '../src/domain/finance.ts';

test('displayed money always groups thousands with commas and uses a decimal point', () => {
  for (const currency of ['DOP', 'USD', 'EUR']) {
    assert.match(money(5000000, currency), /50,000\.00/);
    assert.match(money(123456789, currency), /1,234,567\.89/);
    assert.match(money(100000, currency), /1,000\.00/);
    assert.match(money(-5000000, currency), /-.*50,000\.00/);
    assert.match(money(0, currency), /0\.00/);
  }
  assert.match(money(5000000, 'DOP', false), /50,000(?!\.)/);
});

test('money parser retains exact cents and rejects ambiguous or invalid amounts', () => {
  assert.equal(parseMoney('1234,56'), 123456);
  assert.equal(parseMoney('0.01'), 1);
  assert.equal(parseMoney('100'), 10000);
  for (const value of ['-1', '0', '1.234', '1,234.56', 'NaN', '', '1e3']) assert.throws(() => parseMoney(value));
});
test('transfers preserve total balance and are excluded from income/expense reports', () => {
  const data = demoData(); const before = balance(data);
  const next = applyAction(data, { type: 'transaction', value: { id: 'transfer', title: 'Transferencia', kind: 'transfer', amount: 10000, account: 'bank', target: 'cash', date: today(), category: 'Traspaso' } });
  assert.equal(balance(next), before);
  assert.equal(balance(next, 'bank'), balance(data, 'bank') - 10000);
  assert.equal(balance(next, 'cash'), balance(data, 'cash') + 10000);
  assert.equal(monthly(next, 'income'), monthly(data, 'income'));
  assert.equal(monthly(next, 'expense'), monthly(data, 'expense'));
  assert.throws(() => applyAction(data, { type: 'transaction', value: { ...next.transactions[0], target: 'bank' } }));
});
test('goal contributions reserve funds without increasing wealth or recording an expense', () => {
  const data = demoData();
  const next = applyAction(data, { type: 'contribute', id: 'g1', amount: 10000 });
  assert.equal(balance(next), balance(data));
  assert.equal(saved(next), saved(data) + 10000);
  assert.equal(monthly(next, 'expense'), monthly(data, 'expense'));
  assert.throws(() => applyAction(data, { type: 'contribute', id: 'g1', amount: balance(data) }));
  assert.throws(() => applyAction(data, { type: 'contribute', id: 'g1', amount: 10000001 }));
});
test('paying a bill records one expense, reduces balance and prevents a duplicate payment', () => {
  const data = demoData(); const bill = data.bills[0];
  const next = applyAction(data, { type: 'pay', id: bill.id, account: 'bank', transactionId: 'payment' });
  assert.equal(balance(next), balance(data) - bill.amount);
  assert.equal(monthly(next, 'expense'), monthly(data, 'expense') + bill.amount);
  assert.equal(next.bills[0].paid, true);
  assert.throws(() => applyAction(next, { type: 'pay', id: bill.id, account: 'bank', transactionId: 'duplicate' }));
  assert.equal(data.bills[0].paid, false);
});
test('insufficient funds and spending earmarked savings are rejected', () => {
  const data = demoData();
  assert.throws(() => applyAction(data, { type: 'transaction', value: { id: 'bad', title: 'bad', kind: 'expense', amount: balance(data, 'bank') + 1, account: 'bank', date: today(), category: 'Otros' } }));
  assert.throws(() => applyAction(data, { type: 'transaction', value: { id: 'bad', title: 'bad', kind: 'expense', amount: balance(data) - saved(data) + 1, account: 'bank', date: today(), category: 'Otros' } }));
});
test('reset removes demo data and preserves the requested currency', () => {
  const empty = applyAction(demoData(), { type: 'reset', currency: 'USD' });
  assert.deepEqual(empty, emptyData('USD'));
  assert.equal(balance(empty), 0);
  assert.throws(() => applyAction(demoData(), { type: 'currency', currency: 'USD' }));
});
test('bill dates reject nonexistent calendar days', () => {
  assert.throws(() => applyAction(emptyData(), { type: 'bill', value: { id: 'bad', name: 'Test', amount: 100, due: '2026-02-30', paid: false } }));
});
