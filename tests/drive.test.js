import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, step, tracksOf, headingOf, wrap, DRIVE } from '../src/drive.js';

const run = (d, input, secs, opts) => { for (let i = 0; i < secs * 60; i++) d = step(d, input, 1 / 60, opts); return d; };
const UP = { x: 0, y: -1 }, DOWN = { x: 0, y: 1 }, LEFT = { x: -1, y: 0 }, RIGHT = { x: 1, y: 0 }, NONE = { x: 0, y: 0 };

test('heading convention: 0 faces the player, up on screen = PI', () => {
  assert.equal(headingOf(0, 1), 0);
  assert.ok(Math.abs(Math.abs(headingOf(0, -1)) - Math.PI) < 1e-9);
  assert.ok(Math.abs(headingOf(1, 0) - Math.PI / 2) < 1e-9);
});

test('pad DOWN while facing the player: rolls forward, comes down the screen, both tracks forward', () => {
  const d0 = createDrive();
  const d = step(d0, DOWN, 1 / 60);
  assert.equal(d.mode, 'forward');
  assert.ok(d.vL > 0 && d.vR > 0);
  assert.ok(run(d0, DOWN, 0.5).z > d0.z);
});

test('pad UP while facing the player: backs up (goes up the screen) without turning, both tracks backward', () => {
  const d0 = createDrive();
  const d = step(d0, UP, 1 / 60);
  assert.equal(d.mode, 'reverse');
  assert.ok(d.vL < 0 && d.vR < 0);
  const e = run(d0, UP, 0.5);
  assert.ok(e.z < d0.z); assert.equal(e.h, 0);
});

test('pad LEFT: turns on the spot first (tracks counter-rotate, no travel), then rolls screen-left', () => {
  const d0 = createDrive();
  const d = step(d0, LEFT, 1 / 60);
  assert.equal(d.mode, 'turn');
  assert.ok(Math.sign(d.vL) === -Math.sign(d.vR) && d.vL !== 0);
  assert.equal(d.x, d0.x); assert.equal(d.z, d0.z);
  const e = run(d0, LEFT, 1.5);
  assert.ok(Math.abs(e.h + Math.PI / 2) < 0.05);
  assert.ok(e.x < d0.x);
});

test('pad RIGHT mirrors LEFT', () => {
  const e = run(createDrive(), RIGHT, 1.5);
  assert.ok(Math.abs(e.h - Math.PI / 2) < 0.05);
  assert.ok(e.x > 0);
});

test('turning toward screen-right while facing the player = his left: left track back, right track forward', () => {
  const t = tracksOf(0, 1);
  assert.ok(t.vL < 0 && t.vR > 0);
});

test('idle: he turns back to face the player, then parks', () => {
  let d = run(createDrive(), LEFT, 1.5);
  d = run(d, NONE, 4);
  assert.ok(Math.abs(wrap(d.h)) < 0.03);
  assert.equal(d.mode, 'stop');
  assert.equal(d.vL, 0);
});

test('walls: stays inside the room and reports a bump', () => {
  const d = run(createDrive(), DOWN, 5);
  assert.ok(d.z <= DRIVE.bounds.zMax);
  assert.equal(d.mode, 'bump');
  assert.equal(d.vL, 0);
});

test('tap-to-go target is reached and cleared', () => {
  let d = { ...createDrive(), target: { x: 0.4, z: 0.8 } };
  d = run(d, NONE, 6);
  assert.equal(d.target, null);
  assert.ok(Math.hypot(d.x - 0.4, d.z - 0.8) < 0.08);
});

test('not allowed (flat battery): no motion', () => {
  const d = run(createDrive(), DOWN, 1, { allowed: false });
  assert.equal(d.z, createDrive().z);
});

test('docked mid-turn: no travel, but he still turns back to face the player', () => {
  let d = run(createDrive(), LEFT, 0.3);
  const pos = { x: d.x, z: d.z };
  d = run(d, NONE, 4, { allowed: false });
  assert.ok(Math.abs(wrap(d.h)) < 0.03);
  assert.equal(d.x, pos.x); assert.equal(d.z, pos.z);
});
