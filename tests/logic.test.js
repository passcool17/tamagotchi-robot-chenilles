import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, tick, catchUp, act, spendDrive, canDrive, deserialize, serialize, CONFIG, worstNeed } from '../src/logic.js';

const T0 = 1_800_000_000_000, MIN = 60_000;

test('needs decay while awake, at their own rates', () => {
  const s = tick(createState(T0), 10 * MIN);
  assert.ok(Math.abs(s.food - (80 - 8)) < 1e-9);
  assert.ok(Math.abs(s.energy - (85 - 4)) < 1e-9);
  assert.ok(Math.abs(s.fun - (75 - 9)) < 1e-9);
});

test('charging refills energy and unplugs itself when full', () => {
  let s = { ...createState(T0), energy: 40, charging: true };
  s = tick(s, 20 * MIN);
  assert.equal(s.energy, 100);
  assert.equal(s.charging, false);
});

test('offline catch-up is capped, slower and never empties a need', () => {
  const s = catchUp({ ...createState(T0), food: 50 }, T0 + 72 * 3600_000);
  assert.ok(s.food >= CONFIG.offlineFloor - 1e-9);
  assert.ok(s.fun >= CONFIG.offlineFloor - 1e-9);
  assert.equal(s.updatedAt, T0 + 72 * 3600_000);
});

test('feed / play / charge actions and refusals', () => {
  const s = createState(T0);
  const fed = act({ ...s, food: 40 }, 'feed', T0);
  assert.equal(fed.ok, true); assert.equal(fed.event, 'eat'); assert.equal(fed.state.food, 68);
  assert.equal(act({ ...s, food: 97 }, 'feed', T0).key, 'refuseFull');
  const played = act(s, 'play', T0);
  assert.equal(played.state.fun, 100); assert.equal(played.state.energy, 75);
  assert.equal(act({ ...s, energy: 5 }, 'play', T0).key, 'refuseTired');
  const on = act(s, 'charge', T0);
  assert.equal(on.state.charging, true);
  assert.equal(act(on.state, 'feed', T0).key, 'refuseCharging');
  assert.equal(act(on.state, 'charge', T0).state.charging, false);
});

test('driving costs energy and is blocked when flat or charging', () => {
  const s = createState(T0);
  assert.ok(spendDrive(s, 1).energy < s.energy);
  assert.equal(canDrive({ ...s, energy: 2 }), false);
  assert.equal(canDrive({ ...s, charging: true }), false);
  assert.equal(canDrive(s), true);
});

test('worstNeed names the lowest need under the threshold', () => {
  assert.equal(worstNeed({ food: 20, energy: 10, fun: 90 }), 'energy');
  assert.equal(worstNeed({ food: 90, energy: 90, fun: 90 }), null);
});

test('save round-trip; bad or foreign data gives a fresh pet', () => {
  const s = { ...createState(T0), food: 33.5, cares: 4 };
  assert.equal(deserialize(serialize(s), T0).food, 33.5);
  assert.equal(deserialize('{nope', T0).food, 80);
  assert.equal(deserialize(JSON.stringify({ v: 99 }), T0).food, 80);
  assert.equal(deserialize(JSON.stringify({ ...s, food: 999, born: T0 + 1e9 }), T0).food, 100);
});
