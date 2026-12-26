import type { Category } from '../domain/ledger';

export type ThemeColors = {
  bg: string; surface: string; soft: string; accent: string; onAccent: string; onAccentMuted: string;
  ink: string; muted: string; line: string; track: string; expense: string; danger: string; warning: string;
  overlay: string; shadow: string; floatingShadow: string; categoryNeutral: string;
};
export type ThemeId = 'graphite-blue' | 'graphite' | 'ink' | 'sand' | 'plum' | 'clay';
export type AppTheme = { id: ThemeId; name: string; appearance: 'light' | 'dark'; colors: ThemeColors };
const lightBase = {
  onAccent: '#FFFFFF', onAccentMuted: '#F0F1F4', expense: '#6B707C', danger: '#A94442', warning: '#80601E',
  overlay: '#20202414', shadow: '#2020241A', floatingShadow: '#20202426', categoryNeutral: '#7C756C',
};
export const THEMES: AppTheme[] = [
  { id: 'graphite-blue', name: 'Grafito azul', appearance: 'dark', colors: {
    bg: '#18191D', surface: '#24262C', soft: '#2E333D', accent: '#AFC3DF', onAccent: '#1B2533', onAccentMuted: '#2D3F55',
    ink: '#F2F3F5', muted: '#B2B6C0', line: '#3A3D47', track: '#454B57', expense: '#A5A9B4', danger: '#EEAAA4', warning: '#D9BC89',
    overlay: '#0B0D1180', shadow: '#00000033', floatingShadow: '#00000055', categoryNeutral: '#B7A999',
  } },
  { id: 'graphite', name: 'Grafito claro', appearance: 'light', colors: { ...lightBase,
    bg: '#F7F7F8', surface: '#FFFFFF', soft: '#EDEDEE', accent: '#27272A', ink: '#202024', muted: '#66666F', line: '#E1E1E6', track: '#D8D8DE',
  } },
  { id: 'ink', name: 'Azul tinta', appearance: 'light', colors: { ...lightBase,
    bg: '#F4F6F8', surface: '#FFFFFF', soft: '#E7EDF3', accent: '#243B53', ink: '#1D2A39', muted: '#58697B', line: '#DDE4EB', track: '#D1DCE7',
  } },
  { id: 'sand', name: 'Arena', appearance: 'light', colors: { ...lightBase,
    bg: '#F7F5F1', surface: '#FFFDFC', soft: '#EFE9E0', accent: '#766654', ink: '#302C27', muted: '#6F665C', line: '#E5DED3', track: '#DDD2C3',
  } },
  { id: 'plum', name: 'Ciruela', appearance: 'light', colors: { ...lightBase,
    bg: '#F7F5F8', surface: '#FFFEFF', soft: '#EDE7F0', accent: '#65516C', ink: '#322C37', muted: '#6E6374', line: '#E4DDE8', track: '#DCD0E1',
  } },
  { id: 'clay', name: 'Terracota', appearance: 'light', colors: { ...lightBase,
    bg: '#FAF6F3', surface: '#FFFEFC', soft: '#F2E5DE', accent: '#965E4A', ink: '#3B302C', muted: '#736159', line: '#E9DCD4', track: '#E1CEC3',
  } },
];
export const DEFAULT_THEME_ID: ThemeId = 'graphite-blue';
export function isThemeId(value: unknown): value is ThemeId { return THEMES.some(theme => theme.id === value); }
export function getTheme(id: ThemeId): AppTheme { return THEMES.find(theme => theme.id === id)!; }

export function themedCategory(category: Category, colors: ThemeColors): Category {
  const presets: Record<string, { original: string; current: string }> = {
    salary: { original: '#176348', current: colors.accent },
    leisure: { original: '#557D40', current: colors.categoryNeutral },
    'other-expense': { original: '#546F60', current: colors.muted },
  };
  const preset = presets[category.id];
  return category.system && preset && category.color.toUpperCase() === preset.original.toUpperCase()
    ? { ...category, color: preset.current } : category;
}
export function colorLabel(color: string) {
  const rgb = color.slice(1).match(/../g)?.map(value => parseInt(value, 16) / 255);
  if (!rgb || rgb.length !== 3) return '#FFFFFF';
  const linear = rgb.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722 > 0.179 ? '#202024' : '#FFFFFF';
}
