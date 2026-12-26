export type Kind = 'expense' | 'income' | 'transfer';
export type Account = { id: string; name: string; initial: number; color: string };
export type Transaction = { id: string; title: string; amount: number; kind: Kind; account: string; target?: string; category: string; date: string };
export type Goal = { id: string; name: string; target: number; saved: number; color: string };
export type Bill = { id: string; name: string; amount: number; due: string; paid: boolean };
export type Finance = { version: 1; demo: boolean; currency: string; accounts: Account[]; transactions: Transaction[]; goals: Goal[]; bills: Bill[] };
export const categories = [
  { name: 'Alimentación', icon: 'restaurant-outline', color: '#B16C3F', bg: '#FAEBDD' },
  { name: 'Transporte', icon: 'car-outline', color: '#59779B', bg: '#EAF0F8' },
  { name: 'Compras', icon: 'bag-handle-outline', color: '#9471A3', bg: '#F1EAF5' },
  { name: 'Servicios', icon: 'receipt-outline', color: '#B88D30', bg: '#F9F1DA' },
  { name: 'Salud', icon: 'heart-outline', color: '#BA6F70', bg: '#F9E9E9' },
  { name: 'Ocio', icon: 'cafe-outline', color: '#758A49', bg: '#EEF2E4' },
  { name: 'Salario', icon: 'briefcase-outline', color: '#2C7A63', bg: '#E4F1EB' },
  { name: 'Impuestos', icon: 'calculator-outline', color: '#6E647F', bg: '#EEEAF3' },
  { name: 'Otros', icon: 'grid-outline', color: '#787C78', bg: '#ECEFEC' },
] as const;

