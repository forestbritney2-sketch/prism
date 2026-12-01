import test from 'node:test';
import assert from 'node:assert/strict';
import { createPointerMotion } from './dist/interaction.js';

test('fast movement produces trailing flow, then settles at rest', () => {
  const model = createPointerMotion();
  for (let i = 0; i < 15; i++) model.step(1 / 60, 1, 0);
  assert.ok(model.state.x > .5);
  assert.ok(model.state.flowX < -.2);
  assert.ok(model.state.energy > .2);
  for (let i = 0; i < 600; i++) model.step(1 / 60, 0, 0);
  assert.ok(Math.abs(model.state.x) < .001);
  assert.ok(Math.abs(model.state.flowX) < .001);
  assert.ok(model.state.energy < .001);
});

test('motion remains stable across slow and fast frame rates', () => {
  const results = [30, 60, 120].map(fps => {
    const model = createPointerMotion();
    for (let i = 0; i < fps * 2; i++) model.step(1 / fps, .8, -.5);
    return model.state;
  });
  for (const state of results) {
    assert.ok(Object.values(state).every(Number.isFinite));
    assert.ok(Math.abs(state.x - results[0].x) < .02);
    assert.ok(Math.abs(state.y - results[0].y) < .02);
  }
});

test('reduced motion clears movement and click impulse', () => {
  const model = createPointerMotion();
  model.poke(); model.step(.05, 1, -1);
  const state = model.step(.05, 1, -1, true);
  assert.ok(Object.values(state).every(value => value === 0));
});
