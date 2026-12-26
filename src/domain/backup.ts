import { dayNumber, normalizeLedger, ruleMonthDays, type Ledger } from './ledger.ts';
export const MAX_BACKUP_CHARS = 12 * 1024 * 1024;
export const MAX_PAYLOAD_CHARS = 8 * 1024 * 1024;
const invalid = () => new Error('La copia no contiene datos válidos de FinanceW.');
function record(value: unknown): asserts value is Record<string, unknown> { if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid(); }
function text(value: unknown, max = 120): asserts value is string { if (typeof value !== 'string' || !value.trim() || value.length > max) throw invalid(); }
function integer(value: unknown, min = 0, max = 999999999999): asserts value is number { if (!Number.isSafeInteger(value) || (value as number) < min || (value as number) > max) throw invalid(); }
function date(value: unknown) { text(value, 10); try { dayNumber(value); } catch { throw invalid(); } }
function list(value: unknown, limit = 100000): asserts value is Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length > limit) throw invalid();
  const ids = new Set<string>(); for (const item of value) { record(item); text(item.id, 200); if (ids.has(item.id)) throw invalid(); ids.add(item.id); }
}
function kind(value: unknown) { if (value !== 'income' && value !== 'expense') throw invalid(); }
function optionalText(value: unknown, max = 120) { if (value !== undefined && value !== '') text(value, max); }
function color(value: unknown) { if (typeof value !== 'string' || !/^#[a-f\d]{6}$/i.test(value)) throw invalid(); }
export function validateBackupLedger(value: unknown): Ledger {
  record(value);
  if (JSON.stringify(value).length > MAX_PAYLOAD_CHARS || value.version !== 2 || typeof value.onboarded !== 'boolean' || typeof value.demo !== 'boolean') throw invalid();
  if (typeof value.currency !== 'string' || !/^[A-Z]{3}$/.test(value.currency)) throw invalid();
  integer(value.initial, -999999999999);
  list(value.transactions); list(value.rules, 2000); list(value.goals, 2000);
  if (value.categories !== undefined) {
    list(value.categories, 10000);
    for (const category of value.categories) {
      text(category.name, 60); kind(category.kind); text(category.icon, 80); color(category.color);
      if (category.role !== undefined && category.role !== 'tax' || category.archived !== undefined && typeof category.archived !== 'boolean' || category.system !== undefined && typeof category.system !== 'boolean') throw invalid();
    }
  }
  let aggregate = Math.abs(value.initial as number);
  for (const entry of value.transactions) {
    text(entry.title, 120); text(entry.category, 120); optionalText(entry.categoryId, 200); optionalText(entry.note); integer(entry.amount, 1); kind(entry.kind); date(entry.date);
    if (!['pending', 'confirmed', 'cancelled'].includes(entry.status as string)) throw invalid();
    optionalText(entry.ruleId, 200); if (entry.scheduledDate !== undefined) date(entry.scheduledDate);
    if (entry.scheduleSlot !== undefined && entry.scheduleSlot !== 0 && entry.scheduleSlot !== 1 || entry.automatic !== undefined && typeof entry.automatic !== 'boolean') throw invalid();
    aggregate += entry.amount as number;
  }
  let dayBudget = 0; const today = Math.floor(Date.now() / 86400000);
  for (const rule of value.rules) {
    text(rule.name, 60); text(rule.category, 120); optionalText(rule.categoryId, 200); optionalText(rule.note); integer(rule.amount, 1); kind(rule.kind); date(rule.start); integer(rule.day, 1, 31);
    if (typeof rule.active !== 'boolean' || !['daily', 'weekdays', 'weekly', 'semimonthly', 'monthly'].includes(rule.frequency as string)) throw invalid();
    if (rule.interval !== undefined) integer(rule.interval, 1, rule.frequency === 'monthly' ? 12 : rule.frequency === 'weekly' ? 52 : rule.frequency === 'semimonthly' ? 1 : 365);
    if (rule.through !== undefined) date(rule.through);
    if (rule.frequency === 'weekly' && (!Array.isArray(rule.weekDays) || !rule.weekDays.length || rule.weekDays.length > 7 || rule.weekDays.some(day => !Number.isInteger(day) || day < 0 || day > 6))) throw invalid();
    if (rule.monthDays !== undefined && (!Array.isArray(rule.monthDays) || rule.monthDays.length !== 2)) throw invalid();
    if (rule.frequency === 'semimonthly') { const days = ruleMonthDays(rule); if (days[0] === days[1]) throw invalid(); for (const day of days) integer(day, 1, 31); }
    dayBudget += Math.max(0, today - dayNumber((rule.through ?? rule.start) as string) + 1);
  }
  if (dayBudget > 1000000) throw Error('La copia contiene demasiadas programaciones para procesarla.');
  const operationIds = new Set<string>();
  for (const goal of value.goals) {
    text(goal.name, 60); color(goal.color); integer(goal.target, 1); integer(goal.saved, 0, goal.target as number); optionalText(goal.icon, 80); if (goal.deadline !== undefined) date(goal.deadline);
    if (goal.history !== undefined) {
      list(goal.history);
      let baseline = goal.saved as number;
      for (const event of goal.history) { if (operationIds.has(event.id as string)) throw invalid(); operationIds.add(event.id as string); date(event.date); integer(event.amount, -999999999999); if (!event.amount) throw invalid(); baseline -= event.amount as number; }
      integer(baseline);
      for (const event of goal.history) { baseline += event.amount as number; integer(baseline); }
    }
    aggregate += goal.saved as number;
  }
  if (!Number.isSafeInteger(aggregate)) throw invalid();
  if (value.legacyBills !== undefined) { list(value.legacyBills); for (const bill of value.legacyBills) { text(bill.name, 120); integer(bill.amount, 1); date(bill.due); if (typeof bill.paid !== 'boolean') throw invalid(); } }
  const data = JSON.parse(JSON.stringify(value)) as Ledger;
  if (data.categories) {
    const byId = new Map(data.categories.map(category => [category.id, category.kind]));
    for (const item of [...data.transactions, ...data.rules]) {
      if (item.categoryId && byId.get(item.categoryId) !== item.kind) throw invalid();
    }
  }
  return normalizeLedger(data);
}
export type BackupPayload = { app: 'savia'; version: 1; createdAt: string; ledger: Ledger };
export function createBackupPayload(data: Ledger, createdAt = new Date().toISOString()): BackupPayload { return { app: 'savia', version: 1, createdAt, ledger: validateBackupLedger(data) }; }
export function parseBackupPayload(raw: string): BackupPayload {
  if (raw.length > MAX_PAYLOAD_CHARS) throw invalid();
  let value: unknown; try { value = JSON.parse(raw); } catch { throw invalid(); } record(value);
  if (value.app !== 'savia' || value.version !== 1 || typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt))) throw invalid();
  return { app: 'savia', version: 1, createdAt: value.createdAt, ledger: validateBackupLedger(value.ledger) };
}
