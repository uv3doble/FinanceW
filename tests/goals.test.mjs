import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLedger, emptyLedger, generalBalance, reconcile, reserved } from '../src/domain/ledger.ts';
import { goalDeadline, goalHistory, goalProgress, goalSummary } from '../src/domain/goals.ts';
import { totals } from '../src/domain/reporting.ts';

const today = '2026-11-17';
const fresh = (initial = 100000) => applyLedger(emptyLedger(), { type: 'setup', initial, currency: 'DOP' }, today);
const create = (data, extra = {}) => applyLedger(data, { type: 'goal', value: { id: 'g1', name: 'Emergencia', target: 60000, saved: 0, color: '#66758B', ...extra } }, today);
const deposit = (data, amount = 10000, extra = {}) => applyLedger(data, { type: 'contribute', id: 'g1', amount, operationId: 'deposit-1', ...extra }, today);
const withdraw = (data, amount = 5000, extra = {}) => applyLedger(data, { type: 'withdraw-goal', id: 'g1', amount, operationId: 'withdraw-1', ...extra }, today);

test('creating a goal reserves nothing and ignores injected savings/history', () => {
  const data = create(fresh(), { name: '  Emergencia  ', saved: 99999, history: [{ id: 'fake', date: today, amount: 99999 }], deadline: '2026-12-31' });
  assert.equal(data.goals[0].name, 'Emergencia'); assert.equal(data.goals[0].saved, 0); assert.deepEqual(data.goals[0].history, []);
  assert.equal(data.goals[0].icon, 'flag-outline'); assert.equal(reserved(data), 0); assert.equal(generalBalance(data), 100000); assert.deepEqual(data.transactions, []);
});
test('contributions reserve existing money without recording expense or changing total balance', () => {
  const data = deposit(create(fresh()));
  assert.equal(data.goals[0].saved, 10000); assert.equal(generalBalance(data), 100000); assert.equal(reserved(data), 10000);
  assert.deepEqual(goalSummary(data), { saved: 10000, available: 90000, uncovered: 0, completed: 0 });
  assert.deepEqual(totals(data.transactions), { income: 0, expense: 0, net: 0 });
  assert.deepEqual(data.goals[0].history, [{ id: 'deposit-1', date: today, amount: 10000 }]);
});
test('all goals share the available balance and cannot reserve money twice', () => {
  let data = create(create(fresh(20000)), { id: 'g2' }); data = deposit(data, 15000);
  assert.throws(() => deposit(data, 6000, { id: 'g2', operationId: 'g2-deposit' }), /saldo disponible/);
  data = deposit(data, 5000, { id: 'g2', operationId: 'g2-deposit' }); assert.equal(reserved(data), 20000); assert.equal(goalSummary(data).available, 0);
});
test('invalid goal metadata, duplicate identifiers and nonexistent deadlines are rejected', () => {
  const data = create(fresh()); assert.throws(() => create(data), /ya existe/);
  for (const extra of [{ name: '' }, { name: 'a'.repeat(61) }, { target: 0 }, { target: 1.5 }, { target: -100 }, { target: Number.MAX_SAFE_INTEGER }, { color: 'red' }, { icon: 'flag' }, { deadline: '2026-02-30' }, { deadline: '2026-11-16' }, { id: '' }]) assert.throws(() => create(fresh(), extra));
});
test('goal funding validates exact positive cents, target capacity and missing goals', () => {
  const data = create(fresh());
  for (const amount of [0, -1, 1.5, Number.NaN, 60001, Number.MAX_SAFE_INTEGER]) assert.throws(() => deposit(data, amount));
  assert.throws(() => deposit(data, 100, { id: 'missing' }), /No se encontró/);
});
test('withdrawals return money to available without recording income', () => {
  const funded = deposit(create(fresh()), 20000); const data = withdraw(funded, 5000);
  assert.equal(data.goals[0].saved, 15000); assert.equal(goalSummary(data).available, 85000); assert.equal(generalBalance(data), generalBalance(funded));
  assert.deepEqual(data.transactions, []); assert.deepEqual(data.goals[0].history[1], { id: 'withdraw-1', date: today, amount: -5000 });
  assert.throws(() => withdraw(data, 15001, { operationId: 'too-much' }), /No puedes retirar/);
  for (const amount of [0, -1, 1.5]) assert.throws(() => withdraw(data, amount, { operationId: 'bad' }));
});
test('retries of the same contribution or withdrawal never duplicate savings or history', () => {
  const funded = deposit(create(fresh()), 60000); const again = deposit(funded, 60000);
  assert.equal(again, funded); assert.equal(again.goals[0].history.length, 1);
  const released = withdraw(funded, 10000); assert.equal(withdraw(released, 10000), released); assert.equal(deposit(released, 60000), released);
  assert.throws(() => deposit(released, 5000), /ya existe/);
  assert.throws(() => withdraw(released, 1000, { operationId: 'deposit-1' }), /ya existe/);
  const two = create(released, { id: 'g2' }); assert.throws(() => deposit(two, 1000, { id: 'g2' }), /ya existe/);
});
test('legacy contributions without operation identifiers remain independent', () => {
  const data = deposit(deposit(create(fresh()), 1000, { operationId: undefined }), 1000, { operationId: undefined });
  assert.equal(data.goals[0].saved, 2000); assert.notEqual(data.goals[0].history[0].id, data.goals[0].history[1].id);
});
test('editing metadata preserves savings/history and rejects a target below savings', () => {
  const data = deposit(create(fresh())); const action = { type: 'edit-goal', id: 'g1', name: '  Viaje  ', target: 80000, color: '#9A7661', icon: 'airplane-outline', deadline: '2027-02-01' };
  const edited = applyLedger(data, action, today); assert.equal(edited.goals[0].name, 'Viaje'); assert.equal(edited.goals[0].saved, 10000); assert.equal(edited.goals[0].history, data.goals[0].history); assert.equal(edited.transactions, data.transactions);
  assert.throws(() => applyLedger(data, { ...action, target: 9999 }, today), /menor que lo apartado/);
  assert.throws(() => applyLedger(data, { ...action, id: 'missing' }, today), /No se encontró/);
  const cleared = applyLedger(edited, { ...action, deadline: undefined }, today); assert.equal(cleared.goals[0].deadline, undefined);
});
test('deleting a goal releases its reservation while preserving financial movements', () => {
  const data = deposit(create(fresh())); const removed = applyLedger(data, { type: 'delete-goal', id: 'g1' }, today);
  assert.equal(removed.goals.length, 0); assert.equal(reserved(removed), 0); assert.equal(goalSummary(removed).available, 100000); assert.equal(generalBalance(removed), generalBalance(data)); assert.equal(removed.transactions, data.transactions);
  assert.throws(() => applyLedger(removed, { type: 'delete-goal', id: 'g1' }, today), /No se encontró/);
});
test('completion and reopening after withdrawal follow real savings, with clamped progress', () => {
  const data = deposit(create(fresh()), 60000);
  assert.deepEqual(goalProgress(data.goals[0]), { remaining: 0, percent: 100, completed: true }); assert.equal(goalSummary(data).completed, 1);
  const next = withdraw(data, 15000); assert.deepEqual(goalProgress(next.goals[0]), { remaining: 15000, percent: 75, completed: false });
  assert.equal(goalProgress({ ...data.goals[0], saved: 90000 }).percent, 100);
});
test('real expenses can exhaust backing without silently rewriting reserved goals', () => {
  let data = deposit(create(fresh()), 60000);
  data = applyLedger(data, { type: 'entry', value: { id: 'spent', title: 'Compras', category: 'Compras', categoryId: 'shopping', kind: 'expense', amount: 70000, date: today, status: 'confirmed' } }, today);
  assert.deepEqual(goalSummary(data), { saved: 60000, available: 0, uncovered: 30000, completed: 1 }); assert.equal(data.goals[0].saved, 60000);
  assert.throws(() => deposit(create(data, { id: 'g2' }), 100, { id: 'g2', operationId: 'new' }), /saldo disponible/);
  const released = withdraw(data, 40000); assert.equal(goalSummary(released).available, 10000); assert.equal(goalSummary(released).uncovered, 0);
});
test('older goals retain prior savings without invented historical dates or movements', () => {
  const data = fresh(); data.goals = [{ id: 'g1', name: 'Vieja', target: 60000, saved: 20000, color: '#66758B' }];
  assert.equal(reconcile(data, today), data); const next = deposit(data, 5000);
  assert.equal(next.goals[0].saved, 25000); assert.equal(goalHistory(next.goals[0]).previous, 20000); assert.equal(goalHistory(next.goals[0]).events.length, 1); assert.equal(next.transactions.length, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(next)).goals, next.goals);
});
test('history keeps stored order intact and separates earlier savings from new operations', () => {
  const goal = withdraw(deposit(create(fresh()), 20000), 5000).goals[0]; const original = JSON.stringify(goal); const history = goalHistory(goal);
  assert.equal(history.previous, 0); assert.equal(history.events[0].amount, -5000); assert.equal(history.events[1].amount, 20000); assert.equal(JSON.stringify(goal), original);
});
test('target dates use calendar days, include today, and stop suggesting after expiry or completion', () => {
  const goal = create(fresh(), { deadline: '2026-11-19', target: 10000 }).goals[0];
  assert.deepEqual(goalDeadline(goal, today), { days: 2, overdue: false, daily: 3334 });
  assert.deepEqual(goalDeadline(goal, '2026-11-19'), { days: 0, overdue: false, daily: 10000 });
  assert.deepEqual(goalDeadline(goal, '2026-11-20'), { days: -1, overdue: true, daily: null });
  assert.deepEqual(goalDeadline({ ...goal, saved: 10000 }, '2026-11-20'), { days: -1, overdue: false, daily: null });
  assert.equal(goalDeadline({ ...goal, deadline: undefined }), null);
  assert.equal(goalDeadline({ ...goal, deadline: '2028-03-01' }, '2028-02-28').days, 2);
});

