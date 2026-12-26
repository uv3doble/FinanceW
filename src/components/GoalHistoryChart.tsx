import { View } from 'react-native';
import Svg, { Circle, Line, Path, Polyline } from 'react-native-svg';
import { goalTimeline } from '../domain/goals';
import { money } from '../domain/finance';
import type { Goal } from '../domain/ledger';
import { useLocale } from '../state/LocaleProvider';
import { Card, Text, useTheme } from './ui';
export function GoalHistoryChart({ goal, currency }: { goal: Goal; currency: string }) {
  const { t, locale } = useLocale(); const { C, s } = useTheme(); const timeline = goalTimeline(goal);
  const max = Math.max(goal.target, goal.saved, ...timeline.map(point => point.amount), 1);
  const points = timeline.map((point, index) => ({ x: 16 + (timeline.length === 1 ? 0 : index / (timeline.length - 1) * 288), y: 118 - point.amount / max * 100 }));
  const last = points.at(-1)!; const coordinates = points.map(point => `${point.x},${point.y}`).join(' ');
  const targetY = 118 - goal.target / max * 100;
  return <Card style={{ marginTop: 15 }}><View style={s.between}><Text style={s.sectionTitle}>{t('Evolución del ahorro')}</Text><Text style={[s.muted, { fontSize: 10 }]}>{t('Aportes y retiros')}</Text></View>
    <View accessible accessibilityRole="image" accessibilityLabel={t('Progreso de {name}: {saved} de {target}', { name: goal.name, saved: money(goal.saved, currency), target: money(goal.target, currency) })}>
      <View style={[s.between, { marginTop: 16 }]}><Text style={[s.muted, { fontSize: 10 }]}>{t('Objetivo')}</Text><Text style={[s.muted, { fontSize: 11 }]}>{money(goal.target, currency)}</Text></View>
      <Svg width="100%" height={140} viewBox="0 0 320 140" accessible={false}><Line x1={16} x2={304} y1={targetY} y2={targetY} stroke={C.muted} strokeDasharray="4 5" strokeOpacity={0.5} /><Line x1={16} x2={304} y1={118} y2={118} stroke={C.track} />
        {points.length > 1 && <><Path d={`M${coordinates.replace(/ /g, ' L')} L${last.x},118 L16,118 Z`} fill={goal.color} fillOpacity={0.12} /><Polyline points={coordinates} stroke={goal.color} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" /></>}
        <Circle cx={last.x} cy={last.y} r={5} fill={goal.color} />
      </Svg>
      <View style={s.between}><Text style={[s.muted, { fontSize: 10 }]}>{t('Inicio')}</Text><Text style={{ color: goal.color, fontSize: 12, fontWeight: '500' }}>{money(goal.saved, currency)}</Text></View>
      {timeline.length > 1 && <Text style={[s.muted, { fontSize: 10, marginTop: 8 }]}>{t('Último movimiento: {date}', { date: new Date(`${timeline.at(-1)!.date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' }) })}</Text>}
    </View>
  </Card>;
}
