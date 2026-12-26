import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLedger, emptyLedger, generalBalance, listCategories, normalizeLedger, reconcile, nextRuleDate } from '../src/domain/ledger.ts';
import { categoryBreakdown, categoryChanges, goalActivity, goalTotals, precedingRange, rangeFlow, scheduleAgenda, monthWeeks, percentChange, previousPeriod, queryEntries, reportMetrics, totals } from '../src/domain/reporting.ts';
const today='2026-11-16';
const fresh=()=>applyLedger(emptyLedger(),{type:'setup',initial:100000,currency:'DOP'},today);
function entry(data,overrides={}){return applyLedger(data,{type:'entry',value:{id:'e1',title:'Alimentación',category:'Alimentación',categoryId:'food',kind:'expense',amount:10000,date:today,status:'confirmed',...overrides}},today);}

test('editing a movement date moves it between monthly reports without changing the total balance',()=>{
  const data=entry(fresh());const next=applyLedger(data,{type:'edit-entry',id:'e1',amount:10000,date:'2026-10-20',categoryId:'food'},today);
  assert.equal(generalBalance(next),generalBalance(data));assert.equal(queryEntries(next,{month:'2026-11'}).length,0);assert.equal(totals(queryEntries(next,{month:'2026-10'})).expense,10000);
});
test('income dates can be edited and future actual movements are rejected',()=>{
  const data=entry(fresh(),{id:'salary',title:'Salario',kind:'income',category:'Salario',categoryId:'salary'});
  const next=applyLedger(data,{type:'edit-entry',id:'salary',amount:10000,date:'2026-10-31',categoryId:'salary'},today);
  assert.equal(totals(queryEntries(next,{month:'2026-10'})).income,10000);
  assert.throws(()=>applyLedger(data,{type:'edit-entry',id:'salary',amount:10000,date:'2026-11-17',categoryId:'salary'},today));
});
test('editing one scheduled occasion confirms it and preserves its identity and future schedule',()=>{
  let data=applyLedger(fresh(),{type:'rule',value:{id:'r',name:'Helado',kind:'expense',amount:10000,category:'Ocio',categoryId:'leisure',frequency:'daily',start:today,day:16,active:true}},today);
  const id=data.transactions[0].id;
  data=applyLedger(data,{type:'edit-entry',id,amount:12000,date:'2026-11-15',categoryId:'leisure',note:'Helado'},today);
  assert.equal(data.transactions[0].status,'confirmed');assert.equal(data.transactions[0].date,'2026-11-15');assert.equal(data.rules[0].amount,10000);
  data=reconcile(data,'2026-11-17');assert.equal(data.transactions.filter(t=>t.id===id).length,1);assert.equal(data.transactions.find(t=>t.date==='2026-11-17').amount,10000);
});
test('custom categories can be created, renamed and queried by stable identity',()=>{
  let data=applyLedger(fresh(),{type:'add-category',value:{id:'pet',name:'Mascotas',kind:'expense',icon:'paw-outline',color:'#176348'}},today);
  data=entry(data,{category:'Mascotas',categoryId:'pet',title:'Mascotas'});
  data=applyLedger(data,{type:'edit-category',id:'pet',name:'Mi perro',icon:'paw-outline',color:'#3D6FA2'},today);
  const found=queryEntries(data,{categoryId:'pet',search:'perro'});assert.equal(found.length,1);assert.equal(categoryBreakdown(data,found,'expense')[0].category.name,'Mi perro');
  assert.throws(()=>applyLedger(data,{type:'add-category',value:{id:'pet2',name:'mi PERRO',kind:'expense',icon:'paw-outline',color:'#176348'}},today));
});
test('renaming the tax category does not change automatic deduction behavior',()=>{
  let data=applyLedger(fresh(),{type:'edit-category',id:'tax',name:'Retenciones',icon:'calculator-outline',color:'#176348'},today);
  data=applyLedger(data,{type:'rule',value:{id:'tax1',name:'Retenciones',category:'Retenciones',categoryId:'tax',kind:'expense',amount:5000,frequency:'monthly',start:today,day:16,active:true}},today);
  assert.equal(data.transactions[0].status,'confirmed');assert.equal(generalBalance(data),95000);
});
test('search, period, category, type and status filters compose; pending and cancelled do not enter charts',()=>{
  let data=entry(fresh(),{note:'Almuerzo en el trabajo'});data=entry(data,{id:'e2',kind:'income',category:'Salario',categoryId:'salary',title:'Salario',amount:50000});
  data={...data,transactions:[...data.transactions,{...data.transactions[0],id:'p',status:'pending'},{...data.transactions[0],id:'c',status:'cancelled'}]};
  assert.equal(queryEntries(data,{month:'2026-11',kind:'expense',status:'confirmed',categoryId:'food',search:'alimentacion trabajo'}).length,1);
  assert.equal(queryEntries(data,{month:'2026-11',kind:'expense',status:'confirmed',categoryId:'food',search:'ALMUERZO'}).length,1);
  assert.equal(totals(data.transactions).expense,10000);assert.equal(categoryBreakdown(data,data.transactions,'expense')[0].amount,10000);
  const weeks=monthWeeks(data.transactions,'2026-11');assert.equal(weeks.reduce((n,w)=>n+w.expense,0),10000);assert.equal(weeks.reduce((n,w)=>n+w.income,0),50000);
});
test('existing records without category IDs are upgraded once without losing custom classifications',()=>{
  const data=entry(fresh(),{id:'old'});delete data.categories;delete data.transactions[0].categoryId;data.transactions[0].category='Personal';
  const next=normalizeLedger(data);assert.equal(next.transactions.length,1);assert.ok(listCategories(next).some(c=>c.name==='Personal'));assert.ok(next.transactions[0].categoryId);assert.strictEqual(normalizeLedger(next),next);
});
test('rescheduling a recurring salary affects only future occurrences',()=>{
  let data=applyLedger(fresh(),{type:'rule',value:{id:'salary',name:'Salario',kind:'income',category:'Salario',categoryId:'salary',amount:50000,frequency:'monthly',start:today,day:16,active:true}},today);
  data=applyLedger(data,{type:'edit-rule',id:'salary',name:'Salario',amount:50000,category:'Salario',categoryId:'salary',start:'2026-11-20',day:20,frequency:'monthly'},today);
  assert.equal(nextRuleDate(data.rules[0],today,data.transactions),'2026-12-20');
  data=reconcile(data,'2026-12-20');assert.deepEqual(data.transactions.map(t=>t.date),['2026-11-16','2026-12-20']);
});

