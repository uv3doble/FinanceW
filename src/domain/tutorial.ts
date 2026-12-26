export type TutorialRoute = '/' | '/activity' | '/recurring' | '/review' | '/categories';
export type TutorialTargetId = 'balance' | 'period' | 'activity' | 'reports' | 'add' | 'record-expense' | 'record-income' | 'recurring' | 'review' | 'categories' | 'settings' | 'goals-link' | 'coach' | `tab-${'home' | 'activity' | 'recurring' | 'review' | 'categories'}`;
type Step = { id: string; section: string; area: string; icon: string; route: TutorialRoute; group: number; title: string; body: string; action: 'balance' | 'period' | 'navigate' | 'read' | 'open' | 'form'; target?: TutorialTargetId; destination?: TutorialRoute; modes?: readonly string[] };
export const tutorialSteps: readonly Step[] = [
  { id: 'balance', section: 'Inicio', area: 'Saldo Total', icon: 'grid-outline', route: '/', group: 1, target: 'balance', action: 'balance', title: 'Mira tu saldo', body: 'Toca el ojo para mostrar tu saldo total.' },
  { id: 'period', section: 'Inicio', area: 'Ingresos y gastos', icon: 'grid-outline', route: '/', group: 1, target: 'period', action: 'period', title: 'Prueba otro mes', body: 'Toca la flecha o el calendario para consultar los ingresos y gastos de otro mes.' },
  { id: 'to-activity', section: 'Movimientos', area: 'Movimientos', icon: 'bar-chart-outline', route: '/', destination: '/activity', group: 2, target: 'tab-activity', action: 'navigate', title: 'Vamos a Movimientos', body: 'Pulsa Movimientos en la barra inferior para conocer tus informes.' },
  { id: 'reports', section: 'Movimientos', area: 'Informe del período', icon: 'bar-chart-outline', route: '/activity', group: 2, target: 'reports', action: 'read', title: 'Explora tus informes', body: 'Elige un mes o dos fechas para ver ingresos, gastos y movimientos de tus metas. Pulsa Continuar para seguir.' },
  { id: 'add', section: 'Movimientos', area: 'Añadir movimiento', icon: 'bar-chart-outline', route: '/activity', group: 2, target: 'add', action: 'open', modes: ['transaction'], title: 'Prueba el botón +', body: 'Pulsa + y luego Registrar gasto para abrir el formulario.' },
  { id: 'entry-form', section: 'Movimientos', area: 'Nuevo movimiento', icon: 'bar-chart-outline', route: '/activity', group: 2, action: 'form', modes: ['transaction'], title: 'Tu primer movimiento', body: 'Elige monto, categoría y fecha. Guarda solo si es un movimiento real; también puedes cerrar sin guardar para continuar.' },
  { id: 'to-recurring', section: 'Programados', area: 'Programados', icon: 'calendar-outline', route: '/activity', destination: '/recurring', group: 3, target: 'tab-recurring', action: 'navigate', title: 'Abre Programados', body: 'Pulsa Programados en la barra inferior. Aquí organizarás lo que se repite.' },
  { id: 'recurring', section: 'Programados', area: 'Gastos habituales', icon: 'calendar-outline', route: '/recurring', group: 3, target: 'recurring', action: 'open', modes: ['rule', 'rule-income'], title: 'Crea una programación', body: 'Pulsa Nuevo gasto habitual para ver cómo se programa un gasto que se repite.' },
  { id: 'rule-form', section: 'Programados', area: 'Repetición', icon: 'calendar-outline', route: '/recurring', group: 3, action: 'form', modes: ['rule', 'rule-income'], title: 'Elige cuándo se repite', body: 'Prueba los días y la fecha de inicio. El sueldo va antes de impuestos; los impuestos se registran como gasto. Cierra para seguir.' },
  { id: 'to-review', section: 'Agenda', area: 'Agenda', icon: 'time-outline', route: '/recurring', destination: '/review', group: 4, target: 'tab-review', action: 'navigate', title: 'Abre Agenda', body: 'Pulsa Agenda para ver tus próximos gastos e ingresos y los que ya se registraron.' },
  { id: 'review', section: 'Agenda', area: 'Agenda', icon: 'time-outline', route: '/review', group: 4, target: 'review', action: 'read', title: 'Tu agenda de pagos y cobros', body: 'Cada programación aparece desde que la creas. Al llegar la fecha se registra sola. Toca un registro para cambiar solo esa ocasión o indicar que no ocurrió.' },
  { id: 'to-categories', section: 'Categorías', area: 'Categorías', icon: 'shapes-outline', route: '/review', destination: '/categories', group: 5, target: 'tab-categories', action: 'navigate', title: 'Abre Categorías', body: 'Pulsa Categorías en la barra inferior para organizar tus gastos e ingresos.' },
  { id: 'categories', section: 'Categorías', area: 'Nueva categoría', icon: 'shapes-outline', route: '/categories', group: 5, target: 'categories', action: 'open', modes: ['category', 'category-income'], title: 'Haz una categoría tuya', body: 'Pulsa Nueva categoría para elegir un nombre, un icono y un color.' },
  { id: 'category-form', section: 'Categorías', area: 'Nueva categoría', icon: 'shapes-outline', route: '/categories', group: 5, action: 'form', modes: ['category', 'category-income'], title: 'Prueba los iconos', body: 'Busca un icono y elige un color. Puedes guardar tu categoría o cerrar sin guardar para seguir.' },
  { id: 'to-home', section: 'Inicio', area: 'Inicio', icon: 'grid-outline', route: '/categories', destination: '/', group: 6, target: 'tab-home', action: 'navigate', title: 'Vuelve a Inicio', body: 'Pulsa Inicio. Nos queda conocer Ajustes.' },
  { id: 'settings', section: 'Inicio', area: 'Ajustes', icon: 'grid-outline', route: '/', group: 6, target: 'settings', action: 'open', modes: ['settings'], title: 'Abre Ajustes', body: 'Pulsa el icono de ajustes de arriba para cambiar el idioma o la apariencia.' },
  { id: 'settings-form', section: 'Ajustes', area: 'Apariencia', icon: 'options-outline', route: '/', group: 6, action: 'form', modes: ['settings'], title: 'FinanceW, a tu manera', body: 'Prueba el idioma y los colores. Cierra Ajustes para seguir. Desde aquí puedes repetir la guía cuando quieras.' },
  { id: 'goals-link', section: 'Inicio', area: 'Metas', icon: 'flag-outline', route: '/', group: 7, target: 'goals-link', action: 'read', title: 'Metas de ahorro', body: 'Desde Metas puedes crear objetivos y apartar dinero. Cada aporte reduce el disponible y mantiene tu Saldo Total. Puedes retirar lo apartado cuando lo necesites.' },
];
export const TUTORIAL_GROUPS = tutorialSteps[tutorialSteps.length - 1].group;
export type TutorialId = TutorialTargetId;
export type TutorialProgress = { version: 2; status: 'active' | 'completed' | 'skipped'; step: number };
export type TutorialEvent = { type: 'balance' | 'period' } | { type: 'navigate'; route: string } | { type: 'form-open' | 'form-close'; mode: string };
export function readTutorial(raw: string | null): TutorialProgress | null {
  try {
    const value = JSON.parse(raw ?? 'null');
    if (value?.version === 1 && ['active', 'completed', 'skipped'].includes(value.status)) return { version: 2, status: value.status, step: 0 };
    if (value?.version !== 2 || !['active', 'completed', 'skipped'].includes(value.status) || !Number.isInteger(value.step) || value.step < 0 || value.step >= tutorialSteps.length) return null;
    // Native forms close when the app is restarted. Resume at their opening control.
    return { version: 2, status: value.status, step: value.status === 'active' && tutorialSteps[value.step].action === 'form' ? value.step - 1 : value.step };
  } catch { return null; }
}
export function advanceTutorial(progress: TutorialProgress, direction: -1 | 1): TutorialProgress {
  if (progress.status !== 'active') return progress;
  if (progress.step === tutorialSteps.length - 1 && direction === 1) return { ...progress, status: 'completed' };
  return { ...progress, step: Math.max(0, progress.step + direction) };
}
export function tutorialInteraction(progress: TutorialProgress, event: TutorialEvent): TutorialProgress {
  if (progress.status !== 'active') return progress;
  const step = tutorialSteps[progress.step];
  const matches = (event.type === 'balance' || event.type === 'period') ? step.action === event.type
    : event.type === 'navigate' ? step.action === 'navigate' && step.destination === event.route
      : 'mode' in event && step.modes?.includes(event.mode) && (event.type === 'form-open' ? step.action === 'open' : step.action === 'form');
  return matches ? advanceTutorial(progress, 1) : progress;
}
export function skipTutorialAction(progress: TutorialProgress): TutorialProgress {
  const next = advanceTutorial(progress, 1);
  return next.status === 'active' && tutorialSteps[next.step].action === 'form' ? advanceTutorial(next, 1) : next;
}
export function tutorialTab(route: string): TutorialTargetId {
  return route === '/' ? 'tab-home' : route === '/activity' ? 'tab-activity' : route === '/recurring' ? 'tab-recurring' : route === '/review' ? 'tab-review' : 'tab-categories';
}
export function canUseTutorialTarget(progress: TutorialProgress | null, target: TutorialId | undefined, menuOpen = false) {
  if (progress?.status !== 'active') return true;
  const step = tutorialSteps[progress.step];
  const expected = step.id === 'add' && menuOpen ? 'record-expense' : step.target;
  return !!target && target === expected && !['read', 'form'].includes(step.action);
}
export function canOpenTutorialForm(progress: TutorialProgress | null, mode: string) {
  if (progress?.status !== 'active') return true;
  const step = tutorialSteps[progress.step];
  return step.action === 'open' && !!step.modes?.includes(mode);
}
export function canNavigateTutorial(progress: TutorialProgress | null, route: string) {
  return progress?.status !== 'active' || tutorialSteps[progress.step].action === 'navigate' && tutorialSteps[progress.step].destination === route;
}
export type Rect = { x: number; y: number; width: number; height: number };
// Partition the screen around allowed regions. Touches go to actual controls in
// the holes; transparent shields catch every other touch, including gestures.
export function tutorialShields(width: number, height: number, allowed: Rect[]): Rect[] {
  const regions = allowed.map(rect => ({ x: Math.max(0, rect.x), y: Math.max(0, rect.y), right: Math.min(width, rect.x + rect.width), bottom: Math.min(height, rect.y + rect.height) })).filter(rect => rect.right > rect.x && rect.bottom > rect.y);
  const edges = [...new Set([0, height, ...regions.flatMap(rect => [rect.y, rect.bottom])])].sort((a, b) => a - b);
  const blocked: Rect[] = [];
  for (let index = 0; index < edges.length - 1; index++) {
    const y = edges[index], bottom = edges[index + 1]; let left = 0;
    const intervals = regions.filter(rect => rect.y <= y && rect.bottom >= bottom).sort((a, b) => a.x - b.x);
    for (const interval of intervals) { if (interval.x > left) blocked.push({ x: left, y, width: interval.x - left, height: bottom - y }); left = Math.max(left, interval.right); }
    if (left < width) blocked.push({ x: left, y, width: width - left, height: bottom - y });
  }
  return blocked;
}
export function spotlightRect(target: Rect, frame: Rect): Rect | null {
  const left = Math.max(4, target.x - frame.x - 4); const top = Math.max(4, target.y - frame.y - 4);
  const right = Math.min(frame.width - 4, target.x - frame.x + target.width + 4); const bottom = Math.min(frame.height - 4, target.y - frame.y + target.height + 4);
  return right > left && bottom > top && target.width > 0 && target.height > 0 ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}
