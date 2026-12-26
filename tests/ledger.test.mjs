import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLedger, dayNumber, emptyLedger, generalBalance, migrateLedger, monthTotal, nextRuleDate, reconcile } from '../src/domain/ledger.ts';
import { demoData, balance as oldBalance } from '../src/domain/finance.ts';

const date = '2026-11-16';
function fresh(initial = 1000000) { return applyLedger(emptyLedger(), { type: 'setup', initial, currency: 'DOP' }, date); }
function rule(data, overrides = {}) { return applyLedger(data, { type: 'rule', value: { id: 'ice', name: 'Helado', amount: 10000, kind: 'expense', category: 'Ocio', frequency: 'daily', start: date, day: 16, active: true, ...overrides } }, date); }

test('first launch has no invented money or transactions', () => {
  const data = emptyLedger(); assert.equal(data.onboarded, false); assert.equal(generalBalance(data), 0); assert.deepEqual(data.transactions, []);
  assert.throws(() => applyLedger(fresh(), { type: 'setup', initial: 1, currency: 'USD' }, date));
});
test('a restore budget stops oversized schedules without modifying the input', () => {
  const data = rule(fresh());
  assert.throws(() => reconcile(data, '2026-11-25', 3), /Demasiados/);
  assert.equal(data.transactions.length, 1);
  assert.equal(reconcile(data, '2026-11-18', 3).transactions.length, 3);
});