test('category reports include real counts, percentages and averages, excluding unconfirmed entries', () => {
  let data = entry(fresh(), { amount: 10000 }); data = entry(data, { id: 'e2', amount: 20000 });
  data = entry(data, { id: 'e3', amount: 10000, category: 'Transporte', categoryId: 'transport' });
  data = { ...data, transactions: [...data.transactions, { ...data.transactions[0], id: 'pending', amount: 9999999, status: 'pending' }] };
  const groups = categoryBreakdown(data, data.transactions, 'expense');
  assert.deepEqual(groups.map(g => [g.category.id, g.amount, g.count, g.average, g.percent]), [['food', 30000, 2, 15000, 75], ['transport', 10000, 1, 10000, 25]]);
});
test('report averages use elapsed calendar days for current months and all days for past months', () => {
  const data = entry(fresh(), { amount: 16000 });
  const result = reportMetrics(data.transactions, '2026-11', today);
  assert.equal(result.dailyExpense, 1000); assert.equal(result.averageExpense, 16000); assert.equal(result.days, 16); assert.equal(result.largestExpense.id, 'e1');
  assert.equal(result.usedIncomePercent, null);
  const past = reportMetrics([{ ...data.transactions[0], date: '2026-10-10', amount: 31000 }], '2026-10', today);
  assert.equal(past.dailyExpense, 1000); assert.equal(past.days, 31);
});
test('month comparisons use matching filters and the same elapsed calendar cutoff', () => {
  let data = entry(fresh(), { id: 'oct1', date: '2026-10-10', amount: 10000 });
  data = entry(data, { id: 'oct2', date: '2026-10-20', amount: 99999 });
  data = entry(data, { id: 'oct3', date: '2026-10-12', categoryId: 'transport', category: 'Transporte', amount: 50000 });
  const result = previousPeriod(data, { month: '2026-11', kind: 'expense', categoryId: 'food' }, today);
  assert.equal(result.month, '2026-10'); assert.equal(result.days, 16); assert.deepEqual(result.entries.map(e => e.id), ['oct1']);
  assert.equal(totals(previousPeriod(data, { month: '2026-11', kind: 'expense', categoryId: 'food' }, '2026-12-01').entries).expense, 109999);
});
test('comparisons handle January, February, zero bases and losses without misleading percentages', () => {
  const data = emptyLedger();
  assert.equal(previousPeriod(data, { month: '2026-01' }, '2026-01-31').month, '2025-12');
  assert.equal(previousPeriod(data, { month: '2026-03' }, '2026-03-31').days, 28);
  assert.equal(percentChange(10000, 0), null); assert.equal(percentChange(0, 10000), -100); assert.equal(percentChange(15000, 10000), 50);
  let ledger = entry(fresh(), { amount: 15000 });
  ledger = entry(ledger, { id: 'income', kind: 'income', category: 'Salario', categoryId: 'salary', amount: 10000 });
  const result = reportMetrics(ledger.transactions, '2026-11', today);
  assert.equal(result.net, -5000); assert.equal(result.usedIncomePercent, 150);
});

