import type { Finance as LegacyFinance, Goal as LegacyGoal } from './finance';

export type GoalEvent = { id: string; date: string; amount: number };
export type Goal = LegacyGoal & { icon?: string; deadline?: string; history?: GoalEvent[] };

export type Category = { id: string; name: string; kind: 'income' | 'expense'; icon: string; color: string; role?: 'tax'; system?: boolean; archived?: boolean };
export type Entry = { id: string; title: string; amount: number; kind: 'income' | 'expense'; category: string; categoryId?: string; note?: string; date: string; status: 'pending' | 'confirmed' | 'cancelled'; ruleId?: string; scheduledDate?: string; scheduleSlot?: 0 | 1; automatic?: boolean };
export type Rule = { id: string; name: string; amount: number; category: string; categoryId?: string; note?: string; kind: 'expense' | 'income'; frequency: 'daily' | 'weekdays' | 'weekly' | 'semimonthly' | 'monthly'; interval?: number; weekDays?: number[]; monthDays?: number[]; start: string; day: number; active: boolean; through?: string };
export type Ledger = { version: 2; onboarded: boolean; demo: boolean; currency: string; initial: number; transactions: Entry[]; rules: Rule[]; goals: Goal[]; categories?: Category[]; legacyBills?: LegacyFinance['bills'] };
export type LedgerAction =
  | { type: 'setup'; initial: number; currency: string }
  | { type: 'entry'; value: Entry }
  | { type: 'rule'; value: Rule }
  | { type: 'cancel-entry'; id: string }
  | { type: 'edit-entry'; id: string; amount: number; date: string; categoryId: string; note?: string }
  | { type: 'add-category'; value: Category }
  | { type: 'delete-category'; id: string }
  | { type: 'edit-category'; id: string; name: string; icon: string; color: string }
  | { type: 'edit-rule'; id: string; name: string; amount: number; category: string; categoryId?: string; note?: string; frequency?: Rule['frequency']; interval?: number; weekDays?: number[]; monthDays?: number[]; day?: number; start?: string }
  | { type: 'toggle-rule'; id: string }
  | { type: 'resolve'; id: string; decision: 'confirm' | 'cancel'; amount?: number }
  | { type: 'goal'; value: Goal }
  | { type: 'edit-goal'; id: string; name: string; target: number; color: string; icon?: string; deadline?: string }
  | { type: 'contribute'; id: string; amount: number; operationId?: string }
  | { type: 'withdraw-goal'; id: string; amount: number; operationId?: string }
  | { type: 'delete-goal'; id: string }
  | { type: 'reset' };

