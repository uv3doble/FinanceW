import { categoryFor, dateFromDay, dayNumber, localDate, nextRuleDate, type Category, type Entry, type Ledger } from './ledger.ts';

export type EntryQuery = { range?: DateRange; month?: string; kind?: 'all' | Entry['kind']; status?: 'all' | Entry['status']; categoryId?: string; search?: string; categoryLabels?: Record<string, string> };
const normalized = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');
export function queryEntries(data: Ledger, query: EntryQuery): Entry[] {
  const search = normalized(query.search?.trim() || '');
  return data.transactions.map((entry, index) => ({ entry, index })).filter(({ entry: e }) =>
    inPeriod(e.date, query) &&
    (!query.kind || query.kind === 'all' || e.kind === query.kind) &&
    (!query.status || query.status === 'all' || e.status === query.status) &&
    (!query.categoryId || categoryFor(data, e).id === query.categoryId) &&
    (!search || search.split(/\s+/).every(term => normalized(`${categoryFor(data, e).name} ${query.categoryLabels?.[categoryFor(data, e).id] ?? ''} ${e.note || ''} ${e.title}`).includes(term)))
  ).sort((a, b) => b.entry.date.localeCompare(a.entry.date) || b.index - a.index).map(({ entry }) => entry);
}
export function totals(entries: Entry[]) {
  let income = 0, expense = 0;
  for (const entry of entries) if (entry.status === 'confirmed') { if (entry.kind === 'income') income += entry.amount; else expense += entry.amount; }
  return { income, expense, net: income - expense };
}
export function categoryBreakdown(data: Ledger, entries: Entry[], kind: Entry['kind']) {
  const groups = new Map<string, { category: Category; amount: number; count: number }>(); let total = 0;
  for (const entry of entries) {
    if (entry.kind !== kind || entry.status !== 'confirmed') continue;
    const category = categoryFor(data, entry); total += entry.amount;
    const previous = groups.get(category.id); groups.set(category.id, { category, amount: (previous?.amount || 0) + entry.amount, count: (previous?.count || 0) + 1 });
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount).map(item => ({ ...item, percent: total ? item.amount / total * 100 : 0, average: Math.round(item.amount / item.count) }));
}

export function categoryChanges(data: Ledger, entries: Entry[], previousEntries: Entry[], kind: Entry['kind']) {
  const current = categoryBreakdown(data, entries, kind); const previous = categoryBreakdown(data, previousEntries, kind);
  const previousById = new Map(previous.map(group => [group.category.id, group]));
  const currentIds = new Set(current.map(group => group.category.id));
  const groups = [...current, ...previous.filter(group => !currentIds.has(group.category.id)).map(group => ({ ...group, amount: 0, count: 0, average: 0, percent: 0 }))];
  return groups.map(group => {
    const before = previousById.get(group.category.id); const previousAmount = before?.amount ?? 0;
    return { ...group, previousAmount, delta: group.amount - previousAmount, changePercent: percentChange(group.amount, previousAmount),
      state: group.amount === 0 ? 'inactive' as const : previousAmount === 0 ? 'new' as const : 'continuing' as const };
  });
}

// The median describes a typical recorded expense without a single large purchase
// pulling it upward. Round an even-sized sample to the nearest stored cent.
function medianExpense(entries: Entry[]) {
  if (!entries.length) return null;
  const amounts = entries.map(entry => entry.amount).sort((a, b) => a - b); const middle = Math.floor(amounts.length / 2);
  return amounts.length % 2 ? amounts[middle] : Math.round((amounts[middle - 1] + amounts[middle]) / 2);
}

export function reportMetrics(entries: Entry[], period: string | DateRange, asOf = localDate()) {
  const range = typeof period === 'string' ? monthRange(period, asOf) : period;
  const actual = entries.filter(entry => entry.status === 'confirmed' && inPeriod(entry.date, { range }));
  const summary = totals(actual);
  const days = Math.max(0, dayNumber(range.to) - dayNumber(range.from) + 1);
  const expenses = actual.filter(entry => entry.kind === 'expense');
  const incomes = actual.filter(entry => entry.kind === 'income');
  const largest = (items: Entry[]) => items.reduce<Entry | undefined>((best, entry) => !best || entry.amount > best.amount ? entry : best, undefined);
  return { ...summary, days, count: actual.length, expenseCount: expenses.length, incomeCount: incomes.length,
    dailyExpense: days ? Math.round(summary.expense / days) : 0,
    averageExpense: expenses.length ? Math.round(summary.expense / expenses.length) : 0,
    medianExpense: medianExpense(expenses),
    largestExpense: largest(expenses), largestIncome: largest(incomes),
    usedIncomePercent: summary.income ? summary.expense / summary.income * 100 : null,
  };
}

