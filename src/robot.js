// robot.js — draws the tracked robot with Phaser Graphics (no image assets).
// Body and treads are simple prisms projected with the heading (a 2D drawing trick, not a 3D engine):
// each face is shaded by a fixed light and hidden when it looks away from the player.
// The head is drawn flat in its own Graphics so it can tilt (servo roll) without math on every point.

export const COL = {
  graphite: 0x2b3038, graphiteHi: 0x434b57, metal: 0x8f99a7, metalHi: 0xc9d1db,
  orange: 0xff8a1f, orangeHi: 0xffb766, orangeLo: 0xb85a10, rubber: 0x3a414c, rubberHi: 0x14171c, treadEdge: 0x6b7583,
  teal: 0x3ff0d2, tealLo: 0x0d4f47, glass: 0x061518, shadow: 0x000000, red: 0xff4a3d,
};
const VIEW = { y: 0.32, z: 0.95 };            // looking slightly down at the floor
const LIGHT = norm([-0.45, 0.75, 0.55]);
function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }

export function shade(hex, k) {
  const r = Math.min(255, ((hex >> 16) & 255) * k), g = Math.min(255, ((hex >> 8) & 255) * k), b = Math.min(255, (hex & 255) * k);
  return (r << 16) | (g << 8) | b;
}

// tread cross-section in (z, y), ordered along the direction links travel when the track rolls FORWARD:
// bottom front->back, rear slope up, top back->front, front slope down.
const TREAD = [[0.62, 0], [-0.62, 0], [-0.36, 0.56], [0.36, 0.56]];
const SEG = TREAD.map((p, i) => { const q = TREAD[(i + 1) % 4]; return { p, q, len: Math.hypot(q[0] - p[0], q[1] - p[1]) }; });
const PERIM = SEG.reduce((a, s) => a + s.len, 0);
const LINK = PERIM / 34;
const WHEELS = [[0.44, 0.15, 0.14], [-0.44, 0.15, 0.14], [0, 0.4, 0.1]]; // z, y, r

