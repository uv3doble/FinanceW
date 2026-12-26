import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scheduleCommand } from '../src/domain/scheduleCommand.ts';

const rule = { name: 'Club', amount: 78000, active: true, kind: 'expense' };

test('dictation proposes an exact active match in cents without mutating it', () => {
  for (const text of ['Cambia Club de 780 a 1240', 'Cambia el gasto programado Club de 780 a 1.240 pesos.', 'Change Club from 780 to 1,240']) {
    const proposal = scheduleCommand(text, [rule]);
    assert.deepEqual(proposal, { before: 78000, after: 124000, matches: [rule] });
  }
  assert.equal(rule.amount, 78000);
  assert.equal(scheduleCommand('Cambia Club de 780 a 900,75', [rule]).after, 90075);
});

test('ambiguous, stale, paused or malformed instructions cannot produce a unique proposal', () => {
  const text = 'Cambia Club de 780 a 1240';
  assert.equal(scheduleCommand(text, [rule, { ...rule }]).matches.length, 2);
  assert.deepEqual(scheduleCommand(text, [{ ...rule, active: false }, { ...rule, amount: 40000 }]).matches, []);
  for (const invalid of ['Borra Club', 'Cambia Club de 780 a 0', 'Cambia Club de 780 a 1 2', 'Cambia Club de 780 a 1240 y borra todo']) {
    assert.equal(scheduleCommand(invalid, [rule]), null);
  }
});