// Current months compare through the same calendar day; completed months compare in full.
export function previousPeriod(data: Ledger, query: EntryQuery & { month: string }, asOf = localDate()) {
  if (query.range) {
    const range = precedingRange(query.range);
    const entries = queryEntries(data, { ...query, range, status: 'confirmed' });
    return { month: range.from.slice(0, 7), range, days: dayNumber(range.to) - dayNumber(range.from) + 1, entries };
  }
  const [year, month] = query.month.split('-').map(Number); const date = new Date(Date.UTC(year, month - 2, 1));
  const previousMonth = date.toISOString().slice(0, 7); const last = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
  const days = query.month === asOf.slice(0, 7) ? Math.min(Number(asOf.slice(-2)), last) : last;
  const through = `${previousMonth}-${String(days).padStart(2, '0')}`;
  const entries = queryEntries(data, { ...query, month: previousMonth, status: 'confirmed' }).filter(entry => dayNumber(entry.date) <= dayNumber(through));
  return { month: previousMonth, days, entries, range: undefined };
}
export function percentChange(current: number, previous: number) { return previous > 0 ? (current - previous) / previous * 100 : null; }
export function monthWeeks(entries: Entry[], month: string) {
  const [year, monthNumber] = month.split('-').map(Number); const last = new Date(year, monthNumber, 0).getDate();
  const weeks = Array.from({ length: Math.ceil(last / 7) }, (_, index) => ({ label: `${index * 7 + 1}–${Math.min(last, (index + 1) * 7)}`, income: 0, expense: 0 }));
  for (const entry of entries) {
    if (entry.status !== 'confirmed' || !entry.date.startsWith(month)) continue;
    const week = weeks[Math.floor((Number(entry.date.slice(-2)) - 1) / 7)];
    if (week) week[entry.kind] += entry.amount;
  }
  return weeks;
}

export type DateRange = { from: string; to: string };
export type GoalActivity = {
  kind: 'goal'; id: string; goalId: string; date: string; name: string;
  amount: number; color: string; icon: string;
};
export type ActivityItem = Entry | GoalActivity;

function inPeriod(date: string, query: EntryQuery) {
  if (query.range) return date >= query.range.from && date <= query.range.to;
  return !query.month || date.startsWith(query.month);
}

export function goalActivity(data: Ledger, query: EntryQuery, labels = ['Aporte', 'Retiro']) {
  if (query.categoryId || (query.kind && query.kind !== 'all') ||
      (query.status && query.status !== 'all' && query.status !== 'confirmed')) return [];
  const terms = normalized(query.search?.trim() || '').split(/\s+/);
  return data.goals.flatMap(goal => {
    const rows: GoalActivity[] = [];
    for (const event of goal.history ?? []) {
      if (!inPeriod(event.date, query)) continue;
      const label = labels[event.amount > 0 ? 0 : 1];
      const text = normalized(goal.name + ' ' + label);
      if (!terms.every(term => text.includes(term))) continue;
      rows.push({ kind: 'goal', id: 'goal:' + event.id, goalId: goal.id, name: goal.name,
        amount: event.amount, date: event.date, color: goal.color, icon: goal.icon ?? 'flag-outline' });
    }
    return rows.reverse();
  }).sort((a, b) => b.date.localeCompare(a.date));
}

export function goalTotals(events: GoalActivity[]) {
  let deposits = 0;
  let withdrawals = 0;
  for (const event of events) {
    if (event.amount > 0) deposits += event.amount;
    else withdrawals -= event.amount;
  }
  return { deposits, withdrawals, net: deposits - withdrawals };
}

export function scheduleAgenda(data: Ledger, today = localDate()) {
  const posted: Entry[] = [];
  const history: Entry[] = [];
  const byRule = new Map<string, Entry[]>();
  for (const entry of data.transactions) {
    if (!entry.ruleId) continue;
    const records = byRule.get(entry.ruleId) ?? [];
    records.push(entry);
    byRule.set(entry.ruleId, records);
    if (entry.date === today) posted.push(entry);
    else if (entry.date < today) history.push(entry);
  }
  const upcoming = data.rules.filter(rule => rule.active).map(rule => ({
    rule, date: nextRuleDate(rule, today, byRule.get(rule.id)),
  })).sort((a, b) => a.date.localeCompare(b.date) || a.rule.name.localeCompare(b.rule.name));
  history.reverse().sort((a, b) => b.date.localeCompare(a.date));
  return { posted: posted.reverse(), upcoming, history };
}

export function monthRange(month: string, today = localDate()): DateRange {
  const [year, number] = month.split('-').map(Number);
  const last = localDate(new Date(year, number, 0));
  return { from: month + '-01', to: last < today ? last : today };
}

export function precedingRange(range: DateRange): DateRange {
  const first = dayNumber(range.from);
  const length = dayNumber(range.to) - first + 1;
  if (length <= 0) throw new Error('Revisa el intervalo de fechas.');
  return { from: dateFromDay(first - length), to: dateFromDay(first - 1) };
}

// Split short ranges into days or weeks, and longer ones into calendar months.
export function rangeFlow(entries: Entry[], range: DateRange, locale: string) {
  const start = dayNumber(range.from);
  const days = dayNumber(range.to) - start + 1;
  const monthly = days > 42;
  const step = days <= 7 ? 1 : 7;
  const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  const firstMonth = monthIndex(range.from);
  const length = monthly ? monthIndex(range.to) - firstMonth + 1 : Math.ceil(days / step);
  const buckets = Array.from({ length }, (_, index) => {
    const date = monthly ? new Date(Math.floor(firstMonth / 12), firstMonth % 12 + index, 1)
      : new Date(dateFromDay(start + index * step) + 'T12:00:00');
    const label = date.toLocaleDateString(locale, monthly
      ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
    return { label, income: 0, expense: 0 };
  });
  for (const entry of entries) {
    if (entry.status !== 'confirmed' || !inPeriod(entry.date, { range })) continue;
    const index = monthly ? monthIndex(entry.date) - firstMonth : Math.floor((dayNumber(entry.date) - start) / step);
    buckets[index][entry.kind] += entry.amount;
  }
  return { buckets, label: monthly ? 'Por mes' : step === 1 ? 'Por día' : 'Por semana' };
}
