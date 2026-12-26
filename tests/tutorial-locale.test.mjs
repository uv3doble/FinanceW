import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceTutorial, canNavigateTutorial, canOpenTutorialForm, canUseTutorialTarget, readTutorial, tutorialShields, skipTutorialAction, tutorialInteraction, spotlightRect, tutorialSteps } from '../src/domain/tutorial.ts';
import { cadenceLabel, categoryLabel, isLanguage, translate } from '../src/i18n/locale.ts';
import { english } from '../src/i18n/en.ts';
import { applyLedger, defaultCategories, emptyLedger } from '../src/domain/ledger.ts';
import { queryEntries } from '../src/domain/reporting.ts';

test('guide resumes a valid saved step and rejects malformed or incompatible progress', () => {
  const progress = { version: 2, status: 'active', step: 4 };
  assert.deepEqual(readTutorial(JSON.stringify(progress)), progress);
  for (const value of [null, '', '{', 'null', '{}', JSON.stringify({ ...progress, version: 3 }), JSON.stringify({ ...progress, step: -1 }), JSON.stringify({ ...progress, step: tutorialSteps.length }), JSON.stringify({ ...progress, step: 1.5 }), JSON.stringify({ ...progress, status: 'unknown' })]) assert.equal(readTutorial(value), null);
});
test('guide advances, returns, completes and keeps skipped/completed sessions quiet', () => {
  let progress = { version: 2, status: 'active', step: 0 };
  assert.deepEqual(advanceTutorial(progress, -1), progress);
  progress = advanceTutorial(progress, 1); assert.equal(progress.step, 1);
  progress = advanceTutorial(progress, -1); assert.equal(progress.step, 0);
  for (let index = 0; index < tutorialSteps.length; index++) progress = advanceTutorial(progress, 1);
  assert.equal(progress.status, 'completed'); assert.equal(progress.step, tutorialSteps.length - 1);
  assert.equal(advanceTutorial(progress, -1), progress);
  const skipped = { ...progress, status: 'skipped' }; assert.equal(advanceTutorial(skipped, 1), skipped);
  assert.equal(readTutorial(JSON.stringify(skipped)).status, 'skipped');
});
test('spotlight converts window coordinates to the root frame and clips to the screen', () => {
  const frame = { x: 5, y: 24, width: 390, height: 800 };
  assert.deepEqual(spotlightRect({ x: 25, y: 124, width: 100, height: 50 }, frame), { x: 16, y: 96, width: 108, height: 58 });
  assert.deepEqual(spotlightRect({ x: 0, y: 20, width: 450, height: 850 }, frame), { x: 4, y: 4, width: 382, height: 792 });
  assert.equal(spotlightRect({ x: 0, y: 1000, width: 100, height: 50 }, frame), null);
  assert.equal(spotlightRect({ x: 25, y: 124, width: 0, height: 50 }, frame), null);
});
test('content spotlight stops above the reserved guide dock', () => {
  const contentFrame = { x: 0, y: 24, width: 390, height: 500 };
  const clipped = spotlightRect({ x: 20, y: 450, width: 346, height: 150 }, contentFrame);
  assert.ok(clipped.y + clipped.height <= contentFrame.height - 4);
  assert.equal(spotlightRect({ x: 20, y: 600, width: 346, height: 80 }, contentFrame), null);
});
test('both locales cover all guide steps and preserve interpolation values and user text', () => {
  for (const step of tutorialSteps) {
    assert.ok(Object.hasOwn(english, step.title), step.title); assert.ok(Object.hasOwn(english, step.body), step.body);
    assert.ok(Object.hasOwn(english, step.section), step.section); assert.ok(Object.hasOwn(english, step.area), step.area);
    const sections = { '/': 'Inicio', '/activity': 'Movimientos', '/recurring': 'Programados', '/review': 'Agenda', '/categories': 'Categorías' };
    assert.equal(step.section, step.id === 'settings-form' ? 'Ajustes' : sections[step.destination ?? step.route]);
  }
  for (const [source, translated] of Object.entries(english)) {
    assert.ok(translated.trim(), source);
    const placeholders = value => [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
    assert.deepEqual(placeholders(source), placeholders(translated), source);
  }
  assert.equal(translate('en', 'Día {day}', { day: 31 }), 'Day 31');
  assert.equal(translate('es', 'Día {day}', { day: 31 }), 'Día 31');
  assert.equal(translate('en', 'El intervalo debe estar entre 1 y 52.'), 'The interval must be between 1 and 52.');
  assert.equal(translate('en', 'Una nota escrita por mí'), 'Una nota escrita por mí');
  assert.ok(isLanguage('en')); assert.ok(isLanguage('es')); assert.ok(!isLanguage('fr')); assert.ok(!isLanguage(null));
});
test('built-in category labels translate without changing renamed/custom categories or financial data', () => {
  const food = defaultCategories().find(category => category.id === 'food'); const before = JSON.stringify(food);
  assert.equal(categoryLabel(food, 'en'), 'Food'); assert.equal(categoryLabel(food, 'es'), 'Alimentación');
  assert.equal(categoryLabel({ ...food, name: 'Mi comida' }, 'en'), 'Mi comida');
  assert.equal(categoryLabel({ ...food, id: 'custom', system: false }, 'en'), 'Alimentación');
  assert.equal(JSON.stringify(food), before);
});
test('search accepts localized category labels alongside existing notes and canonical data', () => {
  let data = applyLedger(emptyLedger(), { type: 'setup', initial: 0, currency: 'DOP' }, '2026-11-17');
  data = applyLedger(data, { type: 'entry', value: { id: 'e', title: 'Alimentación', category: 'Alimentación', categoryId: 'food', amount: 100, kind: 'expense', date: '2026-11-17', status: 'confirmed', note: 'almuerzo' } }, '2026-11-17');
  const before = JSON.stringify(data);
  assert.equal(queryEntries(data, { search: 'food almuerzo', categoryLabels: { food: 'Food' } }).length, 1);
  assert.equal(queryEntries(data, { search: 'alimentacion' }).length, 1);
  assert.equal(queryEntries(data, { search: 'salary', categoryLabels: { food: 'Food' } }).length, 0);
  assert.equal(JSON.stringify(data), before);
});
test('recurrence labels translate legacy and current schedules without changing their dates', () => {
  const rule = { interval: 1, frequency: 'weekly', weekDays: [1, 3, 0], day: 17 };
  assert.equal(cadenceLabel(rule, 'en'), 'Mon, Wed, Sun'); assert.equal(cadenceLabel(rule, 'es'), 'Lun, Mié, Dom');
  assert.equal(cadenceLabel({ ...rule, frequency: 'semimonthly', monthDays: [8, 23] }, 'en'), 'Twice a month · 8 and 23');
  assert.equal(cadenceLabel({ ...rule, frequency: 'monthly', interval: 2 }, 'en'), 'Every 2 months · Day 17');
  assert.equal(cadenceLabel({ ...rule, frequency: 'daily', interval: 3 }, 'en'), 'Every 3 days');
});

test('guide responds to the real expected action and ignores unrelated interactions', () => {
  const at = id => ({ version: 2, status: 'active', step: tutorialSteps.findIndex(step => step.id === id) });
  let progress = at('balance');
  assert.equal(tutorialInteraction(progress, { type: 'period' }), progress);
  assert.equal(tutorialInteraction(progress, { type: 'balance' }).step, progress.step + 1);
  progress = at('to-activity');
  assert.equal(tutorialInteraction(progress, { type: 'navigate', route: '/categories' }), progress);
  assert.equal(tutorialInteraction(progress, { type: 'navigate', route: '/activity' }).step, progress.step + 1);
  progress = at('add');
  assert.equal(tutorialInteraction(progress, { type: 'form-open', mode: 'settings' }), progress);
  assert.equal(tutorialInteraction(progress, { type: 'form-open', mode: 'transaction' }).step, progress.step + 1);
  progress = at('entry-form');
  assert.equal(tutorialInteraction(progress, { type: 'form-close', mode: 'settings' }), progress);
  assert.equal(tutorialInteraction(progress, { type: 'form-close', mode: 'transaction' }).step, progress.step + 1);
  assert.equal(tutorialSteps[tutorialInteraction(at('settings-form'), { type: 'form-close', mode: 'settings' }).step].id, 'goals-link');
});
test('optional actions skip their form without fabricating or saving financial data', () => {
  for (const id of ['add', 'recurring', 'categories']) {
    const index = tutorialSteps.findIndex(step => step.id === id);
    const progress = { version: 2, status: 'active', step: index };
    const before = JSON.stringify(progress); const next = skipTutorialAction(progress);
    assert.equal(next.step, index + 2); assert.notEqual(tutorialSteps[next.step].action, 'form');
    assert.equal(JSON.stringify(progress), before);
  }
});
test('legacy guide state migrates without resetting finances and interrupted forms resume at their opening control', () => {
  for (const status of ['active', 'completed', 'skipped']) assert.deepEqual(readTutorial(JSON.stringify({ version: 1, status, step: 4 })), { version: 2, status, step: 0 });
  for (let step = 0; step < tutorialSteps.length; step++) if (tutorialSteps[step].action === 'form') {
    const resumed = readTutorial(JSON.stringify({ version: 2, status: 'active', step }));
    assert.equal(resumed.step, step - 1); assert.equal(tutorialSteps[resumed.step].action, 'open');
  }
});

test('guided controls allow only the current action, destination and form', () => {
  const at = id => ({ version: 2, status: 'active', step: tutorialSteps.findIndex(step => step.id === id) });
  assert.equal(canUseTutorialTarget(at('balance'), 'balance'), true);
  assert.equal(canUseTutorialTarget(at('balance'), 'period'), false);
  assert.equal(canUseTutorialTarget(at('reports'), 'reports'), false);
  assert.equal(canUseTutorialTarget(at('add'), 'add'), true);
  assert.equal(canUseTutorialTarget(at('add'), 'add', true), false);
  assert.equal(canUseTutorialTarget(at('add'), 'record-expense', true), true);
  assert.equal(canUseTutorialTarget(at('add'), 'record-income', true), false);
  assert.equal(canNavigateTutorial(at('to-activity'), '/activity'), true);
  assert.equal(canNavigateTutorial(at('to-activity'), '/categories'), false);
  assert.equal(canNavigateTutorial(at('balance'), '/'), false);
  assert.equal(canOpenTutorialForm(at('add'), 'transaction'), true);
  assert.equal(canOpenTutorialForm(at('add'), 'income'), false);
  assert.equal(canOpenTutorialForm(at('add'), 'settings'), false);
  assert.equal(canOpenTutorialForm(at('settings'), 'settings'), true);
  assert.equal(canOpenTutorialForm(at('reports'), 'transaction'), false);
  for (const status of ['skipped', 'completed']) {
    assert.equal(canUseTutorialTarget({ ...at('balance'), status }, 'period'), true);
    assert.equal(canNavigateTutorial({ ...at('balance'), status }, '/categories'), true);
    assert.equal(canOpenTutorialForm({ ...at('balance'), status }, 'settings'), true);
  }
});
test('touch shields cover exactly the area outside the target and always-accessible coach', () => {
  const contains = (rect, x, y) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
  for (const allowed of [[], [{ x: 0, y: 600, width: 390, height: 180 }], [{ x: 20, y: 80, width: 100, height: 50 }, { x: 0, y: 600, width: 390, height: 180 }], [{ x: -20, y: 80, width: 150, height: 70 }, { x: 30, y: 90, width: 150, height: 90 }, { x: 0, y: 600, width: 410, height: 300 }]]) {
    const shields = tutorialShields(390, 800, allowed);
    for (const rect of shields) { assert.ok(rect.width > 0 && rect.height > 0); assert.ok(rect.x >= 0 && rect.y >= 0); assert.ok(rect.x + rect.width <= 390 && rect.y + rect.height <= 800); }
    for (let x = 2.5; x < 390; x += 5) for (let y = 2.5; y < 800; y += 5) assert.equal(shields.filter(rect => contains(rect, x, y)).length, allowed.some(rect => contains(rect, x, y)) ? 0 : 1);
  }
});