test('category comparisons join stable identities, retain inactive categories and avoid percentages on zero bases', () => {
  const data = fresh();
  const make = (id, categoryId, category, amount, overrides = {}) => ({ id, categoryId, category, title: category, amount, kind: 'expense', status: 'confirmed', date: today, ...overrides });
  const current = [make('food-now', 'food', 'Alimentación', 15000), make('health-now', 'health', 'Salud', 7000), make('not-real', 'food', 'Alimentación', 9999999, { status: 'pending' })];
  const before = [make('food-before', 'food', 'Alimentación', 10000), make('transport-before', 'transport', 'Transporte', 3000), make('cancelled', 'health', 'Salud', 9999999, { status: 'cancelled' })];
  const result = categoryChanges(data, current, before, 'expense');
  assert.deepEqual(result.map(group => [group.category.id, group.amount, group.previousAmount, group.delta, group.changePercent, group.state]), [
    ['food', 15000, 10000, 5000, 50, 'continuing'],
    ['health', 7000, 0, 7000, null, 'new'],
    ['transport', 0, 3000, -3000, -100, 'inactive'],
  ]);
  assert.equal(result[2].count, 0); assert.equal(result[2].percent, 0);
  assert.ok(Math.abs(result.reduce((sum, group) => sum + group.percent, 0) - 100) < 1e-9);
});

test('category changes preserve income/expense isolation and renamed categories across filtered periods', () => {
  let data = entry(fresh(), { date: '2026-10-10', amount: 10000, note: 'Trabajo' });
  data = entry(data, { id: 'current', amount: 20000, note: 'Trabajo' });
  data = entry(data, { id: 'other-note', amount: 99000, note: 'Casa' });
  data = entry(data, { id: 'income', categoryId: 'salary', category: 'Salario', kind: 'income', amount: 80000 });
  data = applyLedger(data, { type: 'edit-category', id: 'food', name: 'Comidas', icon: 'restaurant-outline', color: '#176348' }, today);
  const query = { month: '2026-11', categoryId: 'food', search: 'trabajo', status: 'confirmed' };
  const groups = categoryChanges(data, queryEntries(data, query), previousPeriod(data, query, today).entries, 'expense');
  assert.equal(groups.length, 1); assert.equal(groups[0].category.name, 'Comidas'); assert.equal(groups[0].changePercent, 100); assert.equal(groups[0].amount, 20000);
  assert.deepEqual(categoryChanges(data, queryEntries(data, query), [], 'income'), []);
});

test('median expense describes a typical observation without outlier distortion or mutating stored order', () => {
  const make = (id, amount, overrides = {}) => ({ id, amount, kind: 'expense', category: 'Alimentación', title: 'Alimentación', date: today, status: 'confirmed', ...overrides });
  const entries = [make('large', 1000000), make('a', 1000), make('b', 2000), make('pending', 9999999, { status: 'pending' }), make('cancelled', 9999999, { status: 'cancelled' }), make('income', 9999999, { kind: 'income' }), make('prior', 9999999, { date: '2026-10-15' })];
  const order = entries.map(entry => entry.id); const metrics = reportMetrics(entries, '2026-11', today);
  assert.equal(metrics.medianExpense, 2000); assert.equal(metrics.averageExpense, 334333); assert.equal(metrics.expenseCount, 3);
  assert.deepEqual(entries.map(entry => entry.id), order);
  assert.equal(reportMetrics([make('a', 100), make('b', 101)], '2026-11', today).medianExpense, 101);
  assert.equal(reportMetrics([], '2026-11', today).medianExpense, null);
});

test('a category with prior records and no current records retains an observed zero and a valid decrease', () => {
  const data = fresh(); const previous = [{ id: 'p', title: 'Alimentación', category: 'Alimentación', categoryId: 'food', kind: 'expense', status: 'confirmed', amount: 10000, date: '2026-10-10' }];
  const result = categoryChanges(data, [], previous, 'expense');
  assert.equal(result.length, 1); assert.equal(result[0].state, 'inactive'); assert.equal(result[0].changePercent, -100);
  assert.equal(result[0].amount, 0); assert.equal(result[0].percent, 0); assert.equal(result[0].previousAmount, 10000);
});