test('ordinary expenses post on their due date and reopening is idempotent', () => {
  const data = rule(fresh());
  assert.equal(data.transactions[0].status, 'confirmed');
  assert.equal(data.transactions[0].automatic, true);
  assert.equal(generalBalance(data), 990000);
  assert.strictEqual(reconcile(data, date), data);
  const later = reconcile(data, '2026-11-19');
  assert.equal(generalBalance(later), 960000);
  assert.strictEqual(reconcile(later, '2026-11-19'), later);
});
test('legacy pending occurrences post once, but cancellations stay cancelled', () => {
  const data = reconcile(rule(fresh()), '2026-11-17');
  data.transactions[0].status = 'pending';
  data.transactions[1].status = 'cancelled';
  const result = reconcile(data, '2026-11-17');
  assert.deepEqual(result.transactions.map(t => t.status), ['confirmed', 'cancelled']);
  assert.equal(generalBalance(result), 990000);
  assert.strictEqual(reconcile(result, '2026-11-17'), result);
});
test('moving an upcoming payment to today posts once', () => {
  const data = rule(fresh(), { frequency: 'monthly', day: 20 });
  const edit = { type: 'edit-rule', id: 'ice', start: date, day: 16, name: 'Helado', amount: 20000, category: 'Ocio' };
  const result = applyLedger(applyLedger(data, edit, date), edit, date);
  assert.deepEqual(result.transactions.map(t => [t.date, t.amount]), [[date, 20000]]);
});
test('editing one occurrence confirms immediately without changing future amounts', () => {
  const data = rule(fresh()); const id = data.transactions[0].id;
  const next = applyLedger(data, { type: 'resolve', id, decision: 'confirm', amount: 12000 }, date);
  assert.equal(next.transactions[0].status, 'confirmed'); assert.equal(next.transactions[0].automatic, false); assert.equal(next.transactions[0].amount, 12000);
  assert.equal(next.rules[0].amount, 10000); assert.equal(generalBalance(next), 988000);
  const tomorrow = reconcile(next, '2026-11-17'); assert.equal(tomorrow.transactions.find(t => t.date === '2026-11-17').amount, 10000);
});
test('cancellation survives automatic approval and reopening without creating a replacement', () => {
  let data = rule(fresh()); const id = data.transactions[0].id;
  data = applyLedger(data, { type: 'resolve', id, decision: 'cancel' }, date);
  data = reconcile(data, '2026-11-25');
  assert.equal(data.transactions.find(t => t.id === id).status, 'cancelled'); assert.equal(data.transactions.filter(t => t.id === id).length, 1);
  assert.equal(monthTotal(data, 'expense', '2026-11'), 90000);
});
test('changing a habitual amount only affects later occurrences, including after missed days', () => {
  let data = rule(fresh());
  data = applyLedger(data, { type: 'edit-rule', id: 'ice', name: 'Helado', amount: 15000, category: 'Ocio' }, '2026-11-18');
  const next = reconcile(data, '2026-11-19');
  for (const day of [16, 17, 18]) assert.equal(next.transactions.find(t => t.date === `2026-11-${day}`).amount, 10000);
  assert.equal(next.transactions.find(t => t.date === '2026-11-19').amount, 15000);
});
test('gross salary and separately entered tax post on payday exactly once', () => {
  let data = rule(fresh(0), { id: 'salary', name: 'Sueldo', amount: 5000000, category: 'Salario', kind: 'income', frequency: 'monthly', day: 20 });
  data = rule(data, { id: 'tax', name: 'Impuesto', amount: 500000, category: 'Impuestos', frequency: 'monthly', day: 20 });
  assert.equal(data.transactions.length, 0);
  data = reconcile(data, '2026-11-20');
  assert.equal(generalBalance(data), 4500000); assert.equal(monthTotal(data, 'income', '2026-11'), 5000000); assert.equal(monthTotal(data, 'expense', '2026-11'), 500000);
  assert.equal(data.transactions.length, 2); assert.strictEqual(reconcile(data, '2026-11-20'), data);
});
test('missed months are reconciled and monthly day 31 uses the last day in short months', () => {
  let data = applyLedger(emptyLedger(), { type: 'setup', initial: 0, currency: 'DOP' }, '2026-01-01');
  data = applyLedger(data, { type: 'rule', value: { id: 'pay', name: 'Sueldo', kind: 'income', amount: 10000, category: 'Salario', frequency: 'monthly', day: 31, start: '2026-01-01', active: true } }, '2026-01-01');
  data = reconcile(data, '2026-03-31'); assert.deepEqual(data.transactions.map(t => t.date), ['2026-01-31', '2026-02-28', '2026-03-31']); assert.equal(generalBalance(data), 30000);
});
test('paused rules skip dates; resuming does not backfill the paused interval', () => {
  let data = rule(fresh());
  data = applyLedger(data, { type: 'toggle-rule', id: 'ice' }, date);
  data = applyLedger(data, { type: 'toggle-rule', id: 'ice' }, '2026-11-20');
  data = reconcile(data, '2026-11-21');
  assert.deepEqual(data.transactions.map(t => t.date), [date, '2026-11-21']);
});
test('calendar arithmetic crosses month boundaries and rejects invalid dates', () => {
  assert.equal(dayNumber('2026-12-02') - dayNumber('2026-11-29'), 3);
  assert.throws(() => dayNumber('2026-02-30'));
  assert.throws(() => dayNumber('invalid'));
});
test('old separate balances merge without changing the total and preserve legacy commitments', () => {
  const old = demoData(); const next = migrateLedger(old);
  assert.equal(generalBalance(next), oldBalance(old)); assert.equal(next.accounts, undefined); assert.deepEqual(next.legacyBills, old.bills); assert.deepEqual(next.goals, old.goals);
});

test('automatic approval across a month boundary belongs to the original reporting month', () => {
  let data = applyLedger(emptyLedger(), { type: 'setup', initial: 100000, currency: 'DOP' }, '2026-11-29');
  data = applyLedger(data, { type: 'rule', value: { id: 'x', name: 'Gasto', amount: 100, kind: 'expense', category: 'Otros', frequency: 'daily', day: 29, start: '2026-11-29', active: true } }, '2026-11-29');
  data = reconcile(data, '2026-12-02');
  assert.equal(monthTotal(data, 'expense', '2026-11'), 200); assert.equal(monthTotal(data, 'expense', '2026-12'), 200);
});

