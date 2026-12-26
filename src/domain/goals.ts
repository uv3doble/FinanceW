import { dayNumber, generalBalance, localDate, reserved, type Goal, type Ledger } from './ledger.ts';

export function goalProgress(goal: Goal) {
  const remaining = Math.max(0, goal.target - goal.saved);
  return { remaining, percent: goal.target > 0 ? Math.max(0, Math.min(100, goal.saved / goal.target * 100)) : 0, completed: goal.saved >= goal.target };
}
export function goalSummary(data: Ledger) {
  const total = generalBalance(data); const saved = reserved(data);
  return { saved, available: Math.max(0, total - saved), uncovered: Math.max(0, saved - Math.max(0, total)), completed: data.goals.filter(goal => goalProgress(goal).completed).length };
}
export function goalDeadline(goal: Goal, asOf = localDate()) {
  if (!goal.deadline) return null;
  const days = dayNumber(goal.deadline) - dayNumber(asOf);
  const { remaining, completed } = goalProgress(goal);
  return { days, overdue: !completed && days < 0, daily: !completed && days >= 0 ? Math.ceil(remaining / (days + 1)) : null };
}
export function goalHistory(goal: Goal) {
  const events = [...(goal.history ?? [])].reverse();
  return { events, previous: goal.saved - events.reduce((sum, event) => sum + event.amount, 0) };
}

export function goalTimeline(goal: Goal) {
  const events = goal.history ?? [];
  let amount = goal.saved - events.reduce((sum, event) => sum + event.amount, 0);
  const points: { date: string | null; amount: number }[] = [{ date: null, amount }];
  for (const event of events) { amount += event.amount; points.push({ date: event.date, amount }); }
  return points;
}
export function goalFundingPreview(data: Ledger, goal: Goal, amount: number, withdrawing: boolean) {
  const available = generalBalance(data) - reserved(data);
  const valid = Number.isSafeInteger(amount) && amount > 0 && (withdrawing ? amount <= goal.saved : amount <= Math.min(goal.target - goal.saved, available));
  return { valid, beforeAvailable: available, afterAvailable: available + (withdrawing ? amount : -amount), beforeSaved: goal.saved, afterSaved: goal.saved + (withdrawing ? -amount : amount) };
}
