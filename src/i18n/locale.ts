import { english } from './en.ts';
import { ruleMonthDays, weekDays, type Category, type Rule } from '../domain/ledger.ts';

export type Language = 'es' | 'en';
export const languages = [{ id: 'es', name: 'Español', locale: 'es-DO' }, { id: 'en', name: 'English', locale: 'en-US' }] as const;
export function isLanguage(value: unknown): value is Language { return value === 'es' || value === 'en'; }
export function translate(language: Language, source: string, values: Record<string, string | number> = {}) {
  if (language === 'en') {
    const interval = /^El intervalo debe estar entre 1 y (\d+)\.$/.exec(source);
    if (interval) return translate(language, 'El intervalo debe estar entre 1 y {max}.', { max: interval[1] });
  }
  const template = language === 'en' ? english[source] ?? source : source;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
}
const canonical: Record<string, string> = { food: 'Alimentación', transport: 'Transporte', shopping: 'Compras', services: 'Servicios', health: 'Salud', leisure: 'Ocio', tax: 'Impuestos', 'other-expense': 'Otros', salary: 'Salario', 'other-income': 'Otros ingresos' };
// Translate built-in labels only. A renamed or custom category is user content.
export function categoryLabel(category: Category, language: Language) {
  return category.system && canonical[category.id] === category.name ? translate(language, category.name) : category.name;
}
export function cadenceLabel(rule: Rule, language: Language) {
  const t = (source: string, values?: Record<string, string | number>) => translate(language, source, values);
  const every = rule.interval ?? 1;
  if (rule.frequency === 'daily') return every === 1 ? t('Todos los días') : t('Cada {count} días', { count: every });
  if (rule.frequency === 'weekdays') return t('Lunes a viernes');
  if (rule.frequency === 'semimonthly') return t('Dos veces al mes · {first} y {second}', { first: ruleMonthDays(rule)[0], second: ruleMonthDays(rule)[1] });
  if (rule.frequency === 'monthly') return t('{period} · Día {day}', { period: every === 1 ? t('Cada mes') : t('Cada {count} meses', { count: every }), day: rule.day });
  const days = weekDays.filter(day => rule.weekDays?.includes(day.value)).map(day => t(day.short)).join(', ');
  return days + (every > 1 ? t(' · Cada {count} semanas', { count: every }) : '');
}