test('chosen weekdays generate only Monday and Wednesday for expenses and incomes, without duplicates', () => {
  for (const kind of ['expense', 'income']) {
    let data = rule(fresh(), { kind, category: kind === 'income' ? 'Salario' : 'Ocio', frequency: 'weekly', weekDays: [1, 3] });
    data = reconcile(data, '2026-11-30');
    assert.deepEqual(data.transactions.map(t => t.date), ['2026-11-16', '2026-11-18', '2026-11-23', '2026-11-25', '2026-11-30']);
    assert.ok(data.transactions.every(t => t.status === 'confirmed' && t.automatic));
    assert.strictEqual(reconcile(data, '2026-11-30'), data);
  }
});
test('every two weeks respects calendar weeks, including starts midweek and month boundaries', () => {
  const start = '2026-11-18';
  let data = applyLedger(fresh(), { type: 'rule', value: { id: 'r', name: 'Trabajo', amount: 100, kind: 'income', category: 'Salario', frequency: 'weekly', weekDays: [1, 3], interval: 2, start, day: 18, active: true } }, start);
  data = reconcile(data, '2026-12-03');
  assert.deepEqual(data.transactions.map(t => t.date), ['2026-11-18', '2026-11-30', '2026-12-02']);
});
test('changing selected days and interval preserves recorded occurrences and changes only future ones', () => {
  let data = rule(fresh(), { frequency: 'weekly', weekDays: [1, 3] });
  data = applyLedger(data, { type: 'edit-rule', id: 'ice', name: 'Helado', amount: 15000, category: 'Ocio', frequency: 'weekly', weekDays: [5], interval: 1 }, '2026-11-18');
  data = reconcile(data, '2026-11-27');
  assert.deepEqual(data.transactions.map(t => [t.date, t.amount]), [['2026-11-16', 10000], ['2026-11-18', 10000], ['2026-11-20', 15000], ['2026-11-27', 15000]]);
});
test('daily and monthly intervals cross months and retain short-month clamping', () => {
  let daily = rule(fresh(), { interval: 3 }); daily = reconcile(daily, '2026-12-01');
  assert.deepEqual(daily.transactions.map(t => t.date), ['2026-11-16', '2026-11-19', '2026-11-22', '2026-11-25', '2026-11-28', '2026-12-01']);
  const start = '2026-01-31';
  let monthly = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'r', name: 'Pago', amount: 100, kind: 'income', category: 'Salario', frequency: 'monthly', interval: 1, day: 31, start, active: true } }, start);
  monthly = applyLedger(monthly, { type: 'edit-rule', id: 'r', name: 'Pago', amount: 100, category: 'Salario', interval: 2 }, start);
  monthly = reconcile(monthly, '2026-09-30');
  assert.deepEqual(monthly.transactions.map(t => t.date), ['2026-01-31', '2026-03-31', '2026-05-31', '2026-07-31', '2026-09-30']);
});
test('weekly selection and intervals are validated for creation and editing', () => {
  for (const options of [{ weekDays: [] }, { weekDays: [7] }, { weekDays: [-1] }, { interval: 0 }, { interval: 1.5 }, { interval: 53 }]) {
    assert.throws(() => rule(fresh(), { frequency: 'weekly', weekDays: [1, 3], ...options }));
  }
  const data = rule(fresh(), { frequency: 'weekly', weekDays: [1, 3] });
  assert.throws(() => applyLedger(data, { type: 'edit-rule', id: 'ice', name: 'Helado', amount: 100, category: 'Ocio', weekDays: [] }, date));
});
test('existing weekday schedules continue to work without migration or data loss', () => {
  let data = rule(fresh(), { frequency: 'weekdays' }); data = reconcile(data, '2026-11-23');
  assert.deepEqual(data.transactions.map(t => t.date), ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23']);
});

test('semimonthly expenses, salary and taxes occur on the 15th and 30th, never every fourteen days', () => {
  for (const sample of [{ kind: 'expense', category: 'Ocio', categoryId: 'leisure', status: 'confirmed' }, { kind: 'income', category: 'Salario', categoryId: 'salary', status: 'confirmed' }, { kind: 'expense', category: 'Impuestos', categoryId: 'tax', status: 'confirmed' }]) {
    const start = '2026-11-01';
    let data = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'twice', name: sample.category, amount: 10000, kind: sample.kind, category: sample.category, categoryId: sample.categoryId, frequency: 'semimonthly', start, day: 1, active: true } }, start);
    assert.equal(nextRuleDate(data.rules[0], start, data.transactions), '2026-11-15');
    data = reconcile(data, '2026-11-15');
    assert.equal(data.transactions[0].status, sample.status);
    assert.equal(nextRuleDate(data.rules[0], '2026-11-15', data.transactions), '2026-11-30');
    data = reconcile(data, '2026-12-31');
    assert.deepEqual(data.transactions.map(t => t.scheduledDate), ['2026-11-15', '2026-11-30', '2026-12-15', '2026-12-30']);
    assert.strictEqual(reconcile(data, '2026-12-31'), data);
    assert.ok(data.transactions.every(t => t.status === 'confirmed' && t.automatic));
  }
});
test('semimonthly schedules use February 28 or 29 and preserve both occasions', () => {
  for (const [year, last] of [[2026, 28], [2028, 29]]) {
    const start = `${year}-02-01`;
    let data = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'feb', name: 'Pago', amount: 100, kind: 'income', category: 'Salario', frequency: 'semimonthly', start, day: 1, active: true } }, start);
    data = reconcile(data, `${year}-03-31`);
    assert.deepEqual(data.transactions.map(t => t.date), [`${year}-02-15`, `${year}-02-${last}`, `${year}-03-15`, `${year}-03-30`]);
  }
});
test('start dates gate monthly and semimonthly schedules without backfilling earlier occasions', () => {
  const created = '2026-11-01';
  for (const frequency of ['monthly', 'semimonthly']) {
    let data = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'future', name: 'Pago', amount: 100, kind: 'income', category: 'Salario', frequency, start: '2026-11-20', day: 20, active: true } }, created);
    assert.equal(data.transactions.length, 0);
    assert.equal(nextRuleDate(data.rules[0], created), frequency === 'monthly' ? '2026-11-20' : '2026-11-30');
    data = reconcile(data, '2026-12-30');
    assert.deepEqual(data.transactions.map(t => t.date), frequency === 'monthly' ? ['2026-11-20', '2026-12-20'] : ['2026-11-30', '2026-12-15', '2026-12-30']);
  }
});
test('correcting one semimonthly occasion preserves its cycle and later amounts after schedule edits', () => {
  const start = '2026-11-01';
  let data = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'semi', name: 'Ocio', amount: 10000, kind: 'expense', category: 'Ocio', categoryId: 'leisure', frequency: 'semimonthly', start, day: 1, active: true } }, start);
  data = reconcile(data, '2026-11-15'); const id = data.transactions[0].id;
  data = applyLedger(data, { type: 'edit-entry', id, amount: 12000, categoryId: 'leisure', date: '2026-10-31' }, '2026-11-16');
  assert.equal(nextRuleDate({ ...data.rules[0], through: undefined }, start, data.transactions), '2026-11-30');
  data = applyLedger(data, { type: 'edit-rule', id: 'semi', name: 'Ocio', category: 'Ocio', categoryId: 'leisure', amount: 15000, start: '2026-11-20' }, '2026-11-16');
  assert.equal(nextRuleDate(data.rules[0], '2026-11-16', data.transactions), '2026-11-30');
  data = reconcile(data, '2026-12-15');
  assert.deepEqual(data.transactions.map(t => [t.scheduledDate, t.amount]), [['2026-11-15', 12000], ['2026-11-30', 15000], ['2026-12-15', 15000]]);
  assert.equal(data.transactions[0].date, '2026-10-31'); assert.equal(data.transactions[0].status, 'confirmed');
});
test('a cancelled semimonthly occasion is not regenerated, including after changing start date', () => {
  const start = '2026-11-01';
  let data = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'semi', name: 'Ocio', amount: 100, kind: 'expense', category: 'Ocio', frequency: 'semimonthly', start, day: 1, active: true } }, start);
  data = reconcile(data, '2026-11-30'); const id = data.transactions[1].id;
  data = applyLedger(data, { type: 'resolve', id, decision: 'cancel' }, '2026-11-30');
  data = applyLedger(data, { type: 'edit-rule', id: 'semi', name: 'Ocio', category: 'Ocio', amount: 200, start: '2026-11-30', day: 30 }, '2026-11-30');
  assert.equal(nextRuleDate(data.rules[0], '2026-11-30', data.transactions), '2026-12-15');
  data = reconcile(data, '2026-12-30');
  assert.equal(data.transactions.filter(t => t.id === id).length, 1); assert.equal(data.transactions.find(t => t.id === id).status, 'cancelled');
  assert.equal(data.transactions.length, 4);
});
test('semimonthly intervals cannot silently turn 15 and 30 into a different cadence', () => {
  assert.throws(() => rule(fresh(), { frequency: 'semimonthly', interval: 2 }));
});

