import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState, BackHandler, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ViewInstance, type ViewProps } from 'react-native';
import Svg, { Defs, Mask, Rect as SvgRect } from 'react-native-svg';
import { router, usePathname } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TUTORIAL_GROUPS, advanceTutorial, canNavigateTutorial, canOpenTutorialForm, canUseTutorialTarget, readTutorial, skipTutorialAction, spotlightRect, tutorialInteraction, tutorialSteps, tutorialTab, tutorialShields, type Rect, type TutorialEvent, type TutorialId, type TutorialProgress } from '../domain/tutorial';
import { FINANCE_STORAGE_KEY, useFinance } from './FinanceProvider';
import { useLocale } from './LocaleProvider';
import { Icon, Text, useTheme } from '../components/ui';
import { QuietMotion } from '../components/Motion';

type Target = { node: ViewInstance; reveal?: (delta: number) => void };
type TutorialContext = {
  active: boolean; step: typeof tutorialSteps[number]; index: number; pathname: string; targetId?: TutorialId;
  start: () => boolean; skip: () => void; previous: () => void; continueStep: () => void;
  canUseTarget: (id?: TutorialId) => boolean; canOpen: (mode: string) => boolean; canNavigate: (route: string) => boolean;
  interact: (event: TutorialEvent) => void; refresh: () => void; setMenuOpen: (open: boolean) => void;
  beginScroll: () => void; endScroll: () => void;
  register: (id: TutorialId, target: Target) => () => void;
};
const Context = createContext<TutorialContext | null>(null);
const KEY = `${FINANCE_STORAGE_KEY}.tutorial.v2`;
const GUIDE_BG = '#F8F9FC'; const GUIDE_INK = '#202632'; const GUIDE_MUTED = '#566174';
type Measurement = { key: string; frame: Rect; focus: Rect | null; tab: Rect | null; dock: Rect | null };
export function TutorialProvider({ children }: { children: ReactNode }) {
  const { data, close, mode } = useFinance(); const { t, language } = useLocale();
  const insets = useSafeAreaInsets(); const dimensions = useWindowDimensions(); const pathname = usePathname();
  const [progress, setProgress] = useState(() => {
    try { return readTutorial(Storage.getItemSync(KEY) ?? Storage.getItemSync(`${FINANCE_STORAGE_KEY}.tutorial.v1`)); } catch { return null; }
  });
  const progressRef = useRef(progress); const previousMode = useRef(mode);
  const active = data.onboarded && progress?.status === 'active'; const index = progress?.step ?? 0; const step = tutorialSteps[index];
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const targetId = step.id === 'add' && menuOpen ? 'record-expense' : step.target;
  const targets = useRef(new Map<TutorialId, Target>()); const root = useRef<ViewInstance>(null);
  const [revision, revise] = useState(0); const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  const revealedFor = useRef('');
  const measurementKey = `${step.id}:${targetId}:${pathname}:${dimensions.width}:${dimensions.height}:${language}`;
  const current = measurement?.key === measurementKey ? measurement : null;
  const refresh = useCallback(() => {
    if (!active || refreshTimer.current) return;
    refreshTimer.current = setTimeout(() => { refreshTimer.current = null; revise(value => value + 1); }, 32);
  }, [active]);
  const beginScroll = useCallback(() => { if (active) setScrolling(true); }, [active]);
  const endScroll = useCallback(() => { setScrolling(false); refresh(); }, [refresh]);
  useEffect(() => () => { if (refreshTimer.current) clearTimeout(refreshTimer.current); }, []);
  const save = useCallback((next: TutorialProgress) => {
    try { Storage.setItemSync(KEY, JSON.stringify(next)); progressRef.current = next; setProgress(next); setMenuOpen(false); setScrolling(false); return true; }
    catch { Alert.alert(t('No se guardó el tutorial'), t('Inténtalo de nuevo.')); return false; }
  }, [t]);
  const start = useCallback(() => {
    const saved = save({ version: 2, status: 'active', step: 0 });
    if (saved) { revealedFor.current = ''; close(); if (pathname !== '/') router.navigate('/'); }
    return saved;
  }, [save, close, pathname]);
  const interact = useCallback((event: TutorialEvent) => {
    const progress = progressRef.current; if (!progress) return;
    const next = tutorialInteraction(progress, event); if (next !== progress) save(next);
  }, [save]);
  const skip = useCallback(() => {
    if (!progressRef.current) return;
    const next: TutorialProgress = { ...progressRef.current, status: 'skipped' };
    // Exit immediately even when persisting the preference fails.
    if (!save(next)) { progressRef.current = next; setProgress(next); setMenuOpen(false); setScrolling(false); }
  }, [save]);
  const canUseTarget = useCallback((id?: TutorialId) => !active || canUseTutorialTarget(progress, id, menuOpen), [active, progress, menuOpen]);
  const canOpen = useCallback((mode: string) => !active || canOpenTutorialForm(progress, mode), [active, progress]);
  const canNavigate = useCallback((route: string) => !active || canNavigateTutorial(progress, route), [active, progress]);
  const continueStep = useCallback(() => {
    const progress = progressRef.current; if (!progress) return;
    const step = tutorialSteps[progress.step];
    if (save(skipTutorialAction(progress)) && step.destination) router.navigate(step.destination);
  }, [save]);
  const previous = useCallback(() => {
    const progress = progressRef.current; if (!progress) return;
    let next = advanceTutorial(progress, -1);
    if (tutorialSteps[next.step].action === 'form') next = advanceTutorial(next, -1);
    if (save(next) && pathname !== tutorialSteps[next.step].route) router.navigate(tutorialSteps[next.step].route);
  }, [save, pathname]);
  const register = useCallback((id: TutorialId, target: Target) => {
    targets.current.set(id, target); refresh();
    return () => { if (targets.current.get(id) === target) { targets.current.delete(id); refresh(); } };
  }, [refresh]);
  useEffect(() => {
    const previous = previousMode.current; previousMode.current = mode;
    if (!active || previous === mode) return;
    const timer = setTimeout(() => {
      if (mode) interact({ type: 'form-open', mode });
      else if (previous) interact({ type: 'form-close', mode: previous });
    }, 0);
    return () => clearTimeout(timer);
  }, [active, mode, interact]);
  useEffect(() => {
    if (!active || step.action !== 'navigate' || pathname !== step.destination) return;
    const timer = setTimeout(() => interact({ type: 'navigate', route: pathname }), 0);
    return () => clearTimeout(timer);
  }, [active, step, pathname, interact]);
  useEffect(() => {
    if (!active || mode || pathname === step.route || pathname === step.destination) return;
    const timer = setTimeout(() => router.replace(step.route), 0);
    return () => clearTimeout(timer);
  }, [active, mode, pathname, step]);
  useEffect(() => {
    if (!active || mode) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => listener.remove();
  }, [active, mode]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => listener.remove();
  }, [refresh]);
  useLayoutEffect(() => {
    if (!active || mode || pathname !== step.route) return;
    let cancelled = false; let attempts = 0; let timer: ReturnType<typeof setTimeout>;
    function retry() { if (!cancelled && ++attempts < 8) timer = setTimeout(measure, 70); }
    function measure() {
      const target = targetId && targets.current.get(targetId); const dock = targets.current.get('coach'); const tab = targets.current.get(tutorialTab(pathname));
      if (cancelled) return;
      if (!root.current || !dock || !tab) { retry(); return; }
      root.current.measureInWindow((x, y, width, height) => {
        if (cancelled) return;
        if (!width || !height) { retry(); return; }
        const frame = { x, y, width, height };
        dock.node.measureInWindow((dx, dy, dw, dh) => {
          if (cancelled) return;
          if (dw <= 0 || dh <= 0) { retry(); return; }
          tab.node.measureInWindow((nx, ny, nw, nh) => {
            if (cancelled) return;
            if (nw <= 0 || nh <= 0) { retry(); return; }
            if (!target) {
              setMeasurement({ key: measurementKey, frame, focus: null, tab: spotlightRect({ x: nx, y: ny, width: nw, height: nh }, frame), dock: spotlightRect({ x: dx, y: dy, width: dw, height: dh }, frame) });
              retry(); return;
            }
            target.node.measureInWindow((tx, ty, tw, th) => {
              if (cancelled) return;
              if (tw <= 0 || th <= 0 || ![tx, ty, tw, th].every(Number.isFinite)) { retry(); return; }
              const revealKey = `${step.id}:${pathname}`;
              if (revealedFor.current !== revealKey) {
                revealedFor.current = revealKey;
                if (target.reveal && (ty < y + insets.top + 16 || ty + th > dy - 8)) {
                  target.reveal(ty - y - insets.top - 24); timer = setTimeout(measure, 70); return;
                }
              }
              // Content highlights stop at the dock; tabs stay in the full frame.
              const contentFrame = targetId?.startsWith('tab-') ? frame : { ...frame, height: Math.max(0, dy - y - 5) };
              const next = { key: measurementKey, frame, focus: spotlightRect({ x: tx, y: ty, width: tw, height: th }, contentFrame), tab: spotlightRect({ x: nx, y: ny, width: nw, height: nh }, frame), dock: spotlightRect({ x: dx, y: dy, width: dw, height: dh }, frame) };
              setMeasurement(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
            });
          });
        });
      });
    }
    timer = setTimeout(measure, 32);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, mode, step, targetId, pathname, measurementKey, revision, insets.top]);
  const value = useMemo(() => ({ active, step, index, pathname, targetId, start, skip, previous, continueStep, canUseTarget, canOpen, canNavigate, interact, refresh, beginScroll, endScroll, setMenuOpen, register }), [active, step, index, pathname, targetId, start, skip, previous, continueStep, canUseTarget, canOpen, canNavigate, interact, refresh, beginScroll, endScroll, register]);
  const shields = active && !mode && current?.dock ? tutorialShields(current.frame.width, current.frame.height, [current.dock, ...(current.focus && canUseTarget(targetId) ? [current.focus] : [])]) : [];
  const showFocus = active && !scrolling && !mode && pathname === step.route && current?.focus && current.dock && current.tab;
  return <Context.Provider value={value}><View ref={root} nativeID="savia-tour-root" collapsable={false} style={{ flex: 1 }} onLayout={refresh}>
    <QuietMotion enabled={active}>{children}</QuietMotion>
    {active && !mode && current?.dock && <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {showFocus && <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible={false}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none"><Defs><Mask id="tutorial-spotlight" maskUnits="userSpaceOnUse" x={0} y={0} width={current.frame.width} height={current.frame.height}>
        <SvgRect width="100%" height="100%" fill="white" />{[current.focus, current.tab, current.dock].map((rect, index) => rect && <SvgRect key={index} {...rect} rx={index === 2 ? 0 : 18} fill="black" />)}
      </Mask></Defs><SvgRect width="100%" height="100%" fill="#000" opacity={0.35} mask="url(#tutorial-spotlight)" /></Svg>
      <View style={{ position: 'absolute', left: current.focus!.x, top: current.focus!.y, width: current.focus!.width, height: current.focus!.height, borderWidth: 2, borderColor: '#FFFFFF', borderRadius: 18 }} />
      </View>}
      {shields.map((rect, index) => <Pressable key={index} testID="tutorial-touch-shield" accessible={false} onPress={() => {}} style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.width, height: rect.height }} />)}
    </View>}
  </View></Context.Provider>;
}
export function useTutorial() { const value = useContext(Context); if (!value) throw new Error('TutorialProvider required'); return value; }
export function TutorialTarget({ id, enabled = true, reveal, children, onLayout, ...props }: ViewProps & { id: TutorialId; enabled?: boolean; reveal?: (delta: number) => void; children: ReactNode }) {
  const { register, refresh, canUseTarget } = useTutorial(); const ref = useRef<ViewInstance>(null);
  const allowed = id === 'coach' || canUseTarget(id);
  useLayoutEffect(() => { if (enabled && ref.current) return register(id, { node: ref.current, reveal }); }, [enabled, id, register, reveal]);
  return <View {...props} pointerEvents={allowed ? props.pointerEvents ?? 'auto' : 'none'} accessibilityElementsHidden={!allowed} importantForAccessibility={allowed ? 'auto' : 'no-hide-descendants'} nativeID={`guide-${id}`} ref={ref} collapsable={false} onLayout={event => { onLayout?.(event); refresh(); }}>{children}</View>;
}
export function TutorialCoach() {
  const { active, step, index, previous, continueStep } = useTutorial(); const { t } = useLocale(); const dimensions = useWindowDimensions();
  if (!active) return null;
  const optional = step.action === 'open';
  return <TutorialTarget id="coach" style={{ height: step.id === 'review' ? 226 : Math.min(190, Math.max(160, Math.round(dimensions.height * 0.22))), backgroundColor: GUIDE_BG, borderTopWidth: 1, borderColor: '#DDE2EB', paddingHorizontal: 16, paddingVertical: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 34 }}><Text style={{ color: GUIDE_INK, fontSize: 16, fontWeight: '600', flex: 1 }}>{t(step.title)}</Text><TutorialSkipButton color={GUIDE_MUTED} /></View>
    <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}><Text style={{ color: GUIDE_MUTED, fontSize: 13, lineHeight: 18 }}>{t(step.body)}</Text></ScrollView>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}><View style={{ flexDirection: 'row', alignItems: 'center' }}>{index > 0 && <Pressable accessibilityRole="button" accessibilityLabel={t('Anterior')} onPress={previous} style={{ width: 40, height: 44, justifyContent: 'center' }}><Icon name="arrow-back-outline" color={GUIDE_INK} size={18} /></Pressable>}<Text style={{ color: GUIDE_MUTED, fontSize: 11 }}>{t('Tutorial')} · {step.group}/{TUTORIAL_GROUPS}</Text></View><Pressable accessibilityRole="button" onPress={continueStep} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, backgroundColor: optional ? '#E9EDF4' : GUIDE_INK, borderRadius: 12 }}><Text style={{ color: optional ? GUIDE_INK : '#FFFFFF', fontSize: 13, fontWeight: '500' }}>{t(index === tutorialSteps.length - 1 ? 'Terminar' : optional ? 'Ahora no' : 'Continuar')}</Text></Pressable></View>
  </TutorialTarget>;
}
export function TutorialFormHint() {
  const { active, step } = useTutorial(); const { mode } = useFinance(); const { t } = useLocale();
  if (!active || step.action !== 'form' || !mode || !step.modes?.includes(mode)) return null;
  return <View style={{ marginTop: 18, padding: 14, borderRadius: 16, backgroundColor: GUIDE_BG }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ color: GUIDE_INK, fontSize: 13, fontWeight: '600', flex: 1 }}>{t(step.title)} · {step.group}/{TUTORIAL_GROUPS}</Text></View><Text style={{ color: GUIDE_MUTED, fontSize: 13, lineHeight: 19 }}>{t(step.body)}</Text></View>;
}

export function TutorialSkipButton({ color }: { color?: string }) {
  const { active, skip } = useTutorial(); const { t } = useLocale(); const { C } = useTheme();
  if (!active) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel={t('Omitir tutorial')} onPress={skip} style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' }}><Text style={{ color: color ?? C.accent, fontSize: 13, fontWeight: '500' }}>{t('Omitir')}</Text></Pressable>;
}
