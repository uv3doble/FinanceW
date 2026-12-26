import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLedger, categoryFor, emptyLedger, generalBalance, listCategories, normalizeLedger, reconcile } from '../src/domain/ledger.ts';
import { categoryBreakdown } from '../src/domain/reporting.ts';
const today = '2026-11-17';
const fresh = () => applyLedger(emptyLedger(), { type: 'setup', initial: 100000, currency: 'DOP' }, today);
const expense = (id, categoryId = 'food') => ({ id, title: 'Alimentación', category: 'Alimentación', categoryId, kind: 'expense', amount: 1500, date: today, status: 'confirmed' });
const rule = (id, categoryId = 'tax') => ({ id, name: 'Impuestos', category: 'Impuestos', categoryId, kind: 'expense', amount: 2000, start: today, day: 17, frequency: 'daily', active: true });

test('deleting a default category hides it and survives serialization and reconciliation', () => {
  const before = fresh(); const next = applyLedger(before, { type: 'delete-category', id: 'food' }, today);
  assert.ok(!listCategories(next).some(category => category.id === 'food'));
  assert.equal(listCategories(before).find(category => category.id === 'food').archived, undefined);
  const restored = reconcile(JSON.parse(JSON.stringify(next)), today);
  assert.ok(!listCategories(restored).some(category => category.id === 'food'));
  assert.strictEqual(normalizeLedger(restored), restored);
  assert.deepEqual(applyLedger(restored, { type: 'delete-category', id: 'food' }, today), restored);
});
test('deletion preserves transaction identity, totals, historical labels, icons and report groups', () => {
  const before = applyLedger(fresh(), { type: 'entry', value: expense('lunch') }, today);
  const category = categoryFor(before, before.transactions[0]);
  const next = applyLedger(before, { type: 'delete-category', id: 'food' }, today);
  assert.deepEqual(next.transactions, before.transactions); assert.equal(generalBalance(next), generalBalance(before));
  assert.deepEqual(categoryFor(next, next.transactions[0]), { ...category, archived: true });
  assert.equal(categoryBreakdown(next, next.transactions, 'expense')[0].category.id, 'food');
});
test('deletion preserves scheduled tax behavior and does not pause or duplicate rules', () => {
  const before = applyLedger(fresh(), { type: 'rule', value: rule('tax-rule') }, today);
  const deleted = applyLedger(before, { type: 'delete-category', id: 'tax' }, today);
  assert.deepEqual(deleted.rules, before.rules); assert.deepEqual(deleted.transactions, before.transactions);
  const next = reconcile(deleted, '2026-11-18');
  assert.equal(next.transactions.length, 2); assert.ok(next.transactions.every(entry => entry.status === 'confirmed' && entry.automatic));
  assert.equal(categoryFor(next, next.rules[0]).role, 'tax');
});
test('historical entries and rules can still be edited with their deleted category', () => {
  let data = applyLedger(fresh(), { type: 'entry', value: expense('lunch') }, today);
  data = applyLedger(data, { type: 'rule', value: rule('tax-rule') }, today);
  data = applyLedger(data, { type: 'delete-category', id: 'food' }, today);
  data = applyLedger(data, { type: 'delete-category', id: 'tax' }, today);
  data = applyLedger(data, { type: 'edit-entry', id: 'lunch', amount: 1700, date: today, categoryId: 'food' }, today);
  data = applyLedger(data, { type: 'edit-rule', id: 'tax-rule', amount: 2100, name: 'Impuestos', category: 'Impuestos', categoryId: 'tax' }, today);
  assert.equal(data.transactions.find(entry => entry.id === 'lunch').amount, 1700); assert.equal(data.rules[0].amount, 2100);
});
test('deleted categories cannot be selected for new records or other existing records', () => {
  let data = applyLedger(fresh(), { type: 'entry', value: expense('lunch') }, today);
  data = applyLedger(data, { type: 'delete-category', id: 'tax' }, today);
  assert.throws(() => applyLedger(data, { type: 'entry', value: { ...expense('new'), categoryId: 'tax', category: 'Impuestos' } }, today), /categoría válida/);
  assert.throws(() => applyLedger(data, { type: 'rule', value: rule('new-rule') }, today), /categoría válida/);
  assert.throws(() => applyLedger(data, { type: 'edit-entry', id: 'lunch', amount: 1500, date: today, categoryId: 'tax' }, today), /categoría válida/);
});
test('adding or editing another category does not lose deleted history or reactivate it', () => {
  let data = applyLedger(fresh(), { type: 'delete-category', id: 'food' }, today);
  data = applyLedger(data, { type: 'add-category', value: { id: 'new-food', name: 'Alimentación', kind: 'expense', color: '#123456', icon: 'restaurant-outline', archived: true } }, today);
  data = applyLedger(data, { type: 'edit-category', id: 'new-food', name: 'Comidas', color: '#123456', icon: 'restaurant-outline' }, today);
  assert.ok(!listCategories(data).some(category => category.id === 'food')); assert.equal(listCategories(data, true).find(category => category.id === 'food').archived, true);
  assert.equal(listCategories(data).find(category => category.id === 'new-food').name, 'Comidas');
  assert.throws(() => applyLedger(data, { type: 'add-category', value: { id: 'food', name: 'Nueva', kind: 'expense', color: '#123456', icon: 'restaurant-outline' } }, today), /ya existe/);
});
test('income categories and an entirely empty category list support deletion', () => {
  let data = fresh(); for (const category of listCategories(data)) data = applyLedger(data, { type: 'delete-category', id: category.id }, today);
  assert.deepEqual(listCategories(data), []); assert.deepEqual(listCategories(reconcile(JSON.parse(JSON.stringify(data)), today)), []);
  assert.throws(() => applyLedger(data, { type: 'delete-category', id: 'missing' }, today), /No se encontró/);
});