test('two monthly days are chosen by the user and start date excludes earlier payments', () => {
  for (const kind of ['expense', 'income']) {
    let data = rule(fresh(), { kind, category: kind === 'income' ? 'Salario' : 'Ocio', frequency: 'semimonthly', monthDays: [10, 25] });
    assert.equal(data.transactions.length, 0);
    assert.equal(nextRuleDate(data.rules[0], date, data.transactions), '2026-11-25');
    data = reconcile(data, '2026-12-25');
    assert.deepEqual(data.transactions.map(e => e.date), ['2026-11-25', '2026-12-10', '2026-12-25']);
    assert.deepEqual(data.transactions.map(e => e.scheduleSlot), [1, 0, 1]);
    assert.ok(data.transactions.every(t => t.status === 'confirmed' && t.automatic));
    assert.strictEqual(reconcile(data, '2026-12-25'), data);
  }
});
test('two chosen days can be in the same half of the month', () => {
  const start = '2026-11-01';
  let data = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'r', name: 'Salario', kind: 'income', category: 'Salario', amount: 10000, frequency: 'semimonthly', monthDays: [5, 10], day: 1, start, active: true } }, start);
  data = reconcile(data, '2026-12-10');
  assert.deepEqual(data.transactions.map(e => e.date), ['2026-11-05', '2026-11-10', '2026-12-05', '2026-12-10']);
  assert.equal(generalBalance(data), 40000);
});
test('changing both monthly days preserves the paid first cycle and changes only later cycles', () => {
  const start = '2026-11-01';
  let data = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'r', name: 'Salario', kind: 'income', category: 'Salario', amount: 10000, frequency: 'semimonthly', monthDays: [10, 25], day: 1, start, active: true } }, start);
  data = reconcile(data, '2026-11-10');
  const firstId = data.transactions[0].id;
  data = applyLedger(data, { type: 'edit-rule', id: 'r', name: 'Salario', category: 'Salario', amount: 12000, monthDays: [20, 28], start: '2026-11-12' }, '2026-11-12');
  data = reconcile(data, '2026-12-28');
  assert.deepEqual(data.transactions.map(e => [e.date, e.amount]), [['2026-11-10', 10000], ['2026-11-28', 12000], ['2026-12-20', 12000], ['2026-12-28', 12000]]);
  assert.equal(data.transactions[0].id, firstId);
});
test('short months keep both selected payment cycles even if they fall on the same day', () => {
  for (const [year, last] of [[2026, '28'], [2028, '29']]) {
    const start = `${year}-02-01`;
    let data = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'r', name: 'Salario', kind: 'income', category: 'Salario', amount: 10000, frequency: 'semimonthly', monthDays: [30, 31], day: 1, start, active: true } }, start);
    data = reconcile(data, `${year}-03-31`);
    assert.deepEqual(data.transactions.map(e => e.date), [`${year}-02-${last}`, `${year}-02-${last}`, `${year}-03-30`, `${year}-03-31`]);
    assert.equal(new Set(data.transactions.map(e => e.id)).size, 4); assert.equal(generalBalance(data), 40000);
  }
});
test('legacy 15/30 occurrences upgrade with cycle identity, preserving original IDs and amounts', () => {
  const r = { id: 'old', name: 'Salario', amount: 10000, kind: 'income', category: 'Salario', frequency: 'semimonthly', start: '2026-11-01', day: 1, active: true, through: '2026-11-30' };
  const transactions = ['2026-11-15', '2026-11-30'].map(date => ({ id: `recurring:old:${date}`, title: 'Salario', amount: 10000, kind: 'income', category: 'Salario', date, ruleId: 'old', status: 'confirmed' }));
  let data = reconcile({ ...emptyLedger(), rules: [r], transactions }, '2026-11-30');
  assert.deepEqual(data.transactions.map(e => e.id), transactions.map(e => e.id));
  assert.deepEqual(data.transactions.map(e => e.scheduleSlot), [0, 1]);
  data = applyLedger(data, { type: 'edit-rule', id: 'old', name: 'Salario', amount: 10000, category: 'Salario', monthDays: [10, 25] }, '2026-11-30');
  data = reconcile(data, '2026-12-25');
  assert.deepEqual(data.transactions.map(e => e.date), ['2026-11-15', '2026-11-30', '2026-12-10', '2026-12-25']);
});
test('correcting and cancelling one chosen monthly occurrence never regenerates its cycle', () => {
  const start = '2026-11-01';
  let data = applyLedger(emptyLedger(), { type: 'rule', value: { id: 'r', name: 'Salario', kind: 'income', category: 'Salario', categoryId: 'salary', amount: 10000, frequency: 'semimonthly', monthDays: [5, 10], day: 1, start, active: true } }, start);
  data = reconcile(data, '2026-11-10'); const first = data.transactions[0]; const second = data.transactions[1];
  data = applyLedger(data, { type: 'edit-entry', id: first.id, amount: 8000, date: '2026-10-31', categoryId: 'salary' }, '2026-11-10');
  data = applyLedger(data, { type: 'resolve', id: second.id, decision: 'cancel' }, '2026-11-10');
  data = applyLedger(data, { type: 'edit-rule', id: 'r', name: 'Salario', amount: 12000, category: 'Salario', categoryId: 'salary', monthDays: [20, 25] }, '2026-11-10');
  data = reconcile(data, '2026-11-30');
  assert.equal(data.transactions.length, 2); assert.equal(data.transactions[0].scheduledDate, '2026-11-05'); assert.equal(data.transactions[1].status, 'cancelled');
  assert.equal(nextRuleDate(data.rules[0], '2026-11-30', data.transactions), '2026-12-20');
});
test('two monthly days must be distinct integers in the calendar range', () => {
  for (const monthDays of [[], [10], [10, 25, 30], [10, 10], [0, 25], [10, 32], [10.5, 25]]) assert.throws(() => rule(fresh(), { frequency: 'semimonthly', monthDays }));
});

test('weekly selection supports Monday, Wednesday and Sunday without an interval field', () => {
  let data = rule(fresh(), { frequency: 'weekly', interval: 1, weekDays: [1, 3, 0] });
  data = reconcile(data, '2026-11-23');
  assert.deepEqual(data.transactions.map(e => e.date), ['2026-11-16', '2026-11-18', '2026-11-22', '2026-11-23']);
});