export function createRobot(scene) {
  const back = scene.add.graphics().setDepth(10);
  const head = scene.add.graphics().setDepth(11);
  const front = scene.add.graphics().setDepth(12);

  function draw(o) {
    const { sx, sy, S, h, phaseL, phaseR, pose, spk = 0, t = 0, charging = false } = o;
    const c = Math.cos(h), s = Math.sin(h);
    const P = (x, y, z) => {
      const X = x * c + z * s, Z = -x * s + z * c;
      return { x: sx + X * S, y: sy - y * S + Z * S * VIEW.y, d: Z };
    };
    const vis = (nx, ny, nz) => (-nx * s + nz * c) * VIEW.z + ny * VIEW.y;
    const lit = (nx, ny, nz) => { const X = nx * c + nz * s, Z = -nx * s + nz * c; return 0.5 + 0.55 * Math.max(0, X * LIGHT[0] + ny * LIGHT[1] + Z * LIGHT[2]); };
    const poly = (g, pts, color, alpha = 1) => { g.fillStyle(color, alpha); g.fillPoints(pts, true); };

    back.clear(); front.clear(); head.clear();

    // floor shadow
    back.fillStyle(COL.shadow, 0.35);
    back.fillEllipse(sx, sy + 4, S * 1.9 * (0.8 + 0.2 * Math.abs(c)), S * 0.42);

    // ---- treads: x = +0.62 is HIS left track, x = -0.62 his right ----
    const treads = [{ x: 0.62, phase: phaseL }, { x: -0.62, phase: phaseR }]
      .map((tr) => ({ ...tr, d: P(tr.x, 0.3, 0).d }))
      .sort((a, b) => a.d - b.d);
    const drawTread = (g, tr) => {
      const xi = tr.x > 0 ? tr.x - 0.15 : tr.x + 0.15, xo = tr.x > 0 ? tr.x + 0.15 : tr.x - 0.15;
      const out = Math.sign(tr.x);
      const faces = [];
      SEG.forEach((sg, i) => {
        const nz = sg.q[1] - sg.p[1], ny = -(sg.q[0] - sg.p[0]);
        const l = Math.hypot(nz, ny) || 1;
        const n = [0, ny / l, nz / l];
        if (vis(...n) > 0.01) faces.push({ i, n, pts: [P(xi, sg.p[1], sg.p[0]), P(xo, sg.p[1], sg.p[0]), P(xo, sg.q[1], sg.q[0]), P(xi, sg.q[1], sg.q[0])] });
      });
      const sideOut = vis(out, 0, 0) > 0.01, sideIn = vis(-out, 0, 0) > 0.01;
      if (sideIn) poly(g, TREAD.map(([z, y]) => P(xi, y, z)), shade(COL.graphite, lit(-out, 0, 0)));
      faces.forEach((f) => poly(g, f.pts, shade(COL.rubber, lit(...f.n) * 1.4)));
      // moving links: a dark gap + a light rib across the band every LINK units, offset by the track phase
      const shown = new Set(faces.map((f) => f.i));
      const off = ((tr.phase % LINK) + LINK) % LINK;
      for (const [pass, shift] of [[0, 0], [1, LINK * 0.28]]) {
      g.lineStyle(Math.max(1.2, S * (pass ? 0.014 : 0.02)), pass ? COL.treadEdge : COL.rubberHi, pass ? 0.85 : 1);
      for (let u = off + shift; u < PERIM + LINK; u += LINK) {
        let acc = 0;
        for (let i = 0; i < 4; i++) {
          const sg = SEG[i];
          if (u < PERIM && u < acc + sg.len) {
            if (shown.has(i)) {
              const k = (u - acc) / sg.len, z = sg.p[0] + (sg.q[0] - sg.p[0]) * k, y = sg.p[1] + (sg.q[1] - sg.p[1]) * k;
              const a = P(xi, y, z), b = P(xo, y, z);
              g.lineBetween(a.x, a.y, b.x, b.y);
            }
            break;
          }
          acc += sg.len;
        }
      }
      }
      // road wheels seen from the front / back: the end sprocket shows through the band
      const zEnd = c >= 0 ? SEG[3] : SEG[1];
      if (vis(0, 0, c >= 0 ? 1 : -1) > 0.15) {
        const zc = (zEnd.p[0] + zEnd.q[0]) / 2, yc = (zEnd.p[1] + zEnd.q[1]) / 2;
        const xc = (xi + xo) / 2, half = Math.abs(xo - xi) / 2;
        const k = lit(0, 0, c >= 0 ? 1 : -1);
        const disc = (r, col, n = 16, rot = 0) => { const pts = []; for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; pts.push(P(xc + Math.cos(a) * r, yc + Math.sin(a) * r * 0.95, zc + (c >= 0 ? 0.01 : -0.01))); } poly(g, pts, col); return pts; };
        disc(half * 0.95, shade(COL.rubberHi, 1.2));
        g.lineStyle(Math.max(1.5, S * 0.02), shade(COL.metal, k), 1); g.strokePoints(disc(half * 0.72, shade(COL.graphiteHi, k)), true);
        const rot = -tr.phase / 0.2;
        g.lineStyle(Math.max(1.2, S * 0.016), shade(COL.metal, k), 1);
        for (let j = 0; j < 4; j++) { const a = rot + j * Math.PI / 2; const e = P(xc + Math.cos(a) * half * 0.66, yc + Math.sin(a) * half * 0.64, zc + (c >= 0 ? 0.012 : -0.012)), m = P(xc, yc, zc + (c >= 0 ? 0.012 : -0.012)); g.lineBetween(m.x, m.y, e.x, e.y); }
        const hub = P(xc, yc, zc + (c >= 0 ? 0.014 : -0.014)); g.fillStyle(shade(COL.orange, k), 1); g.fillCircle(hub.x, hub.y, S * 0.03);
      }
      if (sideOut) {
        const k = lit(out, 0, 0);
        poly(g, TREAD.map(([z, y]) => P(xo, y, z)), shade(COL.rubber, k * 1.3));
        const inset = TREAD.map(([z, y]) => P(xo + out * 0.005, 0.08 + y * 0.78, z * 0.84));
        poly(g, inset, shade(COL.orange, k));
        g.lineStyle(Math.max(1, S * 0.012), shade(COL.orangeHi, k), 0.9);
        g.strokePoints(inset, true);
        // sprockets turn with the track
        WHEELS.forEach(([wz, wy, r]) => {
          const ring = []; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; ring.push(P(xo + out * 0.01, wy + Math.sin(a) * r, wz + Math.cos(a) * r)); }
          poly(g, ring, shade(COL.graphite, k));
          g.lineStyle(Math.max(1, S * 0.016), shade(COL.metal, k), 1);
          g.strokePoints(ring, true);
          const rot = -tr.phase / r;
          for (let j = 0; j < 3; j++) {
            const a = rot + (j / 3) * Math.PI * 2;
            const e = P(xo + out * 0.01, wy + Math.sin(a) * r * 0.85, wz + Math.cos(a) * r * 0.85), m = P(xo + out * 0.01, wy, wz);
            g.lineBetween(m.x, m.y, e.x, e.y);
          }
          const hub = P(xo + out * 0.012, wy, wz); g.fillStyle(shade(COL.metalHi, k), 1); g.fillCircle(hub.x, hub.y, S * 0.025);
        });
      }
    };
    const box = (g, x0, x1, y0, y1, z0, z1, color, detail) => {
      const faces = [
        { n: [0, 0, 1], q: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], id: 'front' },
        { n: [0, 0, -1], q: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], id: 'back' },
        { n: [1, 0, 0], q: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], id: 'left' },
        { n: [-1, 0, 0], q: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], id: 'right' },
        { n: [0, 1, 0], q: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], id: 'top' },
      ];
      faces.filter((f) => vis(...f.n) > 0.01).forEach((f) => {
        const pts = f.q.map((p) => P(...p));
        poly(g, pts, shade(color, lit(...f.n)));
        g.lineStyle(Math.max(1, S * 0.01), shade(color, 1.35), 0.5); g.strokePoints(pts, true);
        if (detail) detail(g, f.id, lit(...f.n));
      });
    };

    // far tread, axle, torso go on the back layer; the near tread on the front layer when he is side-on
    const sideOn = Math.abs(s) > 0.35;
    drawTread(back, treads[0]);
    if (!sideOn) drawTread(back, treads[1]);
    box(back, -0.5, 0.5, 0.22, 0.38, -0.14, 0.14, COL.graphite);
    // hip block + torso
    box(back, -0.3, 0.3, 0.36, 0.52, -0.22, 0.22, COL.graphiteHi);
    box(back, -0.42, 0.42, 0.5, 1.12, -0.3, 0.3, COL.orange, (g, id, k) => {
      if (id === 'front') {
        // chest panel, chevron mark, speaker grille (MAX98357A + 3 W behind it)
        const F = (x, y) => P(x, y, 0.302);
        poly(g, [F(-0.32, 0.6), F(0.32, 0.6), F(0.32, 1.02), F(-0.32, 1.02)], shade(COL.graphite, k));
        g.lineStyle(Math.max(1.5, S * 0.03), shade(COL.orange, k * 1.1), 1);
        [[0.95, 0.86], [0.86, 0.77]].forEach(([y0, y1]) => { const a = F(-0.14, y0), b = F(0, y1), d = F(0.14, y0); g.lineBetween(a.x, a.y, b.x, b.y); g.lineBetween(b.x, b.y, d.x, d.y); });
        const glow = spk;
        for (let i = 0; i < 4; i++) {
          const y = 0.7 - i * 0.045, a = F(-0.2, y), b = F(0.2, y);
          g.lineStyle(Math.max(2, S * 0.024), glow > 0 ? COL.teal : COL.rubber, glow > 0 ? 0.35 + 0.65 * glow : 1);
          g.lineBetween(a.x, a.y, b.x, b.y);
        }
        const led = F(0.25, 0.97); g.fillStyle(charging ? (Math.sin(t / 300) > 0 ? COL.teal : COL.tealLo) : COL.teal, 1); g.fillCircle(led.x, led.y, S * 0.02);
      } else if (id === 'back') {
        const B = (x, y) => P(x, y, -0.302);
        poly(g, [B(-0.26, 0.62), B(0.26, 0.62), B(0.26, 0.98), B(-0.26, 0.98)], shade(COL.graphite, k));
        g.lineStyle(Math.max(1, S * 0.02), shade(COL.metal, k), 1);
        for (let i = 0; i < 5; i++) { const a = B(-0.2, 0.68 + i * 0.065), b = B(0.2, 0.68 + i * 0.065); g.lineBetween(a.x, a.y, b.x, b.y); }
      } else if (id === 'top') {
        const T = (x, z) => P(x, 1.121, z); // feeding hopper
        poly(g, [T(-0.16, 0.2), T(0.16, 0.2), T(0.16, -0.05), T(-0.16, -0.05)], shade(COL.rubber, k * 1.5));
      }
    });
    if (sideOn) drawTread(front, treads[1]);

    // ---- neck ----
    const n0 = P(0, 1.1, 0), n1 = P(0, 1.36, 0);
    back.lineStyle(S * 0.1, COL.graphite, 1); back.lineBetween(n0.x, n0.y, n1.x, n1.y);
    back.lineStyle(S * 0.05, COL.metal, 1); back.lineBetween(n0.x, n0.y, n1.x, n1.y);
    back.fillStyle(COL.graphiteHi, 1); back.fillCircle(n1.x, n1.y, S * 0.07);

    // ---- arms (screen-left / screen-right by projected shoulder) ----
    const sh = [P(0.47, 1.0, 0.04), P(-0.47, 1.0, 0.04)].sort((a, b) => a.x - b.x);
    sh.forEach((p, i) => {
      const side = i === 0 ? -1 : 1;
      const raise = pose.arms[i] ?? 0.1;
      const g = p.d > 0.02 || !sideOn ? front : back;
      const phi = 0.12 + raise * 2.35;
      const L1 = S * 0.42, L2 = S * 0.36;
      const e = { x: p.x + Math.sin(phi) * side * L1, y: p.y + Math.cos(phi) * L1 };
      const phi2 = phi + pose.bend * 1.7;
      const w = { x: e.x + Math.sin(phi2) * side * L2 * 0.92 - side * pose.bend * S * 0.06, y: e.y + Math.cos(phi2) * L2 };
      // v1.0.2: thicker arms, dark outline + shaded core + highlight, so they read on the S20
      const seg = (a, b, wdt, core) => {
        g.lineStyle(wdt + S * 0.035, 0x0b0d11, 1); g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(wdt, core, 1); g.lineBetween(a.x, a.y, b.x, b.y);
        const nx = -(b.y - a.y), ny = b.x - a.x, l = Math.hypot(nx, ny) || 1;
        g.lineStyle(wdt * 0.28, COL.metalHi, 0.55); g.lineBetween(a.x + nx / l * wdt * 0.25, a.y + ny / l * wdt * 0.25, b.x + nx / l * wdt * 0.25, b.y + ny / l * wdt * 0.25);
      };
      const joint = (q, r, col) => {
        g.fillStyle(0x0b0d11, 1); g.fillCircle(q.x, q.y, r + S * 0.018);
        g.fillStyle(col, 1); g.fillCircle(q.x, q.y, r);
        g.fillStyle(COL.orangeHi, 0.8); g.fillCircle(q.x - r * 0.3, q.y - r * 0.3, r * 0.35);
      };
      seg(p, e, S * 0.15, COL.graphiteHi);
      seg(e, w, S * 0.125, COL.metal);
      joint(p, S * 0.11, COL.orange);
      joint(e, S * 0.085, COL.orange);
      // hand: a chunky palm plus a two-finger gripper, opens a little with the bend
      const ang = Math.atan2(w.y - e.y, w.x - e.x), open = 0.35 + 0.3 * (1 - pose.bend);
      [-1, 1].forEach((f) => {
        const a = ang + f * open, tip = { x: w.x + Math.cos(a) * S * 0.17, y: w.y + Math.sin(a) * S * 0.17 };
        const mid = { x: w.x + Math.cos(a) * S * 0.09, y: w.y + Math.sin(a) * S * 0.09 };
        const tip2 = { x: tip.x + Math.cos(ang) * S * 0.04, y: tip.y + Math.sin(ang) * S * 0.04 };
        g.lineStyle(S * 0.075, 0x0b0d11, 1); g.lineBetween(mid.x, mid.y, tip.x, tip.y); g.lineBetween(tip.x, tip.y, tip2.x, tip2.y);
        g.lineStyle(S * 0.045, COL.metalHi, 1); g.lineBetween(mid.x, mid.y, tip.x, tip.y); g.lineBetween(tip.x, tip.y, tip2.x, tip2.y);
      });
      joint(w, S * 0.07, COL.graphiteHi);
    });

    // ---- head (own Graphics, tilts around the neck top) ----
    drawHead(head, { x: n1.x, y: n1.y, S, c, s, pose, t, charging, blink: o.blink || 0 });
    return { headX: n1.x, headY: n1.y - S * 0.42, top: n1.y - S * 0.85, chest: P(0, 1.12, 0.05) };
  }

  return { draw, layers: [back, head, front], destroy() { back.destroy(); head.destroy(); front.destroy(); } };
}

