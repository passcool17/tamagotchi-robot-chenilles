// drive.js — pure tank-drive model of the 2 tracks (2 x MG996R 360° on the real robot).
// Room: x in [-1, 1] (screen left -> right), z in [0, 1] (back wall -> front, toward the player).
// heading h: facing vector on screen = (sin h, cos h) with screen Y down, so h = 0 faces the player,
// h = +PI/2 faces screen-right, h = PI faces the back wall.
// Input is a SCREEN direction (shared pad: up = away from the player). The robot turns on the spot
// (tracks counter-rotate) until it faces that direction, then rolls forward. If the wish points
// straight behind him, he backs up instead of turning around (a real tank would).
export const DRIVE = {
  speed: 0.42,        // room units / s at full stick
  turnRate: 2.4,      // rad / s on the spot
  aimTol: 0.35,       // rad: close enough to roll forward
  reverseTol: 0.5,    // rad from straight behind: back up instead
  homeDelay: 1.2,     // s idle before he turns back to face the player
  trackHalf: 0.2,     // half distance between tracks (room units) -> track speed while spinning
  bounds: { x: 0.45, zMin: 0.05, zMax: 0.9 },
  arrive: 0.05,
};

export const wrap = (a) => { let r = (a + Math.PI) % (2 * Math.PI); if (r < 0) r += 2 * Math.PI; return r - Math.PI; };

export function createDrive() {
  return { x: 0, z: 0.55, h: 0, vL: 0, vR: 0, idle: 0, target: null, mode: 'stop' };
}

// Screen direction (dx right, dy down) -> heading.
export const headingOf = (dx, dy) => Math.atan2(dx, dy);

// Track speeds from body motion: v forward (units/s), w = dh/dt (rad/s).
// dh > 0 turns him toward screen-right when he faces the player, i.e. to HIS left:
// left track backward, right track forward.
export function tracksOf(v, w) {
  return { vL: v - w * DRIVE.trackHalf, vR: v + w * DRIVE.trackHalf };
}

// One step. input = { x, y } screen-relative (Phaser convention: up = negative y), magnitude 0..1.
export function step(d, input, dt, { allowed = true } = {}) {
  const s = { ...d };
  let ix = input?.x || 0, iy = input?.y || 0;
  // tap-to-go target overrides when the stick is idle
  if (Math.hypot(ix, iy) < 0.2 && s.target) {
    const tx = s.target.x - s.x, tz = s.target.z - s.z;
    const dist = Math.hypot(tx, tz);
    if (dist < DRIVE.arrive) s.target = null;
    else { const k = Math.min(1, dist / 0.15); ix = (tx / dist) * k; iy = (tz / dist) * k; }
  }
  const mag = Math.min(1, Math.hypot(ix, iy));
  let v = 0, w = 0, mode = 'stop';
  if (!allowed) { s.target = null; } // flat or docked: no travel, but he may still turn back to face you
  if (allowed && mag >= 0.2) {
    s.idle = 0;
    const want = headingOf(ix, iy);
    const diff = wrap(want - s.h);
    if (Math.abs(diff) <= DRIVE.aimTol) {
      v = DRIVE.speed * mag; w = clampW(diff / dt * 0.5); mode = 'forward';
    } else if (Math.abs(diff) >= Math.PI - DRIVE.reverseTol) {
      v = -DRIVE.speed * mag; w = clampW(wrap(want + Math.PI - s.h) / dt * 0.5); mode = 'reverse';
    } else {
      w = Math.sign(diff) * DRIVE.turnRate; mode = 'turn';
      if (Math.abs(w * dt) > Math.abs(diff)) w = diff / dt;
    }
  } else {
    s.idle += dt;
    if (s.idle > DRIVE.homeDelay && Math.abs(wrap(s.h)) > 0.02) {
      const diff = wrap(0 - s.h);
      w = Math.sign(diff) * DRIVE.turnRate * 0.7; mode = 'turn';
      if (Math.abs(w * dt) > Math.abs(diff)) w = diff / dt;
    }
  }
  const before = { x: s.x, z: s.z };
  s.h = wrap(s.h + w * dt);
  s.x = Math.max(-DRIVE.bounds.x, Math.min(DRIVE.bounds.x, s.x + Math.sin(s.h) * v * dt));
  s.z = Math.max(DRIVE.bounds.zMin, Math.min(DRIVE.bounds.zMax, s.z + Math.cos(s.h) * v * dt));
  const moved = Math.hypot(s.x - before.x, s.z - before.z);
  const bumped = v !== 0 && moved < Math.abs(v * dt) * 0.3;
  const t = tracksOf(bumped ? 0 : v, w);
  s.vL = t.vL; s.vR = t.vR; s.mode = bumped ? 'bump' : mode; s.moved = moved;
  return s;
}
function clampW(w) { return Math.max(-DRIVE.turnRate, Math.min(DRIVE.turnRate, w)); }
