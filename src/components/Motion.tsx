import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, useAnimatedValue, type ViewStyle } from 'react-native';

const ReducedMotion = createContext(true);
const Foreground = createContext(true);
export function MotionProvider({ children }: { children: ReactNode }) {
  const [reduced, setReduced] = useState(true);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const appState = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => { mounted = false; listener.remove(); appState.remove(); };
  }, []);
  return <ReducedMotion.Provider value={reduced}><Foreground.Provider value={foreground}>{children}</Foreground.Provider></ReducedMotion.Provider>;
}
export function useReducedMotion() { return useContext(ReducedMotion); }
export function QuietMotion({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  return <ReducedMotion.Provider value={enabled || reduced}>{children}</ReducedMotion.Provider>;
}
export function ShakeHint({ children, active = true, triggerKey = '', delay = 0, style }: { children: ReactNode; active?: boolean; triggerKey?: string; delay?: number; style?: ViewStyle }) {
  const reduced = useReducedMotion(); const foreground = useContext(Foreground); const value = useAnimatedValue(0);
  useEffect(() => {
    if (reduced || !active || !foreground) { value.setValue(0); return; }
    // One native loop includes a short shake followed by a quiet pause.
    const animation = Animated.loop(Animated.timing(value, { toValue: 1, duration: 3000, delay, easing: Easing.linear, useNativeDriver: true, isInteraction: false }), { iterations: -1 });
    animation.start(); return () => { animation.stop(); value.setValue(0); };
  }, [active, delay, foreground, reduced, triggerKey, value]);
  const inputRange = [0, 0.025, 0.055, 0.083, 0.108, 0.132, 1];
  return <Animated.View style={[style, { transform: [{ translateX: value.interpolate({ inputRange, outputRange: [0, -2, 2, -1.1, 0.6, 0, 0] }) }, { rotate: value.interpolate({ inputRange, outputRange: ['0deg', '-0.3deg', '0.3deg', '-0.165deg', '0.09deg', '0deg', '0deg'] }) }] }]}>{children}</Animated.View>;
}
export function FadeContent({ children, changeKey, style }: { children: ReactNode; changeKey: string; style?: ViewStyle }) {
  const reduced = useReducedMotion(); const progress = useAnimatedValue(1); const previousKey = useRef(changeKey);
  useEffect(() => {
    const changed = previousKey.current !== changeKey; previousKey.current = changeKey;
    if (reduced || !changed) { progress.setValue(1); return; }
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start(); return () => animation.stop();
  }, [changeKey, progress, reduced]);
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>{children}</Animated.View>;
}
export function GrowingBar({ percent, color, track }: { percent: number; color: string; track: string }) {
  const reduced = useReducedMotion(); const value = useAnimatedValue(percent);
  useEffect(() => {
    if (reduced) { value.setValue(percent); return; }
    const animation = Animated.timing(value, { toValue: percent, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: false }); animation.start();
    return () => animation.stop();
  }, [percent, reduced, value]);
  return <Animated.View style={{ height: 7, backgroundColor: track, borderRadius: 4, overflow: 'hidden' }}><Animated.View style={{ height: 7, backgroundColor: color, borderRadius: 4, width: value.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) }} /></Animated.View>;
}

export function GrowingColumn({ percent, color }: { percent: number; color: string }) {
  const reduced = useReducedMotion(); const value = useAnimatedValue(reduced ? percent : 0);
  useEffect(() => {
    if (reduced) { value.setValue(percent); return; }
    const animation = Animated.timing(value, { toValue: percent, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    animation.start(); return () => animation.stop();
  }, [percent, reduced, value]);
  return <Animated.View style={{ width: 12, borderRadius: 6, backgroundColor: color, height: value.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) }} />;
}
