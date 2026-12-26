import { applyLedger, listCategories, localDate, type Ledger, type LedgerAction, type Rule } from '../domain/ledger.ts';
import { validateBackupLedger } from '../domain/backup.ts';
import { money } from '../domain/finance.ts';
import { cadenceLabel, translate, type Language } from '../i18n/locale.ts';

export type Plan = { base: Ledger; date: string; changes: LedgerAction[]; details: string[] };
const invalid = () => Error('invalid-action');
const operations = ['entry', 'edit-entry', 'cancel-entry', 'confirm-entry', 'rule', 'edit-rule', 'pause-rule', 'resume-rule',
  'goal', 'edit-goal', 'delete-goal', 'contribute', 'withdraw-goal', 'add-category', 'edit-category', 'delete-category'];

export const actionGuide = [
  'Prepare all requested changes together. Amounts and targets are integer cents. Dates YYYY-MM-DD. Use exact IDs from records for existing items. Omit unchanged fields.',
  'entry: kind (income or expense), amount, date (default today), note, category (exact name or id). edit-entry: id and changed fields. cancel-entry or confirm-entry: id.',
  'rule: kind, name, amount, category, start, frequency (daily, weekdays, weekly, semimonthly, monthly), interval, day (month day), weekDays (0=Sunday), monthDays (two days). edit-rule: id and changes. pause-rule or resume-rule: id.',
  'goal: name, target, optional deadline. edit-goal: id and changes. contribute or withdraw-goal: id, amount. delete-goal: id.',
  'add-category: kind, name. edit-category: id and name. delete-category: id to archive. Optional color (#RRGGBB) and icon (Ionicons ending -outline) for goals and categories.',
].join(' ');

const string = { type: 'string' };
const integer = { type: 'integer' };
const days = { type: 'array', items: integer };
export const financeTools = [{
  type: 'namespace', name: 'financew', description: 'Read the local ledger and stage changes for approval in this chat.',
  tools: [
    { type: 'function', name: 'records', strict: false,
      description: 'Find matching records. Optional date range is inclusive. Offset pages through matches. Totals cover the full filtered range.',
      parameters: { type: 'object', required: ['collection'], additionalProperties: false, properties: {
        collection: { type: 'string', enum: ['transactions', 'rules', 'goals', 'categories', 'savings'] },
        from: string, to: string, query: string, offset: integer, kind: string,
      } } },
    { type: 'function', name: 'prepare', strict: false, description: actionGuide,
      parameters: { type: 'object', required: ['changes'], additionalProperties: false, properties: {
        changes: { type: 'array', items: { type: 'object', required: ['type'], additionalProperties: false, properties: {
          type: { type: 'string', enum: operations }, id: string, kind: string, amount: integer, date: string, name: string,
          note: string, category: string, start: string, frequency: string, interval: integer, day: integer, weekDays: days,
          monthDays: days, target: integer, deadline: string, color: string, icon: string,
        } } },
      } } },
  ],
}];

type Filter = { collection: string; from?: string; to?: string; query?: string; offset?: number; kind?: string };
export function records(data: Ledger, filter: Filter) {
  const { collection, from, to, kind } = filter;
  const offset = Number.isSafeInteger(filter.offset) ? Math.max(0, filter.offset!) : 0;
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const query = normalize(String(filter.query ?? ''));
  const source = collection === 'transactions' ? data.transactions : collection === 'rules' ? data.rules :
    collection === 'goals' ? data.goals.map(({ history, ...goal }) => goal) :
    collection === 'savings' ? data.goals.flatMap(g => g.history?.map(event => ({ ...event, goal: g.name })) ?? []) :
    collection === 'categories' ? listCategories(data) : [];
  let income = 0, expense = 0;
  const rows = source.filter(item => {
    const date = 'date' in item ? item.date : 'start' in item ? item.start : undefined;
    if (date && ((from && date < from) || (to && date > to))) return false;
    if (kind && 'kind' in item && item.kind !== kind) return false;
    if (query && !normalize(Object.values(item).join(' ')).includes(query)) return false;
    if ('status' in item && item.status === 'confirmed') {
      if (item.kind === 'income') income += item.amount;
      else expense += item.amount;
    }
    return true;
  });
  if (collection === 'transactions') rows.sort((a, b) => 'date' in a && 'date' in b ? b.date.localeCompare(a.date) : 0);
  return { count: rows.length, nextOffset: rows.length > offset + 80 ? offset + 80 : null,
    totals: collection === 'transactions' ? { income, expense } : undefined, items: rows.slice(offset, offset + 80) };
}