// Money is always stored in integer minor units. Never calculate with floats.
export function parseMoney(input: string): number {
  if (!/^\d{1,10}([.,]\d{1,2})?$/.test(input.trim())) throw new Error('Escribe un monto válido, sin separadores de miles y con hasta 2 decimales.');
  const [whole, decimal = ''] = input.trim().replace(',', '.').split('.');
  const cents = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error('El monto debe ser mayor que cero.');
  return cents;
}
export function balance(data: Finance, account?: string) {
  return data.accounts.filter(a => !account || a.id === account).reduce((sum, a) => sum + a.initial + data.transactions.reduce((total, t) => total + (t.account === a.id ? (t.kind === 'income' ? t.amount : -t.amount) : 0) + (t.kind === 'transfer' && t.target === a.id ? t.amount : 0), 0), 0);
}
export function saved(data: Finance) { return data.goals.reduce((sum, g) => sum + g.saved, 0); }
export function monthly(data: Finance, kind: Kind, month = today().slice(0, 7)) { return data.transactions.filter(t => t.kind === kind && t.date.startsWith(month)).reduce((sum, t) => sum + t.amount, 0); }
export function money(cents: number, currency: string, decimals = true) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, useGrouping: true, minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 }).format(cents / 100);
}
export function today() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; }
export function dateLabel(date: string, locale = 'es') { return new Date(`${date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' }); }
export function emptyData(currency = 'DOP'): Finance { return { version: 1, demo: false, currency, accounts: [{ id: 'cash', name: 'Efectivo', initial: 0, color: '#C3D4B5' }], transactions: [], goals: [], bills: [] }; }
export function demoData(): Finance {
  const date = today(); const future = new Date(); future.setDate(future.getDate() + 3);
  const due = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
  return { version: 1, demo: true, currency: 'DOP', accounts: [
    { id: 'bank', name: 'Cuenta principal', initial: 2200000, color: '#DDE9DC' },
    { id: 'cash', name: 'Efectivo', initial: 600000, color: '#F0E4D4' },
  ], transactions: [
    { id: 't1', title: 'Supermercado', amount: 285000, kind: 'expense', account: 'bank', category: 'Alimentación', date },
    { id: 't2', title: 'Café de la mañana', amount: 18500, kind: 'expense', account: 'cash', category: 'Ocio', date },
    { id: 't3', title: 'Pago de nómina', amount: 4500000, kind: 'income', account: 'bank', category: 'Salario', date },
    { id: 't4', title: 'Combustible', amount: 220000, kind: 'expense', account: 'bank', category: 'Transporte', date },
    { id: 't5', title: 'Internet de casa', amount: 185000, kind: 'expense', account: 'bank', category: 'Servicios', date },
  ], goals: [
    { id: 'g1', name: 'Fondo de emergencia', target: 10000000, saved: 2400000, color: '#B9CB9C' },
    { id: 'g2', name: 'Mi próximo viaje', target: 6000000, saved: 1200000, color: '#D8C2A7' },
  ], bills: [ { id: 'b1', name: 'Tarjeta de crédito', amount: 425000, due, paid: false }, { id: 'b2', name: 'Electricidad', amount: 215000, due, paid: false } ] };
}
export type Action =
  | { type: 'transaction'; value: Transaction }
  | { type: 'account'; value: Account }
  | { type: 'goal'; value: Goal }
  | { type: 'bill'; value: Bill }
  | { type: 'contribute'; id: string; amount: number }
  | { type: 'pay'; id: string; account: string; transactionId: string }
  | { type: 'currency'; currency: string }
  | { type: 'reset'; currency?: string };
export function applyAction(data: Finance, action: Action): Finance {
  const valid = (amount: number) => { if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Monto inválido.'); };
  switch (action.type) {
    case 'transaction': {
      const t = action.value; valid(t.amount);
      if (!data.accounts.some(a => a.id === t.account)) throw new Error('Selecciona una cuenta.');
      if (t.kind === 'transfer' && (t.target === t.account || !data.accounts.some(a => a.id === t.target))) throw new Error('Elige una cuenta de destino diferente.');
      if (t.kind !== 'income' && balance(data, t.account) < t.amount) throw new Error('La cuenta no tiene saldo suficiente.');
      if (t.kind === 'expense' && balance(data) - saved(data) < t.amount) throw new Error('Ese dinero está reservado en tus metas.');
      return { ...data, transactions: [t, ...data.transactions] };
    }
    case 'account': if (!action.value.name.trim() || action.value.initial < 0 || !Number.isSafeInteger(action.value.initial)) throw new Error('Revisa el nombre y el saldo inicial.'); return { ...data, accounts: [...data.accounts, action.value] };
    case 'goal': valid(action.value.target); return { ...data, goals: [...data.goals, action.value] };
    case 'bill': valid(action.value.amount); if (!/^\d{4}-\d{2}-\d{2}$/.test(action.value.due) || new Date(`${action.value.due}T12:00:00`).toISOString().slice(0, 10) !== action.value.due) throw new Error('Usa una fecha válida: AAAA-MM-DD.'); return { ...data, bills: [...data.bills, action.value] };
    case 'contribute': {
      valid(action.amount); const goal = data.goals.find(g => g.id === action.id);
      if (!goal) throw new Error('No se encontró la meta.');
      if (action.amount > goal.target - goal.saved) throw new Error('El aporte supera lo que falta para tu meta.');
      if (action.amount > balance(data) - saved(data)) throw new Error('No hay suficiente saldo sin reservar.');
      return { ...data, goals: data.goals.map(g => g.id === action.id ? { ...g, saved: g.saved + action.amount } : g) };
    }
    case 'pay': {
      const bill = data.bills.find(b => b.id === action.id); if (!bill || bill.paid) throw new Error('Esta cuenta ya está pagada o no existe.');
      const next = applyAction(data, { type: 'transaction', value: { id: action.transactionId, title: bill.name, amount: bill.amount, kind: 'expense', account: action.account, category: 'Servicios', date: today() } });
      return { ...next, bills: next.bills.map(b => b.id === bill.id ? { ...b, paid: true } : b) };
    }
    case 'currency': if (!['DOP', 'USD', 'EUR'].includes(action.currency)) throw new Error('Moneda no compatible.'); if (data.transactions.length || balance(data) || saved(data)) throw new Error('Empieza de cero para cambiar de moneda sin convertir importes.'); return { ...data, currency: action.currency };
    case 'reset': return emptyData(action.currency || data.currency);
  }
}
