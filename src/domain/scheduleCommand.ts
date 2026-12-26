import { parseMoney } from './finance.ts';
import type { Rule } from './ledger.ts';

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

function spokenAmount(value: string) {
  if (/^\d{1,3}( \d{3})+$/.test(value)) return parseMoney(value.replace(/ /g, ''));
  if (/^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(value)) return parseMoney(value.replace(/[.,]/g, ''));
  return parseMoney(value);
}

// A dictation is a proposal. Require the old amount and an exact name before offering a change.
export function scheduleCommand(text: string, rules: Rule[]) {
  const input = normalize(text).replace(/[.!?]$/, '');
  const match = input.match(/^(?:cambia|cambiar|modifica|change|update)\s+(.+?)\s+(?:de|from)\s+\$?([\d., ]+?)(?: pesos)?\s+(?:a|to)\s+\$?([\d., ]+?)(?: pesos)?$/);
  if (!match) return null;
  const name = match[1].replace(/^(?:el |the )?(?:(?:gasto|ingreso)(?: programado)?(?: de)? |(?:scheduled )?(?:expense|income)(?: for)? )/, '');
  const kind = /^(?:el |the )?(?:ingreso |(?:scheduled )?income )/.test(match[1]) ? 'income'
    : /^(?:el |the )?(?:gasto |(?:scheduled )?expense )/.test(match[1]) ? 'expense' : undefined;
  try {
    const before = spokenAmount(match[2]);
    const after = spokenAmount(match[3]);
    if (!name || before === after) return null;
    const matches = rules.filter(rule => rule.active && (!kind || rule.kind === kind) && rule.amount === before &&
      [rule.name, rule.note ?? ''].some(value => normalize(value) === name));
    return { matches, before, after };
  } catch {
    return null;
  }
}