function rotPts(pts, cx, cy, a) { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c })); }
function ellipsePts(cx, cy, rx, ry, n = 20, from = 0, to = Math.PI * 2) { const p = []; for (let i = 0; i <= n; i++) { const a = from + (to - from) * (i / n); p.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry }); } return p; }
// part of an ellipse above (top=true) or below the horizontal line at height cut (0..1 of the diameter)
function capPts(cx, cy, rx, ry, cut, top) {
  const yLine = top ? cy - ry + cut * 2 * ry : cy + ry - cut * 2 * ry;
  const k = Math.max(-1, Math.min(1, (yLine - cy) / ry)), a = Math.asin(k);
  return top ? ellipsePts(cx, cy, rx, ry, 16, Math.PI - a, Math.PI * 2 + a) : ellipsePts(cx, cy, rx, ry, 16, a, Math.PI - a);
}

function drawHead(g, { x, y, S, c, s, pose, t, charging, blink }) {
  const k = S / 120;
  g.setPosition(x, y).setRotation((pose.tilt * Math.PI) / 180).setScale(k);
  const wf = 0.7 + 0.3 * Math.abs(c), facing = c > -0.12, fx = s * 34;
  const W = 164 * wf, cy = -52;
  // antenna mast with status LED
  g.lineStyle(4, COL.metal, 1); g.lineBetween(W * 0.32, cy - 30, W * 0.38, cy - 66);
  g.fillStyle(charging ? COL.teal : (Math.sin(t / 420) > 0.6 ? COL.red : 0x5a1410), 1); g.fillCircle(W * 0.38, cy - 68, 5);
  // neck yoke
  g.fillStyle(COL.graphiteHi, 1); g.fillRoundedRect(-18, -14, 36, 16, 5);
  // radar ears (LD2410C pods) on each side
  g.fillStyle(COL.graphite, 1); g.fillRoundedRect(-W / 2 - 14, cy - 16, 22, 38, 8); g.fillRoundedRect(W / 2 - 8, cy - 16, 22, 38, 8);
  g.fillStyle(COL.orange, 1); g.fillRect(-W / 2 - 10, cy - 4, 6, 14); g.fillRect(W / 2 + 4, cy - 4, 6, 14);
  // skull: graphite visor bar with a lighter top bevel
  g.fillStyle(COL.graphite, 1); g.fillRoundedRect(-W / 2, cy - 30, W, 62, 22);
  g.fillStyle(COL.graphiteHi, 1); g.fillRoundedRect(-W / 2 + 6, cy - 28, W - 12, 14, 8);
  g.fillStyle(0x1d2128, 1); g.fillRoundedRect(-W / 2 + 10, cy + 18, W - 20, 10, 5);
  if (!facing) {
    // back of the head: cooling slats and a service plate
    g.lineStyle(3, COL.metal, 0.8);
    for (let i = 0; i < 4; i++) g.lineBetween(-W * 0.28, cy - 8 + i * 9, W * 0.28, cy - 8 + i * 9);
    g.fillStyle(COL.orange, 1); g.fillRoundedRect(-14, cy - 22, 28, 8, 3);
    return;
  }
  // two binocular lens tubes
  const ex = 0.62 + 0.38 * Math.abs(c);
  [[-1, pose.zoomL, pose.browL, pose.liftL], [1, pose.zoomR, pose.browR, pose.liftR]].forEach(([side, zoom, brow, lift]) => {
    const lx = fx * 0.6 + side * 38 * wf, ly = cy + 2;
    const R = 27 + zoom * 4;
    // tube barrel sticking out toward the viewer (drawn as offset rings, longer when zoomed)
    const depth = 6 + zoom * 10;
    g.fillStyle(COL.rubber, 1); g.fillEllipse(lx + s * depth * 0.6, ly + 2, (R + 4) * 2 * ex, (R + 4) * 2);
    g.fillStyle(COL.metal, 1); g.fillEllipse(lx + s * depth * 0.3, ly, (R + 3) * 2 * ex, (R + 3) * 2);
    g.fillStyle(COL.metalHi, 1); g.fillEllipse(lx, ly, (R + 1) * 2 * ex, (R + 1) * 2);
    g.fillStyle(COL.graphite, 1); g.fillEllipse(lx, ly, (R - 3) * 2 * ex, (R - 3) * 2);
    g.fillStyle(COL.glass, 1); g.fillEllipse(lx, ly, (R - 6) * 2 * ex, (R - 6) * 2);
    // iris: 6 aperture blades + glowing pupil; aperture 0..1
    const ap = charging ? 0.25 : pose.aperture;
    const ri = 7 + ap * 12, glow = charging ? 0.35 : 1;
    g.fillStyle(COL.tealLo, glow); g.fillEllipse(lx, ly, (R - 8) * 2 * ex, (R - 8) * 2);
    const hex = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + t / 2400; hex.push({ x: lx + Math.cos(a) * ri * ex, y: ly + Math.sin(a) * ri }); }
    g.fillStyle(COL.teal, 0.85 * glow); g.fillPoints(hex, true);
    g.lineStyle(1.5, COL.glass, 0.9);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + t / 2400; g.lineBetween(lx + Math.cos(a) * ri * ex, ly + Math.sin(a) * ri, lx + Math.cos(a + 1.2) * (R - 8) * ex, ly + Math.sin(a + 1.2) * (R - 8)); }
    g.fillStyle(0xeafffb, glow); g.fillEllipse(lx, ly, ri * 0.7 * ex, ri * 0.7);
    g.fillStyle(0xffffff, 0.55); g.fillEllipse(lx - 9 * ex, ly - 10, 9 * ex, 6);
    // shutters (eyelids): top and bottom, in skull colour
    const lid = Math.max(pose.lid, blink), rx = (R - 2) * ex, ry = R - 2;
    if (lid > 0.02) { g.fillStyle(COL.graphite, 1); g.fillPoints(capPts(lx, ly, rx, ry, Math.min(1, lid), true), true);
      g.lineStyle(2, COL.graphiteHi, 1); const yl = ly - ry + Math.min(1, lid) * 2 * ry; const hw = rx * Math.sqrt(Math.max(0, 1 - ((yl - ly) / ry) ** 2)); g.lineBetween(lx - hw, yl, lx + hw, yl); }
    if (pose.lidLow > 0.02 && blink < 0.9) { g.fillStyle(COL.graphite, 1); g.fillPoints(capPts(lx, ly, rx, ry, pose.lidLow, false), true); }
    // eyebrow plate: orange slab, inner end down when brow > 0
    const bw = 50 * wf, bh = 12, by = ly - R - 12 - lift;
    const a = side < 0 ? (brow * Math.PI) / 180 : (-brow * Math.PI) / 180;
    const plate = rotPts([[-bw / 2, -bh / 2], [bw / 2, -bh / 2], [bw / 2 - 4, bh / 2], [-bw / 2 + 4, bh / 2]], lx, by, a);
    g.fillStyle(COL.orangeLo, 1); g.fillPoints(rotPts([[-bw / 2, -bh / 2 + 4], [bw / 2, -bh / 2 + 4], [bw / 2 - 4, bh / 2 + 4], [-bw / 2 + 4, bh / 2 + 4]], lx, by, a), true);
    g.fillStyle(COL.orange, 1); g.fillPoints(plate, true);
    g.lineStyle(2, COL.orangeHi, 1); g.lineBetween(plate[0].x, plate[0].y, plate[1].x, plate[1].y);
  });
  // bridge between the lenses with the TR-17 marking dots
  g.fillStyle(COL.graphiteHi, 1); g.fillRoundedRect(fx * 0.6 - 8, cy - 4, 16, 14, 4);
  g.fillStyle(COL.orange, 1); g.fillCircle(fx * 0.6 - 3, cy + 3, 2); g.fillCircle(fx * 0.6 + 3, cy + 3, 2);
}
