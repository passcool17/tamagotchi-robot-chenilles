// emotion.js — pure: which emotion to show, and the face/arm pose of each emotion.
// Brow angle: degrees, positive = inner end DOWN (angry), negative = inner end UP (sad/worried).
// lift: brow plate raise in px (head space). aperture: iris opening 0..1. lid: top shutter 0 open..1 closed.
// lidLow: bottom shutter (happy squint). zoom: lens tube extension 0..1. tilt: head roll in degrees.
// arms: [left, right] raise 0 (hanging) .. 1 (up high); bend: elbow bend 0..1.
import { CONFIG, average } from './logic.js';

export const EMOTIONS = ['neutral', 'happy', 'sad', 'curious', 'sleepy', 'annoyed', 'surprised'];

const P = (o) => Object.freeze({ browL: 0, browR: 0, liftL: 0, liftR: 0, aperture: 0.55, lid: 0.08, lidLow: 0,
  zoomL: 0, zoomR: 0, tilt: 0, arms: [0.12, 0.12], bend: 0.35, ...o });

export const POSES = Object.freeze({
  neutral:   P({}),
  happy:     P({ browL: -6, browR: -6, liftL: 7, liftR: 7, aperture: 0.72, lid: 0, lidLow: 0.42, tilt: 6, arms: [0.55, 0.55], bend: 0.6 }),
  sad:       P({ browL: -22, browR: -22, liftL: 2, liftR: 2, aperture: 0.38, lid: 0.32, tilt: -9, arms: [0, 0], bend: 0.1 }),
  curious:   P({ browL: -12, browR: 6, liftL: 14, liftR: -2, aperture: 0.85, zoomL: 1, zoomR: 0.2, tilt: 14, arms: [0.1, 0.45], bend: 0.7 }),
  sleepy:    P({ browL: -5, browR: -5, liftL: -5, liftR: -5, aperture: 0.32, lid: 0.66, tilt: -6, arms: [0, 0], bend: 0.05 }),
  annoyed:   P({ browL: 20, browR: 20, liftL: -7, liftR: -7, aperture: 0.28, lid: 0.3, tilt: 0, arms: [0.25, 0.25], bend: 0.95 }),
  surprised: P({ browL: -4, browR: -4, liftL: 20, liftR: 20, aperture: 1, lid: 0, zoomL: 1, zoomR: 1, tilt: 0, arms: [0.95, 0.95], bend: 0.2 }),
});

// Short-lived reactions win over the needs-based mood.
const EVENT_EMOTION = { eat: 'happy', play: 'happy', poke: 'surprised', refuse: 'annoyed', wake: 'happy', greet: 'happy', look: 'curious', charge: 'sleepy' };
export const EVENT_MS = { eat: 2200, play: 2600, poke: 1300, refuse: 1600, wake: 1800, greet: 2000, look: 1600, charge: 1500 };

// ctx: { event, eventAt, now, driving, preview } — preview forces an emotion (Mood button).
export function emotionOf(state, ctx = {}) {
  const { event, eventAt = 0, now = 0, driving = false, preview = null } = ctx;
  if (preview && EMOTIONS.includes(preview)) return preview;
  if (event && EVENT_EMOTION[event] && now - eventAt < (EVENT_MS[event] ?? 1500)) return EVENT_EMOTION[event];
  if (state.charging) return 'sleepy';
  const lows = ['food', 'energy', 'fun'].filter((k) => state[k] < CONFIG.critical).length;
  if (lows >= 2) return 'sad';
  if (state.energy < CONFIG.low) return 'sleepy';
  if (state.food < CONFIG.low) return 'sad';
  if (state.fun < CONFIG.low) return 'annoyed';
  if (driving) return 'curious';
  if (average(state) >= 70) return 'happy';
  return 'neutral';
}

export function poseOf(emotion) { return POSES[emotion] || POSES.neutral; }

// Move `cur` toward `target` (numbers or [a,b]) by factor k (0..1). Pure.
export function blendPose(cur, target, k) {
  const out = {};
  for (const key of Object.keys(target)) {
    const a = cur[key], b = target[key];
    if (Array.isArray(b)) out[key] = b.map((v, i) => (a?.[i] ?? v) + (v - (a?.[i] ?? v)) * k);
    else out[key] = (a ?? b) + (b - (a ?? b)) * k;
  }
  return out;
}

// Arm gestures layered on top of the pose: returns [left, right] raise and bend, or null when done.
export const GESTURE_MS = { wave: 1400, cheer: 1600, eat: 1500, shrug: 1100 };
export function gestureArms(name, t) {
  const d = GESTURE_MS[name];
  if (!d || t < 0 || t > d) return null;
  const u = t / d, env = Math.sin(Math.PI * u);
  switch (name) {
    case 'wave': return { arms: [0.15, 0.6 + 0.35 * env], bend: 0.55 + 0.4 * Math.sin(u * Math.PI * 6) * env };
    case 'cheer': return { arms: [0.3 + 0.7 * env, 0.3 + 0.7 * env], bend: 0.15 + 0.3 * Math.abs(Math.sin(u * Math.PI * 4)) };
    case 'eat': return { arms: [0.35 + 0.25 * env, 0.35 + 0.25 * env], bend: 0.95 };
    case 'shrug': return { arms: [0.35 * env, 0.35 * env], bend: 0.85 * env };
    default: return null;
  }
}
export const EVENT_GESTURE = { eat: 'eat', play: 'cheer', refuse: 'shrug', greet: 'wave', wake: 'wave', poke: 'cheer' };