test('custom ranges include both dates, filter the previous window and use elapsed days', () => {
  let data = entry(fresh(), { id: 'outside', date: '2026-01-28' });
  data = entry(data, { id: 'previous', date: '2026-01-29', amount: 300 });
  data = entry(data, { id: 'first', date: '2026-01-31', amount: 400 });
  data = entry(data, { id: 'last', date: '2026-02-01', amount: 600 });
  data = entry(data, { id: 'other', date: '2026-01-30', category: 'Ocio', categoryId: 'leisure' });
  data = entry(data, { id: 'later', date: '2026-02-02' });
  const range = { from: '2026-01-31', to: '2026-02-01' };
  const query = { month: '2026-11', range, categoryId: 'food' };
  assert.deepEqual(queryEntries(data, query).map(item => item.id), ['last', 'first']);
  const metrics = reportMetrics(data.transactions, range, today);
  assert.deepEqual([metrics.days, metrics.dailyExpense, metrics.expense], [2, 500, 1000]);
  const previous = previousPeriod(data, query, today);
  assert.deepEqual(previous.range, { from: '2026-01-29', to: '2026-01-30' });
  assert.deepEqual(previous.entries.map(item => item.id), ['previous']);
  assert.equal(reportMetrics(data.transactions, { from: range.from, to: range.from }).days, 1);
  assert.throws(() => precedingRange({ from: range.to, to: range.from }));
});

test('annual and partial flows retain empty months, leap days and exact totals', () => {
  const range = { from: '2024-01-01', to: '2024-12-31' };
  const data = entry(fresh(), { date: '2024-02-29', amount: 36600 });
  const metrics = reportMetrics(data.transactions, range, today);
  assert.equal(metrics.days, 366);
  assert.equal(metrics.dailyExpense, 100);
  const { buckets } = rangeFlow(data.transactions, range, 'es');
  assert.equal(buckets.length, 12);
  assert.equal(buckets[1].expense, 36600);
  assert.equal(buckets[11].expense, 0);
  const partial = rangeFlow(data.transactions, { from: '2024-02-21', to: '2024-03-02' }, 'es');
  assert.deepEqual(partial.buckets.map(bucket => bucket.expense), [0, 36600]);
});

test('goal activity is searchable and dated without changing income or expenses', () => {
  let data = applyLedger(fresh(), { type: 'goal', value: { id: 'g', name: 'Canadá', target: 90000, color: '#abcdef' } }, today);
  data = applyLedger(data, { type: 'contribute', id: 'g', amount: 5000, operationId: 'a' }, today);
  data = applyLedger(data, { type: 'withdraw-goal', id: 'g', amount: 1500, operationId: 'b' }, '2026-12-01');
  const events = goalActivity(data, { search: 'canada', range: { from: today, to: '2026-12-01' } });
  assert.deepEqual(events.map(event => event.amount), [-1500, 5000]);
  assert.deepEqual(goalTotals(events), { deposits: 5000, withdrawals: 1500, net: 3500 });
  assert.equal(goalActivity(data, { month: '2026-11', search: 'aporte' }).length, 1);
  assert.deepEqual(goalActivity(data, { kind: 'expense' }), []);
  assert.deepEqual(goalActivity(data, { categoryId: 'food' }), []);
  assert.equal(generalBalance(data), 100000);
  assert.equal(totals(data.transactions).expense, 0);
});

test('agenda shows today’s postings, sorts future dates and omits paused rules', () => {
  let data = fresh();
  for (const [id, kind, day] of [['later', 'expense', 25], ['now', 'income', 16], ['soon', 'income', 18], ['bill', 'expense', 16]]) {
    const value = { id, name: id, kind, amount: 5000, frequency: 'monthly', day, active: true,
      start: today, category: kind === 'income' ? 'Salario' : 'Ocio' };
    data = applyLedger(data, { type: 'rule', value }, today);
  }
  const agenda = scheduleAgenda(data, today);
  assert.deepEqual(agenda.upcoming.map(item => item.date), ['2026-11-18', '2026-11-25', '2026-12-16', '2026-12-16']);
  assert.equal(agenda.posted.length, 2);
  assert.ok(agenda.posted.every(item => item.status === 'confirmed'));
  data = applyLedger(data, { type: 'toggle-rule', id: 'later' }, today);
  const next = scheduleAgenda(reconcile(data, '2026-11-18'), '2026-11-18');
  assert.equal(next.history.length, 2);
  assert.equal(next.posted.length, 1);
  assert.ok(next.upcoming.every(item => item.rule.id !== 'later'));
});