test('goal chart retains baseline and plots withdrawals downwards without inventing history', async () => {
  const { goalTimeline } = await import('../src/domain/goals.ts');
  const goal = { id: 'g', name: 'G', target: 10000, saved: 3500, color: '#123456', history: [{ id: '1', date: '2026-11-17', amount: 3000 }, { id: '2', date: '2026-11-18', amount: -500 }] };
  assert.deepEqual(goalTimeline(goal).map(point => point.amount), [1000, 4000, 3500]);
  assert.deepEqual(goalTimeline({ ...goal, history: undefined }), [{ date: null, amount: 3500 }]);
});
test('funding preview shows both sides of the reservation and checks available balance', async () => {
  const { goalFundingPreview } = await import('../src/domain/goals.ts');
  const data = { ...emptyLedger(), initial: 10000, goals: [{ id: 'g', name: 'G', target: 8000, saved: 2000, color: '#123456' }] };
  const goal = data.goals[0];
  assert.deepEqual(goalFundingPreview(data, goal, 3000, false), { valid: true, beforeAvailable: 8000, afterAvailable: 5000, beforeSaved: 2000, afterSaved: 5000 });
  assert.equal(goalFundingPreview(data, goal, 9000, false).valid, false);
  assert.equal(goalFundingPreview(data, goal, 3000, true).valid, false);
  assert.equal(goalFundingPreview(data, goal, 500, true).afterAvailable, 8500);
  assert.equal(goalFundingPreview(data, goal, 0, false).valid, false);
});
