import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { prepare, records } from '../src/chat/actions.ts';
import { responseEvents } from '../src/chat/messages.ts';
import { applyLedger, emptyLedger, generalBalance, localDate } from '../src/domain/ledger.ts';

const base = { ...emptyLedger(), onboarded: true, initial: 200000 };
const expense = { type: 'entry', kind: 'expense', amount: 1500, date: '2025-01-01', note: 'Café', category: 'food' };
const apply = plan => plan.changes.reduce((data, change) => applyLedger(data, change), plan.base);

test('imports and edits are staged without writing and cancellation removes the balance impact', () => {
  const plan = prepare(base, [expense, { type: 'entry', kind: 'income', amount: 3500 }], 'es', randomUUID);
  assert.equal(plan.details.length, 2);
  assert.equal(base.transactions.length, 0);
  const imported = apply(plan);
  assert.equal(generalBalance(imported), 202000);
  const result = records(imported, { collection: 'transactions', query: 'cafe', from: '2025-01-01', to: '2025-12-31' });
  assert.equal(result.totals.expense, 1500);
  assert.equal(result.count, 1);
  const { id } = result.items[0];
  const edited = apply(prepare(imported, [{ type: 'edit-entry', id, amount: 2300, category: 'Transporte' }], 'es', randomUUID));
  assert.equal(edited.transactions[0].categoryId, 'transport');
  assert.equal(edited.transactions[0].note, 'Café');
  assert.equal(generalBalance(apply(prepare(edited, [{ type: 'cancel-entry', id }], 'es', randomUUID))), 203500);
});

test('invalid rows, arbitrary actions and unknown IDs reject the whole batch', () => {
  for (const change of [{ type: 'reset' }, { type: 'delete-goal', id: 'unknown' }, { ...expense, amount: -1 },
    { ...expense, date: '2025-02-29' }, { ...expense, category: 'salary' }, { ...expense, amount: 1.2 }]) {
    assert.throws(() => prepare(base, [expense, change], 'es', randomUUID));
    assert.equal(base.transactions.length, 0);
  }
});

test('schedule and savings changes use the same ledger rules as forms', () => {
  const saved = apply(prepare(base, [
    { type: 'add-category', kind: 'expense', name: 'Suscripciones' },
    { type: 'rule', name: 'Lectura', kind: 'expense', amount: 3000, category: 'Suscripciones', frequency: 'monthly', start: localDate() },
    { type: 'goal', name: 'Viaje', target: 50000 },
  ], 'es', randomUUID));
  assert.equal(saved.transactions.length, 1);
  const goal = saved.goals[0].id;
  const rule = saved.rules[0].id;
  const next = apply(prepare(saved, [
    { type: 'edit-rule', id: rule, amount: 5500 }, { type: 'pause-rule', id: rule },
    { type: 'contribute', id: goal, amount: 12000 }, { type: 'withdraw-goal', id: goal, amount: 2000 },
  ], 'es', randomUUID));
  assert.equal(next.rules[0].active, false);
  assert.equal(next.rules[0].amount, 5500);
  assert.equal(next.transactions[0].amount, 3000);
  assert.equal(next.goals[0].saved, 10000);
  assert.equal(records(next, { collection: 'savings' }).count, 2);
  assert.throws(() => prepare(next, [{ type: 'withdraw-goal', id: goal, amount: 12000 }], 'es', randomUUID));
});

test('tool-only responses need a completed stream before they can be used', () => {
  const item = { type: 'function_call', call_id: 'id', name: 'prepare', arguments: JSON.stringify({ changes: [expense] }) };
  const chunk = 'data: ' + JSON.stringify({ type: 'response.output_item.done', item }) + '\n';
  const stream = responseEvents();
  assert.equal(stream(chunk).complete, false);
  assert.throws(() => responseEvents()(chunk, true));
  const result = stream('data: ' + JSON.stringify({ type: 'response.completed', response: { output: [item] } }) + '\n', true);
  assert.deepEqual(result.calls, [item]);
  assert.equal(result.complete, true);
});