export function localDate(now = new Date()): string { return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; }
export function dayNumber(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Usa una fecha válida: AAAA-MM-DD.');
  const [y, m, d] = value.split('-').map(Number); const date = new Date(Date.UTC(y, m - 1, d));
  if (date.toISOString().slice(0, 10) !== value) throw new Error('La fecha no existe.');
  return date.getTime() / 86400000;
}
export function dateFromDay(day: number) { return new Date(day * 86400000).toISOString().slice(0, 10); }
export function emptyLedger(): Ledger { return { version: 2, onboarded: false, demo: false, currency: 'DOP', initial: 0, transactions: [], rules: [], goals: [], categories: defaultCategories() }; }
export function generalBalance(data: Ledger) { return data.initial + data.transactions.filter(t => t.status === 'confirmed').reduce((n, t) => n + (t.kind === 'income' ? t.amount : -t.amount), 0); }
export function reserved(data: Ledger) { return data.goals.reduce((n, g) => n + g.saved, 0); }
export function monthTotal(data: Ledger, kind: Entry['kind'], month = localDate().slice(0, 7)) { return data.transactions.filter(t => t.status === 'confirmed' && t.kind === kind && t.date.startsWith(month)).reduce((n, t) => n + t.amount, 0); }
function validAmount(amount: number) { if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 999999999999) throw new Error('Escribe un monto mayor que cero.'); }
function validName(value: string) { if (!value.trim() || value.length > 60) throw new Error('Escribe un nombre de hasta 60 caracteres.'); }
function scheduled(rule: Rule, day: number) {
  const date = new Date(day * 86400000);
  const interval = rule.interval ?? 1; const start = dayNumber(rule.start); const anchor = new Date(start * 86400000);
  if (rule.frequency === 'daily') return (day - start) % interval === 0;
  if (rule.frequency === 'weekdays') return date.getUTCDay() > 0 && date.getUTCDay() < 6;
  if (rule.frequency === 'weekly') {
    const monday = (value: number, weekday: number) => value - (weekday + 6) % 7;
    const weeks = (monday(day, date.getUTCDay()) - monday(start, anchor.getUTCDay())) / 7;
    return weeks % interval === 0 && !!rule.weekDays?.includes(date.getUTCDay());
  }
  const months = (date.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + date.getUTCMonth() - anchor.getUTCMonth();
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  if (rule.frequency === 'semimonthly') return scheduledSlots(rule, day).length > 0;
  return months % interval === 0 && date.getUTCDate() === Math.min(rule.day, last);
}
function validateSchedule(rule: Rule) {
  if (!['daily', 'weekdays', 'weekly', 'semimonthly', 'monthly'].includes(rule.frequency) || !Number.isInteger(rule.day) || rule.day < 1 || rule.day > 31) throw new Error('Revisa la repetición.');
  const max = rule.frequency === 'semimonthly' ? 1 : rule.frequency === 'monthly' ? 12 : rule.frequency === 'weekly' ? 52 : 365;
  if (!Number.isInteger(rule.interval ?? 1) || (rule.interval ?? 1) < 1 || (rule.interval ?? 1) > max) throw new Error(`El intervalo debe estar entre 1 y ${max}.`);
  if (rule.frequency === 'weekly' && (!rule.weekDays?.length || rule.weekDays.some(day => !Number.isInteger(day) || day < 0 || day > 6))) throw new Error('Selecciona al menos un día de la semana.');
  if (rule.frequency === 'semimonthly') {
    const days = ruleMonthDays(rule);
    if (days.length !== 2 || days[0] === days[1] || days.some(day => !Number.isInteger(day) || day < 1 || day > 31)) throw new Error('Elige dos días distintos del mes.');
  }
}
export function ruleMonthDays(rule: Pick<Rule, 'monthDays'>) { return [...(rule.monthDays ?? [15, 30])].sort((a, b) => a - b); }
function scheduledSlots(rule: Rule, day: number): (0 | 1)[] {
  const date = new Date(day * 86400000); const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  return ruleMonthDays(rule).flatMap((target, index) => Math.min(target, last) === date.getUTCDate() ? [index as 0 | 1] : []);
}
export const weekDays = [{ value: 1, short: 'Lun', name: 'Lunes' }, { value: 2, short: 'Mar', name: 'Martes' }, { value: 3, short: 'Mié', name: 'Miércoles' }, { value: 4, short: 'Jue', name: 'Jueves' }, { value: 5, short: 'Vie', name: 'Viernes' }, { value: 6, short: 'Sáb', name: 'Sábado' }, { value: 0, short: 'Dom', name: 'Domingo' }];
export function ruleCadence(rule: Rule) {
  const every = rule.interval ?? 1;
  if (rule.frequency === 'daily') return every === 1 ? 'Todos los días' : `Cada ${every} días`;
  if (rule.frequency === 'weekdays') return 'Lunes a viernes';
  if (rule.frequency === 'semimonthly') return `Dos veces al mes · ${ruleMonthDays(rule).join(' y ')}`;
  if (rule.frequency === 'monthly') return `${every === 1 ? 'Cada mes' : `Cada ${every} meses`} · Día ${rule.day}`;
  const days = weekDays.filter(day => rule.weekDays?.includes(day.value)).map(day => day.short).join(', ');
  return `${days}${every > 1 ? ` · Cada ${every} semanas` : ''}`;
}
function cycleSlot(ruleId: string, date: string, slot: 0 | 1) { return `${ruleId}:${date.slice(0, 7)}:${slot}`; }
function entrySlot(entry: Entry, rule?: Rule): 0 | 1 {
  if (entry.scheduleSlot !== undefined) return entry.scheduleSlot;
  const date = entry.scheduledDate || entry.date;
  const matching = rule ? scheduledSlots(rule, dayNumber(date)) : [];
  return matching[0] ?? (Number(date.slice(-2)) <= 15 ? 0 : 1);
}

// Reconcile against calendar dates whenever the app opens/resumes. Re-running is idempotent.
// The first reconciliation on or after the due date posts each occurrence once.
export function reconcile(input: Ledger, asOf = localDate(), maxEntries = Infinity): Ledger {
  const data = normalizeLedger(input);
  const end = dayNumber(asOf); let changed = data !== input;
  const entries = [...data.transactions]; const ids = new Set(entries.map(t => t.id));
  const monthlySlots = new Set(entries.filter(t => t.ruleId).map(t => `${t.ruleId}:${(t.scheduledDate || t.date).slice(0, 7)}`));
  const rulesById = new Map(data.rules.map(rule => [rule.id, rule]));
  const cycleSlots = new Set(entries.filter(t => t.ruleId).map(t => cycleSlot(t.ruleId!, t.scheduledDate || t.date, entrySlot(t, rulesById.get(t.ruleId!)))));
  const rules = data.rules.map(rule => {
    const start = Math.max(dayNumber(rule.start), rule.through ? dayNumber(rule.through) + 1 : dayNumber(rule.start));
    if (start > end) return rule;
    for (let day = start; rule.active && day <= end; day++) {
      if (!scheduled(rule, day)) continue;
      const date = dateFromDay(day);
      const slots: (0 | 1 | undefined)[] = rule.frequency === 'semimonthly' ? scheduledSlots(rule, day) : [undefined];
      for (const slot of slots) {
        const id = `recurring:${rule.id}:${date}${slot === undefined ? '' : `:slot-${slot}`}`;
        if (ids.has(id) || (rule.frequency === 'monthly' && monthlySlots.has(`${rule.id}:${date.slice(0, 7)}`)) || (slot !== undefined && cycleSlots.has(cycleSlot(rule.id, date, slot)))) continue;
        if (entries.length >= maxEntries) throw Error('Demasiados movimientos para procesar.');
        entries.push({ id, title: rule.name, amount: rule.amount, kind: rule.kind, category: rule.category, categoryId: rule.categoryId, note: rule.note, date, scheduledDate: date, scheduleSlot: slot, status: 'confirmed', automatic: true, ruleId: rule.id });
        ids.add(id); monthlySlots.add(`${rule.id}:${date.slice(0, 7)}`);
        if (slot !== undefined) cycleSlots.add(cycleSlot(rule.id, date, slot));
      }
    }
    changed = true; return { ...rule, through: asOf };
  });
  const transactions = entries.map(entry => {
    if (entry.ruleId && entry.status === 'pending' && (entry.scheduledDate ?? entry.date) <= asOf) {
      changed = true; return { ...entry, status: 'confirmed' as const, automatic: true };
    }
    return entry;
  });
  return changed ? { ...data, rules, transactions } : data;
}

export function migrateLedger(old: LegacyFinance): Ledger {
  if (old.version !== 1 || !Array.isArray(old.accounts) || !Array.isArray(old.transactions)) throw new Error('Datos anteriores no compatibles.');
  return { ...emptyLedger(), onboarded: true, demo: old.demo, currency: old.currency,
    legacyBills: old.bills, initial: old.accounts.reduce((n, account) => n + account.initial, 0), goals: old.goals,
    transactions: old.transactions.filter(t => t.kind !== 'transfer').map(t => ({ id: t.id, title: t.title, amount: t.amount, kind: t.kind as Entry['kind'], category: t.category, date: t.date, status: 'confirmed' })),
  };
}

export function applyLedger(input: Ledger, action: LedgerAction, asOf = localDate()): Ledger {
  const data = reconcile(input, asOf);
  switch (action.type) {
    case 'setup': {
      if (data.onboarded) throw new Error('La configuración inicial ya se completó.');
      if (!Number.isSafeInteger(action.initial) || action.initial < 0) throw new Error('Revisa el saldo inicial.');
      if (!['DOP', 'USD', 'EUR'].includes(action.currency)) throw new Error('Selecciona una moneda.');
      return { ...data, onboarded: true, initial: action.initial, currency: action.currency };
    }
    case 'entry': {
      const t = action.value; validAmount(t.amount); validName(t.title); dayNumber(t.date);
      if (!['income', 'expense'].includes(t.kind) || t.status !== 'confirmed' || t.ruleId || t.date > asOf) throw new Error('Movimiento no válido.');
      if (data.transactions.some(e => e.id === t.id)) throw new Error('Este movimiento ya existe.');
      const category = categoryFor(data, t);
      if (category.archived) throw new Error('Selecciona una categoría válida.');
      return { ...data, transactions: [...data.transactions, { ...t, title: t.title.trim(), categoryId: category.id }] };
    }
    case 'rule': {
      const r = action.value; validName(r.name); validAmount(r.amount); dayNumber(r.start);
      if (!['income', 'expense'].includes(r.kind)) throw new Error('Revisa el tipo de movimiento.');
      validateSchedule(r);
      if (r.start < asOf) throw new Error('Elige hoy o una fecha futura para comenzar.');
      if (data.rules.some(rule => rule.id === r.id)) throw new Error('Este gasto habitual ya existe.');
      const category = categoryFor(data, r);
      if (category.archived) throw new Error('Selecciona una categoría válida.');
      return reconcile({ ...data, rules: [...data.rules, { ...r, name: r.name.trim(), categoryId: category.id, through: undefined }] }, asOf);
    }
    case 'edit-rule': {
      validName(action.name); validAmount(action.amount);
      if (!data.rules.some(r => r.id === action.id)) throw new Error('No se encontró el gasto habitual.');
      if (action.start) { dayNumber(action.start); if (action.start < asOf) throw new Error('La nueva programación debe comenzar hoy o después.'); }
      if (action.day !== undefined && (!Number.isInteger(action.day) || action.day < 1 || action.day > 31)) throw new Error('Revisa el día del mes.');
      const current = data.rules.find(r => r.id === action.id)!;
      validateSchedule({ ...current, ...action });
      const category = categoryFor(data, { ...current, category: action.category, categoryId: action.categoryId });
      if (!listCategories(data, true).some(c => c.id === category.id) || (category.archived && category.id !== current.categoryId)) throw new Error('Selecciona una categoría válida.');
      const updated: Rule = {
        ...current, name: action.name.trim(), amount: action.amount,
        category: category.name, categoryId: category.id, note: action.note ?? current.note,
        frequency: action.frequency ?? current.frequency, interval: action.interval ?? current.interval,
        weekDays: action.weekDays ?? current.weekDays, monthDays: action.monthDays ?? current.monthDays,
        day: action.day ?? current.day, start: action.start ?? current.start,
      };
      // Recheck today when an explicit start date moves a future payment to today.
      if (action.start === asOf && !data.transactions.some(entry =>
        entry.ruleId === current.id && (entry.scheduledDate ?? entry.date) === asOf
      )) updated.through = undefined;
      return reconcile({ ...data, rules: data.rules.map(rule => rule.id === updated.id ? updated : rule) }, asOf);
    }
    case 'toggle-rule': return { ...data, rules: data.rules.map(r => r.id === action.id ? { ...r, active: !r.active } : r) };
    case 'resolve': {
      const entry = data.transactions.find(t => t.id === action.id);
      if (!entry?.ruleId) throw new Error('No se encontró ese gasto.');
      if (action.amount !== undefined) validAmount(action.amount);
      return { ...data, transactions: data.transactions.map(t => t.id === action.id ? { ...t, amount: action.amount ?? t.amount, status: action.decision === 'cancel' ? 'cancelled' : 'confirmed', automatic: false } : t) };
    }
    case 'cancel-entry': {
      const entry = data.transactions.find(item => item.id === action.id);
      if (!entry || entry.status === 'cancelled') throw new Error('No se encontró el movimiento.');
      return { ...data, transactions: data.transactions.map(item => item.id === action.id
        ? { ...item, status: 'cancelled', automatic: false } : item) };
    }
    case 'edit-entry': {
      validAmount(action.amount); dayNumber(action.date);
      if (action.date > asOf) throw new Error('Para una fecha futura, usa Programados.');
      const entry = data.transactions.find(t => t.id === action.id);
      if (!entry) throw new Error('No se encontró el movimiento.');
      const category = listCategories(data, true).find(c => c.id === action.categoryId && c.kind === entry.kind && (!c.archived || c.id === entry.categoryId));
      if (!category) throw new Error('Selecciona una categoría válida.');
      const note = (action.note || '').trim(); if (note.length > 120) throw new Error('La nota admite hasta 120 caracteres.');
      return { ...data, transactions: data.transactions.map(t => t.id === action.id ? { ...t, amount: action.amount, date: action.date, categoryId: category.id, category: category.name, title: category.name, note, status: 'confirmed', automatic: false } : t) };
    }
    case 'add-category': {
      const category = { ...action.value, name: action.value.name.trim() };
      validateCategory(category, listCategories(data));
      if (listCategories(data, true).some(c => c.id === category.id)) throw new Error('Esta categoría ya existe.');
      return { ...data, categories: [...listCategories(data, true), { ...category, role: undefined, system: false, archived: false }] };
    }
    case 'delete-category': {
      if (!listCategories(data, true).some(category => category.id === action.id)) throw new Error('No se encontró la categoría.');
      return { ...data, categories: listCategories(data, true).map(category => category.id === action.id ? { ...category, archived: true } : category) };
    }
    case 'edit-category': {
      const current = listCategories(data).find(c => c.id === action.id); if (!current) throw new Error('No se encontró la categoría.');
      const next = { ...current, name: action.name.trim(), icon: action.icon, color: action.color };
      validateCategory(next, listCategories(data).filter(c => c.id !== action.id));
      return { ...data, categories: listCategories(data, true).map(c => c.id === action.id ? next : c) };
    }
    case 'goal': {
      const goal = action.value; validateGoal(goal);
      if (!goal.id.trim() || data.goals.some(value => value.id === goal.id)) throw new Error('Esta meta ya existe.');
      if (goal.deadline && goal.deadline < asOf) throw new Error('Elige hoy o una fecha futura para tu meta.');
      return { ...data, goals: [...data.goals, { ...goal, name: goal.name.trim(), icon: goal.icon ?? 'flag-outline', saved: 0, history: [] }] };
    }
    case 'edit-goal': {
      const goal = data.goals.find(value => value.id === action.id);
      if (!goal) throw new Error('No se encontró la meta.');
      validateGoal(action);
      if (action.target < goal.saved) throw new Error('El objetivo no puede ser menor que lo apartado.');
      return { ...data, goals: data.goals.map(value => value.id === action.id ? { ...value, name: action.name.trim(), target: action.target, icon: action.icon ?? value.icon ?? 'flag-outline', color: action.color, deadline: action.deadline } : value) };
    }
    case 'contribute':
    case 'withdraw-goal': {
      validAmount(action.amount); const goal = data.goals.find(g => g.id === action.id);
      if (!goal) throw new Error('No se encontró la meta.');
      const delta = action.type === 'contribute' ? action.amount : -action.amount;
      if (action.operationId !== undefined) {
        if (!action.operationId.trim()) throw new Error('Operación de ahorro no válida.');
        const owner = data.goals.find(value => value.history?.some(event => event.id === action.operationId));
        const previous = owner?.history?.find(event => event.id === action.operationId);
        if (previous) {
          if (owner!.id === goal.id && previous.amount === delta) return data;
          throw new Error('Esta operación de ahorro ya existe.');
        }
      }
      if (!Number.isSafeInteger(goal.saved) || goal.saved < 0) throw new Error('Revisa el ahorro registrado en esta meta.');
      if (action.type === 'contribute') {
        if (action.amount > goal.target - goal.saved) throw new Error('El aporte supera lo que falta para tu meta.');
        if (action.amount > generalBalance(data) - reserved(data)) throw new Error('No hay suficiente saldo disponible.');
      } else if (action.amount > goal.saved) throw new Error('No puedes retirar más de lo apartado en esta meta.');
      const event: GoalEvent = { id: action.operationId ?? `${goal.id}:${asOf}:${goal.history?.length ?? 0}:${goal.saved}`, date: asOf, amount: delta };
      return { ...data, goals: data.goals.map(value => value.id === goal.id ? { ...value, saved: value.saved + delta, history: [...(value.history ?? []), event] } : value) };
    }
    case 'delete-goal': {
      if (!data.goals.some(goal => goal.id === action.id)) throw new Error('No se encontró la meta.');
      return { ...data, goals: data.goals.filter(goal => goal.id !== action.id) };
    }
    case 'reset': return emptyLedger();
  }
}

function validateGoal(goal: Pick<Goal, 'name' | 'target' | 'color' | 'icon' | 'deadline'>) {
  validName(goal.name); validAmount(goal.target);
  if (!/^#[a-f\d]{6}$/i.test(goal.color) || goal.icon !== undefined && !goal.icon.endsWith('-outline')) throw new Error('Revisa el icono y el color.');
  if (goal.deadline !== undefined) dayNumber(goal.deadline);
}

export function defaultCategories(): Category[] {
  return [
    { id: 'food', name: 'Alimentación', kind: 'expense', icon: 'restaurant-outline', color: '#A76430' },
    { id: 'transport', name: 'Transporte', kind: 'expense', icon: 'car-outline', color: '#3D6FA2' },
    { id: 'shopping', name: 'Compras', kind: 'expense', icon: 'bag-handle-outline', color: '#8D5D9D' },
    { id: 'services', name: 'Servicios', kind: 'expense', icon: 'receipt-outline', color: '#8C7527' },
    { id: 'health', name: 'Salud', kind: 'expense', icon: 'heart-outline', color: '#B04C5A' },
    { id: 'leisure', name: 'Ocio', kind: 'expense', icon: 'cafe-outline', color: '#557D40' },
    { id: 'tax', name: 'Impuestos', kind: 'expense', icon: 'calculator-outline', color: '#78608D', role: 'tax' },
    { id: 'other-expense', name: 'Otros', kind: 'expense', icon: 'grid-outline', color: '#546F60' },
    { id: 'salary', name: 'Salario', kind: 'income', icon: 'briefcase-outline', color: '#176348' },
    { id: 'other-income', name: 'Otros ingresos', kind: 'income', icon: 'cash-outline', color: '#3D6FA2' },
  ].map(c => ({ ...c, system: true } as Category));
}
export function listCategories(data: Ledger, includeArchived = false): Category[] {
  const categories = data.categories ?? defaultCategories();
  return includeArchived ? categories : categories.filter(category => !category.archived);
}
export function categoryFor(data: Ledger, item: { category: string; categoryId?: string; kind: 'expense' | 'income' }): Category {
  const all = listCategories(data, true);
  return all.find(c => c.id === item.categoryId && c.kind === item.kind)
    ?? all.find(c => c.kind === item.kind && c.name.toLocaleLowerCase('es') === item.category.toLocaleLowerCase('es'))
    ?? { id: `unknown-${item.kind}-${item.category}`, name: item.category, kind: item.kind, icon: 'grid-outline', color: '#546F60' };
}
function validateCategory(category: Category, others: Category[]) {
  validName(category.name);
  if (!['income', 'expense'].includes(category.kind) || !/^#[a-f\d]{6}$/i.test(category.color) || !category.icon.endsWith('-outline')) throw new Error('Revisa el icono y el color.');
  if (others.some(c => c.kind === category.kind && c.name.toLocaleLowerCase('es') === category.name.toLocaleLowerCase('es'))) throw new Error('Ya existe una categoría con ese nombre.');
}
export function normalizeLedger(data: Ledger): Ledger {
  let changed = !data.categories;
  const all = [...listCategories(data, true)];
  const byId = new Map(all.map(category => [category.id, category.kind]));
  const categoryKey = (item: Pick<Category, 'kind' | 'name'>) => item.kind + ':' + item.name.toLocaleLowerCase('es');
  const byName = new Map<string, Category>();
  for (const category of all) {
    const key = categoryKey(category);
    if (!byName.has(key)) byName.set(key, category);
  }
  function attach<T extends { category: string; categoryId?: string; kind: 'income' | 'expense' }>(item: T): T {
    if (item.categoryId && byId.get(item.categoryId) === item.kind) return item;
    const key = categoryKey({ kind: item.kind, name: item.category });
    let category = byName.get(key);
    if (!category) {
      let hash = 0; for (const char of `${item.kind}:${item.category}`) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
      category = { id: `legacy-${hash}`, name: item.category, kind: item.kind, color: '#546F60', icon: 'grid-outline' }; all.push(category);
      byName.set(key, category);
      byId.set(category.id, category.kind);
    }
    changed = true; return { ...item, categoryId: category.id };
  }
  const scheduleRules = new Map(data.rules.map(rule => [rule.id, rule]));
  const transactions = data.transactions.map(entry => {
    let next = attach(entry);
    if (next.ruleId && !next.scheduledDate) { changed = true; const original = next.id.match(/(\d{4}-\d{2}-\d{2})(?::slot-[01])?$/)?.[1] || next.date; next = { ...next, scheduledDate: original }; }
    const rule = next.ruleId ? scheduleRules.get(next.ruleId) : undefined;
    if (rule?.frequency === 'semimonthly' && next.scheduleSlot === undefined) { changed = true; next = { ...next, scheduleSlot: entrySlot(next, rule) }; }
    return next;
  }); const rules = data.rules.map(attach);
  return changed ? { ...data, categories: all, transactions, rules } : data;
}

export function nextRuleDate(rule: Rule, asOf = localDate(), entries: Entry[] = []) {
  const start = Math.max(dayNumber(asOf), dayNumber(rule.start), rule.through ? dayNumber(rule.through) + 1 : 0);
  const occupied = new Set(entries.filter(e => e.ruleId === rule.id).map(e => (e.scheduledDate || e.date).slice(0, 7)));
  const occupiedSlots = new Set(entries.filter(e => e.ruleId === rule.id).map(e => cycleSlot(rule.id, e.scheduledDate || e.date, entrySlot(e, rule))));
  for (let day = start; day <= start + 732; day++) { const date = dateFromDay(day); if (scheduled(rule, day) && (rule.frequency !== 'monthly' || !occupied.has(date.slice(0, 7))) && (rule.frequency !== 'semimonthly' || scheduledSlots(rule, day).some(slot => !occupiedSlots.has(cycleSlot(rule.id, date, slot))))) return date; }
  return asOf;
}
