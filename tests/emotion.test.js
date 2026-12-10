import test from 'node:test';
import assert from 'node:assert/strict';
import { EMOTIONS, POSES, emotionOf, poseOf, blendPose, gestureArms, GESTURE_MS } from '../src/emotion.js';
import { createState } from '../src/logic.js';

const ok = { ...createState(0), food: 60, energy: 60, fun: 60 };

test('all 7 emotions have a complete pose with sane ranges', () => {
  assert.equal(EMOTIONS.length, 7);
  for (const e of EMOTIONS) {
    const p = POSES[e];
    for (const k of ['aperture', 'lid', 'lidLow', 'zoomL', 'zoomR']) assert.ok(p[k] >= 0 && p[k] <= 1, `${e}.${k}`);
    assert.equal(p.arms.length, 2);
  }
});

test('brows read right: angry inner-down, sad inner-up, surprised high, curious asymmetric', () => {
  assert.ok(POSES.annoyed.browL > 10 && POSES.annoyed.browR > 10);
  assert.ok(POSES.sad.browL < -10 && POSES.sad.browR < -10);
  assert.ok(POSES.surprised.liftL > 15 && POSES.surprised.aperture === 1);
  assert.notEqual(POSES.curious.liftL, POSES.curious.liftR);
  assert.ok(POSES.sleepy.lid > 0.5);
});

test('needs pick the mood', () => {
  assert.equal(emotionOf(ok), 'neutral');
  assert.equal(emotionOf({ ...ok, food: 90, energy: 90, fun: 90 }), 'happy');
  assert.equal(emotionOf({ ...ok, energy: 20 }), 'sleepy');
  assert.equal(emotionOf({ ...ok, food: 20 }), 'sad');
  assert.equal(emotionOf({ ...ok, fun: 20 }), 'annoyed');
  assert.equal(emotionOf({ ...ok, food: 5, fun: 5 }), 'sad');
  assert.equal(emotionOf({ ...ok, charging: true }), 'sleepy');
  assert.equal(emotionOf(ok, { driving: true }), 'curious');
});

test('a fresh event wins, then fades; preview overrides everything', () => {
  assert.equal(emotionOf(ok, { event: 'poke', eventAt: 1000, now: 1500 }), 'surprised');
  assert.equal(emotionOf(ok, { event: 'poke', eventAt: 1000, now: 9000 }), 'neutral');
  assert.equal(emotionOf({ ...ok, charging: true }, { preview: 'annoyed' }), 'annoyed');
  assert.equal(poseOf('nope'), POSES.neutral);
});

test('blendPose moves toward the target, arrays too', () => {
  const b = blendPose(POSES.neutral, POSES.surprised, 0.5);
  assert.ok(b.liftL > 0 && b.liftL < POSES.surprised.liftL);
  assert.ok(b.arms[0] > POSES.neutral.arms[0] && b.arms[0] < POSES.surprised.arms[0]);
  assert.deepEqual(blendPose(POSES.neutral, POSES.sad, 1), { ...POSES.sad, arms: [...POSES.sad.arms] });
});

test('gestures run for their duration then end', () => {
  for (const [g, d] of Object.entries(GESTURE_MS)) {
    assert.ok(gestureArms(g, d / 2), g);
    assert.equal(gestureArms(g, d + 1), null);
  }
  assert.ok(gestureArms('wave', 700).arms[1] > 0.6); // the waving arm is up
});