function clean(value: unknown, max = 120) {
  if (typeof value !== 'string' || value.length > max || /[\p{Cc}\p{Cf}]/u.test(value)) throw invalid();
  return value.trim();
}

function required<T>(value: T | undefined): T {
  if (value === undefined) throw invalid();
  return value;
}

type Change = {
  type: string; kind?: 'income' | 'expense'; id?: string; amount?: number; date?: string; category?: string;
  name?: string; note?: string; color?: string; icon?: string; target?: number; deadline?: string;
  frequency?: Rule['frequency']; day?: number; start?: string; interval?: number; weekDays?: number[]; monthDays?: number[];
};

function actionFor(p: Change, data: Ledger, uuid: () => string, today: string): LedgerAction {
  const { type, id } = p;
  const categories = listCategories(data);
  const categoryFor = (kind: string, current?: string) => {
    const target = clean(p.category ?? current ?? 'other-' + kind, 200).toLowerCase();
    const matches = categories.filter(c => c.kind === kind && (c.id.toLowerCase() === target || c.name.toLowerCase() === target));
    if (matches.length !== 1) throw invalid();
    return matches[0];
  };
  const style = (old?: { color: string; icon?: string }) => ({
    color: clean(p.color ?? old?.color ?? '#65516C', 7),
    icon: clean(p.icon ?? old?.icon ?? (type.includes('category') ? 'grid-outline' : 'flag-outline'), 80),
  });
  switch (type) {
    case 'entry': {
      const kind = required(p.kind);
      const category = categoryFor(kind);
      return { type, value: { id: uuid(), kind, title: category.name, categoryId: category.id, category: category.name,
        note: clean(p.note ?? p.name ?? ''), date: clean(p.date ?? today), amount: required(p.amount), status: 'confirmed' } };
    }
    case 'confirm-entry':
    case 'cancel-entry':
    case 'edit-entry': {
      const old = required(data.transactions.find(t => t.id === id));
      if (type === 'cancel-entry') return { type, id: old.id };
      if (p.kind && p.kind !== old.kind) throw invalid();
      return { type: 'edit-entry', id: old.id, note: clean(p.note ?? p.name ?? old.note ?? ''), date: clean(p.date ?? old.date),
        amount: p.amount ?? old.amount, categoryId: categoryFor(old.kind, old.categoryId).id };
    }
    case 'pause-rule':
    case 'resume-rule': {
      const old = required(data.rules.find(r => r.id === id));
      if (old.active !== (type === 'pause-rule')) throw invalid();
      return { type: 'toggle-rule', id: old.id };
    }
    case 'rule':
    case 'edit-rule': {
      const old = type === 'edit-rule' ? required(data.rules.find(r => r.id === id)) : undefined;
      const kind = required(old?.kind ?? p.kind);
      if (p.kind && kind !== p.kind) throw invalid();
      const category = categoryFor(kind, old?.categoryId);
      const name = clean(p.name ?? old?.name, 60);
      const start = clean(p.start ?? old?.start ?? today);
      const frequency = required(p.frequency ?? old?.frequency);
      const fields = {
        name, note: clean(p.note ?? (old?.note && old.note !== old.name ? old.note : name)),
        amount: required(p.amount ?? old?.amount), category: category.name, categoryId: category.id, frequency,
        interval: p.interval ?? (frequency === old?.frequency ? old.interval : undefined) ?? 1,
        day: p.day ?? (p.start ? Number(start.slice(-2)) : old?.day) ?? Number(start.slice(-2)),
        weekDays: frequency === 'weekly' ? p.weekDays ?? old?.weekDays ?? [new Date(start + 'T12:00:00Z').getUTCDay()] : undefined,
        monthDays: frequency === 'semimonthly' ? p.monthDays ?? old?.monthDays ?? [15, 30] : undefined,
      };
      if (old) return { type: 'edit-rule', id: old.id, ...fields, ...(p.start ? { start } : {}) };
      return { type: 'rule', value: { ...fields, id: uuid(), start, kind, active: true } };
    }
    case 'goal':
      return { type, value: { id: uuid(), name: clean(p.name, 60), target: required(p.target), saved: 0,
        deadline: p.deadline ? clean(p.deadline) : undefined, ...style() } };
    case 'edit-goal': {
      const old = required(data.goals.find(g => g.id === id));
      return { type, id: old.id, name: clean(p.name ?? old.name, 60), target: p.target ?? old.target,
        deadline: p.deadline === undefined ? old.deadline : clean(p.deadline) || undefined, ...style(old) };
    }
    case 'withdraw-goal':
    case 'contribute':
      return { type, id: required(id), amount: required(p.amount), operationId: uuid() };
    case 'delete-goal':
    case 'delete-category':
      return { type, id: required(id) };
    case 'add-category':
      return { type, value: { id: uuid(), name: clean(p.name, 60), kind: required(p.kind), ...style() } };
    case 'edit-category': {
      const old = required(categories.find(c => c.id === id));
      return { type, id: old.id, name: clean(p.name ?? old.name, 60), ...style(old) };
    }
    default: throw invalid();
  }
}

