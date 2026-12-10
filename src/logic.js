// logic.js — pure needs model (food / energy / fun) for the tracked robot pet.
// No DOM, no Phaser, no Date.now(): every function receives the time it needs,
// so the same code can run in Node tests or on the robot's host later.
// Pattern reused from Tamagotchi Elon Man v2.2 (src/logic.js), cut down to 3 needs.

export const STATS = ['food', 'energy', 'fun'];
export const MAX = 100;
export const SAVE_VERSION = 1;
const MIN_MS = 60_000;

export const CONFIG = {
  decayPerMin: { food: 0.8, energy: 0.4, fun: 0.9 },      // awake: full -> empty in ~2h (food), ~4h (energy)
  chargingPerMin: { food: -0.2, energy: 3.0, fun: -0.1 },  // on the dock
  offlineCapMs: 8 * 60 * MIN_MS,
  offlineRate: 0.4,
  offlineFloor: 12,   // never come back to a dead pet
  low: 30,
  critical: 15,
  actions: {
    feed: { food: 28, fun: 2 },
    play: { fun: 30, energy: -10, food: -5 },
  },
  feedFullAt: 95,
  playMinEnergy: 12,
  driveMinEnergy: 4,
  driveCostPerUnit: 1.2, // energy per room unit driven
};

export const clamp = (v, lo = 0, hi = MAX) => Math.min(hi, Math.max(lo, v));

export function createState(now) {
  return { v: SAVE_VERSION, food: 80, energy: 85, fun: 75, charging: false, born: now, updatedAt: now, cares: 0 };
}

// Advance by dtMs. rate scales losses (offline < 1). floor stops losses below it.
export function tick(state, dtMs, { rate = 1, floor = 0 } = {}) {
  if (!(dtMs > 0)) return { ...state };
  const s = { ...state };
  let left = dtMs;
  while (left > 0) {
    const m = Math.min(left, MIN_MS) / MIN_MS;
    for (const k of STATS) {
      let d = s.charging ? CONFIG.chargingPerMin[k] * m : -CONFIG.decayPerMin[k] * m;
      if (d < 0) d *= rate;
      const lo = d < 0 ? Math.min(s[k], floor) : 0;
      s[k] = clamp(Math.max(s[k] + d, lo));
    }
    if (s.charging && s.energy >= MAX) s.charging = false; // dock releases him when full
    left -= MIN_MS;
  }
  return s;
}

export function catchUp(state, now, { liveGapMs = 5 * MIN_MS } = {}) {
  const elapsed = now - state.updatedAt;
  if (!Number.isFinite(elapsed) || elapsed <= 0) return { ...state };
  const offline = elapsed > liveGapMs;
  const s = tick(state, Math.min(elapsed, CONFIG.offlineCapMs),
    offline ? { rate: CONFIG.offlineRate, floor: CONFIG.offlineFloor } : {});
  return { ...s, updatedAt: now };
}

// Returns { state, ok, key, event }. key is a strings.js key, event drives the animation.
export function act(state, action, now) {
  const s0 = catchUp(state, now);
  const fail = (key) => ({ state: s0, ok: false, key, event: 'refuse' });
  const apply = (deltas, extra = {}) => {
    const s = { ...s0, ...extra, cares: s0.cares + 1 };
    for (const [k, d] of Object.entries(deltas)) s[k] = clamp(s[k] + d);
    return s;
  };
  switch (action) {
    case 'feed':
      if (s0.charging) return fail('refuseCharging');
      if (s0.food >= CONFIG.feedFullAt) return fail('refuseFull');
      return { state: apply(CONFIG.actions.feed), ok: true, key: 'feedOk', event: 'eat' };
    case 'play':
      if (s0.charging) return fail('refuseCharging');
      if (s0.energy < CONFIG.playMinEnergy) return fail('refuseTired');
      return { state: apply(CONFIG.actions.play), ok: true, key: 'playOk', event: 'play' };
    case 'charge':
      if (s0.charging) return { state: { ...s0, charging: false }, ok: true, key: 'chargeOff', event: 'wake' };
      return { state: apply({}, { charging: true }), ok: true, key: 'chargeOn', event: 'charge' };
    default:
      return fail('refuseUnknown');
  }
}

// Driving spends a little energy. Returns the new state (pure).
export function spendDrive(state, distance) {
  if (!(distance > 0)) return state;
  return { ...state, energy: clamp(state.energy - distance * CONFIG.driveCostPerUnit) };
}
export const canDrive = (s) => !s.charging && s.energy >= CONFIG.driveMinEnergy;

export const average = (s) => STATS.reduce((a, k) => a + s[k], 0) / STATS.length;

export function worstNeed(s) {
  let w = null;
  for (const k of STATS) if (s[k] < CONFIG.low && (w === null || s[k] < s[w])) w = k;
  return w;
}

export function serialize(s) { return JSON.stringify(s); }

export function deserialize(json, now) {
  let o;
  try { o = JSON.parse(json); } catch { return createState(now); }
  if (!o || typeof o !== 'object' || o.v !== SAVE_VERSION) return createState(now);
  const f = createState(now);
  const s = {
    ...f,
    ...Object.fromEntries(STATS.map((k) => [k, Number.isFinite(o[k]) ? clamp(o[k]) : f[k]])),
    charging: o.charging === true,
    born: Number.isFinite(o.born) && o.born <= now ? o.born : now,
    updatedAt: Number.isFinite(o.updatedAt) && o.updatedAt <= now ? o.updatedAt : now,
    cares: Number.isFinite(o.cares) && o.cares >= 0 ? Math.floor(o.cares) : 0,
  };
  return catchUp(s, now);
}

export const ageDays = (s, now) => Math.floor(Math.max(0, now - s.born) / 86_400_000) + 1;
