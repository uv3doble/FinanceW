import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode } from 'react';
import { Animated, useAnimatedValue, Pressable, Text as NativeText, View, type TextProps, type ViewStyle } from 'react-native';
import { useReducedMotion } from './Motion';

import { useTheme } from '../state/ThemeProvider';

export { useTheme } from '../state/ThemeProvider';
export const FONT = 'FinanceWOutfit';
export function Text({ style, ...props }: TextProps) {
  const { C } = useTheme();
 return <NativeText {...props} style={[{ fontFamily: FONT, color: C.ink }, style]} />; }
export type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, size = 22, color }: { name: string; size?: number; color?: string }) {
  const { C } = useTheme();
 return <Ionicons name={name as IconName} size={size} color={color ?? C.ink} />; }
export function Button({ children, onPress, secondary = false, disabled = false }: { children: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  const { C, s } = useTheme();

  const reduced = useReducedMotion(); const scale = useAnimatedValue(1);
  function feedback(pressed: boolean) { if (!reduced) Animated.timing(scale, { toValue: pressed ? 0.97 : 1, duration: 120, useNativeDriver: true }).start(); }
  return <Animated.View style={{ transform: [{ scale }] }}><Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} onPressIn={() => feedback(true)} onPressOut={() => feedback(false)} style={({ pressed }) => [s.button, secondary && { backgroundColor: C.soft }, { opacity: disabled ? 0.4 : pressed ? 0.76 : 1 }]}><Text style={[s.buttonText, secondary && { color: C.ink }]}>{children}</Text></Pressable></Animated.View>;
}
export function IconButton({ name, onPress, label, disabled = false }: { name: string; onPress: () => void; label: string; disabled?: boolean }) {
  const { s } = useTheme();
 return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.iconButton, { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}><Icon name={name} /></Pressable>; }
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { s } = useTheme();
 return <View style={[s.card, style]}>{children}</View>; }
export function Section({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  const { s } = useTheme();
 return <View style={s.section}><Text style={s.sectionTitle}>{title}</Text>{action && <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={s.link}>{action}</Text></Pressable>}</View>; }