function describe(action: LedgerAction, before: Ledger, after: Ledger, language: Language) {
  const t = (text: string) => translate(language, text);
  const amount = (value: number) => money(value, before.currency);
  const id = 'value' in action ? action.value.id : 'id' in action ? action.id : '';
  const kind = (value: string) => t(value === 'income' ? 'Ingreso' : 'Gasto');
  function details(data: Ledger) {
    if (action.type.includes('entry')) {
      const item = data.transactions.find(e => e.id === id);
      return item && [kind(item.kind), item.note, item.category, amount(item.amount), item.date,
        item.status === 'cancelled' ? t('Anulado') : item.status === 'pending' ? t('Pendiente') : ''].filter(Boolean).join(' · ');
    }
    if (action.type.includes('rule')) {
      const rule = data.rules.find(r => r.id === id);
      return rule && [rule.name, kind(rule.kind), rule.category, amount(rule.amount), cadenceLabel(rule, language),
        rule.start, t(rule.active ? 'Activa' : 'Pausada'), rule.note !== rule.name && rule.note].filter(Boolean).join(' · ');
    }
    if (action.type.includes('category')) {
      const category = listCategories(data).find(c => c.id === id);
      return category && [t('Categoría'), category.name, kind(category.kind), category.color, category.icon].join(' · ');
    }
    const goal = data.goals.find(g => g.id === id);
    return goal && [t('Meta'), goal.name, amount(goal.saved) + ' / ' + amount(goal.target), goal.deadline, goal.color, goal.icon].filter(Boolean).join(' · ');
  }
  const previous = details(before);
  const next = details(after);
  if (previous === next) throw invalid();
  if (!next) return t(action.type === 'delete-goal' ? 'Eliminar meta' : 'Archivar categoría') + ' · ' + previous;
  const prefix = action.type === 'contribute' || action.type === 'withdraw-goal'
    ? t(action.type === 'contribute' ? 'Aporte' : 'Retiro') + ' · ' + amount(action.amount) + '\n' : '';
  return prefix + (previous ? previous + '\n→ ' : '') + next;
}

export function prepare(base: Ledger, requests: unknown, language: Language, uuid: () => string): Plan {
  if (!Array.isArray(requests) || !requests.length || requests.length > 100) throw invalid();
  const date = localDate();
  let current = base;
  const details: string[] = [];
  const changes = requests.map(request => {
    const change = actionFor(request, current, uuid, date);
    const next = applyLedger(current, change, date);
    details.push(describe(change, current, next, language));
    current = next;
    return change;
  });
  validateBackupLedger(current);
  return { base, date, changes, details };
}
