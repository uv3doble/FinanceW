import { StyleSheet } from 'react-native';
import type { ThemeColors } from './theme';

export function createThemeStyles(C: ThemeColors) { return StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' }, between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  card: { backgroundColor: C.surface, borderRadius: 22, padding: 20 }, muted: { color: C.muted, fontSize: 13 }, title: { color: C.ink, fontSize: 30, fontWeight: '600', letterSpacing: -0.6 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 12, minHeight: 36 }, sectionTitle: { fontSize: 18, fontWeight: '600', color: C.ink, letterSpacing: -0.3 }, link: { fontSize: 13, fontWeight: '600', color: C.accent },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: C.surface }, button: { backgroundColor: C.accent, padding: 17, borderRadius: 18, alignItems: 'center', justifyContent: 'center', minHeight: 54 }, buttonText: { color: C.onAccent, fontSize: 15, fontWeight: '600' },
}); }
