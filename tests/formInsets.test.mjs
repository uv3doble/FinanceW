import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formBottomInset } from '../src/components/formInsets.ts';

test('the save footer ends at the keyboard whether Android resizes the window or not', () => {
  const keyboardTop = 1487;
  for (const height of [2340, 2200, 1487]) {
    assert.equal(height - formBottomInset(height, keyboardTop, 140), keyboardTop);
  }
  assert.equal(formBottomInset(1400, keyboardTop, 140), 0);
});

test('changing keyboards and closing the keyboard never accumulates bottom space', () => {
  assert.equal(formBottomInset(800, 500, 48), 300);
  assert.equal(formBottomInset(800, 450, 48), 350);
  assert.equal(formBottomInset(800, undefined, 48) + 12, 48);
  assert.equal(formBottomInset(800, undefined, 0), 0);
});
