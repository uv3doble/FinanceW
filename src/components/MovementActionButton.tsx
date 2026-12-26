import { useLocale } from '../state/LocaleProvider';
import { TutorialTarget, useTutorial } from '../state/TutorialProvider';
import { useEffect } from 'react';
import { Animated, BackHandler, Pressable, StyleSheet, useAnimatedValue, View } from 'react-native';
import { useReducedMotion } from './Motion';
import { Icon, Text, useTheme } from './ui';

export function MovementActionButton({ expanded, onToggle, onClose, onCreate, guideEnabled = false }: { guideEnabled?: boolean; expanded: boolean; onToggle: () => void; onClose: () => void; onCreate: (kind: 'transaction' | 'income') => void }) {
  const { t } = useLocale(); const tutorial = useTutorial();
  const { C, s } = useTheme();

  const reduced = useReducedMotion(); const progress = useAnimatedValue(expanded ? 1 : 0);
  useEffect(() => {
    if (reduced) { progress.setValue(expanded ? 1 : 0); return; }
    const animation = Animated.timing(progress, { toValue: expanded ? 1 : 0, duration: 170, useNativeDriver: true });
    animation.start(); return () => animation.stop();
  }, [expanded, progress, reduced]);
  useEffect(() => {
    if (!expanded || tutorial.active) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => subscription.remove();
  }, [expanded, onClose, tutorial.active]);
  useEffect(() => { if (tutorial.active && tutorial.step.id !== 'add') onClose(); }, [tutorial.active, tutorial.step.id, onClose]);
  return <View pointerEvents="box-none" style={StyleSheet.absoluteFill} accessibilityViewIsModal={expanded && !tutorial.active}>
    {expanded && <>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Cerrar menú de registro")} disabled={tutorial.active} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: tutorial.active ? 'transparent' : C.overlay }]} />
      <Animated.View style={{ position: 'absolute', right: 22, bottom: 94, width: 224, borderRadius: 22, padding: 8, backgroundColor: C.surface, elevation: 9, boxShadow: `0 8px 28px ${C.shadow}`, opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
        {[{ kind: 'transaction', label: t("Registrar gasto"), icon: 'arrow-up-outline', color: C.expense }, { kind: 'income', label: t("Registrar ingreso"), icon: 'arrow-down-outline', color: C.accent }].map(option => <TutorialTarget key={option.kind} id={option.kind === 'transaction' ? 'record-expense' : 'record-income'} enabled={guideEnabled && option.kind === 'transaction'}><Pressable disabled={!tutorial.canOpen(option.kind)} accessibilityRole="button" onPress={() => { if (!tutorial.canOpen(option.kind)) return; onClose(); onCreate(option.kind as 'transaction' | 'income'); }} style={({ pressed }) => [s.row, { gap: 12, minHeight: 62, paddingHorizontal: 12, borderRadius: 16, backgroundColor: pressed ? C.bg : C.surface }]}><View style={{ backgroundColor: `${option.color}18`, padding: 10, borderRadius: 13 }}><Icon name={option.icon} color={option.color} size={21} /></View><Text style={{ fontSize: 14, fontWeight: '500' }}>{option.label}</Text></Pressable></TutorialTarget>)}
      </Animated.View>
    </>}
    <TutorialTarget id="add" enabled={guideEnabled} style={{ position: 'absolute', right: 22, bottom: 20, width: 62, height: 62 }}><Pressable accessibilityRole="button" accessibilityLabel={expanded ? t("Cerrar registro") : t("Añadir movimiento")} disabled={!tutorial.canUseTarget('add')} accessibilityState={{ expanded, disabled: !tutorial.canUseTarget('add') }} onPress={() => { if (tutorial.canUseTarget('add')) onToggle(); }} style={({ pressed }) => ({ width: 62, height: 62, borderRadius: 23, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', elevation: 5, boxShadow: `0 6px 18px ${C.floatingShadow}`, opacity: pressed ? 0.8 : 1 })}><Animated.View style={{ transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }] }}><Icon name="add-outline" size={30} color={C.onAccent} /></Animated.View></Pressable></TutorialTarget>
  </View>;
}
