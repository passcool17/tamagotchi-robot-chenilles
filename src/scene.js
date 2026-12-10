// scene.js — the one Phaser scene: room, robot, drive loop. Rules live in logic.js / emotion.js / drive.js;
// DOM controls (meters, buttons, pad) live in ui.js. This file only wires them together.
import { STATS, act, catchUp, canDrive, spendDrive, worstNeed } from './logic.js';
import { emotionOf, poseOf, blendPose, gestureArms, EVENT_GESTURE, EMOTIONS } from './emotion.js';
import { createDrive, step as driveStep, DRIVE } from './drive.js';
import { createRobot, COL } from './robot.js';
import { loadPet, savePet, loadPrefs, savePrefs } from './storage.js';
import { createAudio } from './audio.js';
import { t, getLang } from './strings.js';
import { createVoice, RESULT_VOICE, EMOTION_VOICE, PRIORITY } from './voice.js';

export const W = 720, H = 880;
const FLOOR_BACK = 330;
// room (x, z) -> screen
export const groundY = (z) => 410 + z * 390;
export const scaleAt = (z) => 0.6 + z * 0.45;
export const screenX = (x, z) => W / 2 + x * (220 + z * 90);
export function roomFromScreen(px, py) {
  const z = Math.max(DRIVE.bounds.zMin, Math.min(DRIVE.bounds.zMax, (py - 410) / 390));
  const x = Math.max(-DRIVE.bounds.x, Math.min(DRIVE.bounds.x, (px - W / 2) / (220 + z * 90)));
  return { x, z };
}
const ROBOT_PX = 185; // robot-local unit in canvas px at scale 1
const LINK_PER_UNIT = 1.6; // room unit -> robot-local unit, so the bottom links stay still on the floor

export class RobotScene extends Phaser.Scene {
  constructor() { super('Robot'); }

  init(data) { this.ui = data.ui; this.storage = data.storage; }

  create() {
    this.state = loadPet(this.storage, Date.now());
    this.prefs = loadPrefs(this.storage);
    this.audio = createAudio({ muted: this.prefs.muted });
    this.voice = createVoice({ synth: this.audio, lang: getLang() });
    this.helloDone = false; this.wasDriving = false; this.floorTapMove = false;
    this.drive = createDrive();
    this.pose = { ...poseOf('neutral') };
    this.phaseL = 0; this.phaseR = 0;
    this.event = null; this.eventAt = 0; this.gesture = null; this.gestureAt = 0;
    this.preview = null; this.previewIdx = -1;
    this.blinkAt = 2500; this.lastSim = 0; this.lastSave = 0; this.lastNeedTalk = 0; this.lastRefuse = 0;
    this.props = []; this.firstFrame = true;
    this.buildRoom();
    this.propG = this.add.graphics().setDepth(14);
    this.robot = createRobot(this);
    this.ui.bind({
      action: (id) => this.doAction(id),
      mood: () => this.cycleMood(),
      mute: () => this.toggleMute(),
      unlock: () => this.onGesture(),
    });
    this.ui.setMuted(this.audio.muted);

    this.input.on('pointerdown', (p) => this.onTap(p));
    document.addEventListener('visibilitychange', this.onVis = () => { if (document.hidden) this.persist(); else this.simulate(true); });
    window.addEventListener('pagehide', this.onHide = () => this.persist());
    this.events.once('shutdown', () => { document.removeEventListener('visibilitychange', this.onVis); window.removeEventListener('pagehide', this.onHide); });

    // read-only hook for automated checks (QA / Playwright)
    window.__trk = {
      state: () => ({ ...this.state }),
      drive: () => ({ ...this.drive }),
      emotion: () => this.emotion,
      pose: () => ({ ...this.pose }),
      screen: () => ({ x: screenX(this.drive.x, this.drive.z), y: groundY(this.drive.z) - this.cameras.main.scrollY }), // on-canvas, after camera
      setStat: (k, v) => { if (STATS.includes(k)) { this.state = { ...this.state, [k]: v }; this.refreshUi(true); } },
      preview: (e) => { this.preview = EMOTIONS.includes(e) ? e : null; return this.preview; },
      goTo: (x, z) => { this.drive.target = { x, z }; },
      audio: () => ({ ready: this.audio.ready, muted: this.audio.muted }),
      voice: () => this.voice.status(),
      sayVoice: (k) => this.voice.say(k),
      visibleX: () => this.visibleX(),
    };
    this.ui.message(t('hello')); // bubble only: the hello voice waits for the first gesture
    this.setEvent('greet');
    this.refreshUi(true);
  }

  buildRoom() {
    const g = this.add.graphics().setDepth(0);
    // back wall
    g.fillGradientStyle(0x10161f, 0x10161f, 0x1a222d, 0x1a222d, 1); g.fillRect(0, 0, W, FLOOR_BACK);
    // wall panel seams and a blueprint frame of the robot (own design)
    g.lineStyle(2, 0x222b37, 1); for (let x = 90; x < W; x += 180) g.lineBetween(x, 0, x, FLOOR_BACK);
    g.fillStyle(0x0e2a3a, 1); g.fillRoundedRect(430, 70, 200, 140, 6);
    g.lineStyle(3, 0x3a4656, 1); g.strokeRoundedRect(430, 70, 200, 140, 6);
    g.lineStyle(2, 0x5fb8d8, 0.55);
    g.strokeRect(495, 120, 70, 50); g.strokeCircle(512, 102, 12); g.strokeCircle(548, 102, 12);
    g.lineBetween(470, 190, 590, 190); g.lineBetween(480, 170, 470, 190); g.lineBetween(580, 170, 590, 190);
    for (let i = 0; i < 6; i++) g.lineBetween(445 + i * 8, 200, 445 + i * 8, 204);
    // charging dock on the back-left (glows when charging)
    this.dockG = this.add.graphics().setDepth(1);
    // baseboard
    g.fillStyle(0x0b0f15, 1); g.fillRect(0, FLOOR_BACK - 10, W, 12);
    // floor with perspective grid
    g.fillGradientStyle(0x1b212b, 0x1b212b, 0x262e3a, 0x262e3a, 1); g.fillRect(0, FLOOR_BACK, W, H - FLOOR_BACK);
    g.lineStyle(1, 0x3ff0d2, 0.07);
    for (let i = -8; i <= 8; i++) g.lineBetween(W / 2 + i * 40, FLOOR_BACK, W / 2 + i * 150, H);
    for (let j = 0; j < 9; j++) { const y = FLOOR_BACK + Math.pow(j / 8, 1.6) * (H - FLOOR_BACK); g.lineBetween(0, y, W, y); }
    // soft vignette
    g.fillStyle(0x000000, 0.25); g.fillRect(0, H - 40, W, 40);
  }

  visibleX() {
    const disp = this.scale.displaySize, par = this.scale.parentSize;
    const visW = Math.min(W, par.width * W / Math.max(1, disp.width));
    const cam = this.cameras.main;
    const left = cam.scrollX + (W - visW) / 2;
    return [left, left + visW];
  }

  drawDock(now) {
    const g = this.dockG; g.clear();
    const on = this.state.charging;
    // v1.0.2: keep the whole dock inside the visible band (it was cut at the left in portrait)
    const [vl] = this.visibleX();
    const dx = Math.max(0, vl + 18 - 70);
    g.fillStyle(0x0b0f15, 1); g.fillRoundedRect(70 + dx, FLOOR_BACK - 70, 70, 76, 10);
    g.fillStyle(on ? COL.teal : COL.tealLo, on ? 0.6 + 0.4 * Math.sin(now / 300) : 1); g.fillRoundedRect(82 + dx, FLOOR_BACK - 58, 46, 10, 4);
    g.fillStyle(COL.orange, 1); g.fillRect(90 + dx, FLOOR_BACK - 36, 30, 6);
    if (on) { // cable from the dock to his back
      const rx = screenX(this.drive.x, this.drive.z), ry = groundY(this.drive.z) - 80 * scaleAt(this.drive.z);
      g.lineStyle(5, 0x0b0f15, 1); g.beginPath(); g.moveTo(105 + dx, FLOOR_BACK);
      for (let i = 1; i <= 12; i++) { const u = i / 12; g.lineTo(105 + dx + (rx - 105 - dx) * u, FLOOR_BACK + (ry - FLOOR_BACK) * u + Math.sin(u * Math.PI) * 60); }
      g.strokePath();
    }
  }

  // With Scale.ENVELOP the canvas is cropped to the stage; keep the robot in the visible band.
  // Dead zone: the camera only moves when the robot would leave the visible band, so up/down on
  // the pad still reads as up/down on screen.
  followCamera(top, bottom, dt) {
    const disp = this.scale.displaySize, par = this.scale.parentSize;
    const visH = Math.min(H, par.height * H / Math.max(1, disp.height));
    const room = (H - visH) / 2, cam = this.cameras.main, m = 16;
    const visTop = cam.scrollY + room, visBot = visTop + visH;
    let want = cam.scrollY;
    if (bottom > visBot - m) want += bottom - (visBot - m);
    else if (top < visTop + m) want -= (visTop + m) - top;
    want = Math.max(-room, Math.min(room, want));
    cam.scrollY += (want - cam.scrollY) * Math.min(1, dt * 6);
  }

  // First user gesture: audio may start; the hello line plays once.
  onGesture() {
    this.audio.unlock();
    this.voice.unlock();
    if (!this.helloDone) { this.helloDone = true; this.voice.say('hello', 'happy'); }
  }

  onTap(p) {
    this.onGesture();
    p = { x: p.worldX, y: p.worldY };
    const S = ROBOT_PX * scaleAt(this.drive.z), rx = screenX(this.drive.x, this.drive.z), ry = groundY(this.drive.z);
    if (Math.abs(p.x - rx) < S * 1.1 && p.y < ry + 10 && p.y > ry - S * 2.2) {
      this.audio.play('poke'); this.setEvent('poke'); this.say('poke', 'surprised', 'surprised');
      return;
    }
    if (p.y > FLOOR_BACK + 20) {
      if (!canDrive(this.state)) return this.refuseDrive();
      this.drive.target = roomFromScreen(p.x, p.y);
      this.audio.play('tap'); this.setEvent('look');
      this.marker = { x: p.x, y: p.y, at: this.time.now };
      this.floorTapMove = true; // v1.0.4: the drive line is skipped for a move started by a floor tap
      this.voice.say('curious', 'curious'); // cooldown 6 s in voice.js
    }
  }

  refuseDrive() {
    if (this.time.now - this.lastRefuse < 2500) return;
    this.lastRefuse = this.time.now;
    this.audio.play('refuse'); this.setEvent('refuse');
    this.say(this.state.charging ? 'refuseCharging' : 'refuseDrive', 'annoyed', this.state.charging ? 'sleepy' : 'low_battery', { priority: PRIORITY.reaction });
  }

  setEvent(e) {
    this.event = e; this.eventAt = this.time.now;
    if (EVENT_GESTURE[e]) { this.gesture = EVENT_GESTURE[e]; this.gestureAt = this.time.now; }
  }

  // Shows the bubble and speaks: recorded line for `voiceKey` if the manifest lists it, else synth beeps.
  // Shows the bubble and speaks: recorded line for `voiceKey` if the manifest lists it, else synth beeps.
  // v1.0.4: opts.priority (needs = PRIORITY.need). A need never cuts a reaction line or its bubble:
  // it waits (voice + bubble together, via onStart) until that line ends.
  say(key, style, voiceKey = RESULT_VOICE[key], opts = {}) {
    const bubble = () => this.ui.message(t(key));
    if (!voiceKey) { bubble(); this.audio.say(style); return null; }
    if (opts.priority === PRIORITY.need) return this.voice.say(voiceKey, style, { priority: PRIORITY.need, onStart: bubble });
    bubble();
    return this.voice.say(voiceKey, style, opts);
  }

  doAction(id) {
    this.onGesture();
    const r = act(this.state, id, Date.now());
    this.state = r.state;
    if (r.event === 'eat') this.spawnProps('nuts');
    if (r.event === 'play') this.spawnProps('ball');
    if (r.event === 'charge') this.drive.target = null;
    this.setEvent(r.event);
    this.audio.play(r.ok ? ({ eat: 'eat', play: 'play', charge: 'charge', wake: 'unplug' }[r.event]) : 'refuse');
    this.say(r.key, r.ok ? (r.event === 'charge' ? 'sleepy' : 'happy') : 'annoyed');
    this.preview = null; this.previewIdx = -1; this.ui.setMood(null);
    this.persist(); this.refreshUi(true);
  }

  cycleMood() {
    this.onGesture();
    this.previewIdx = (this.previewIdx + 1) % (EMOTIONS.length + 1);
    this.preview = this.previewIdx < EMOTIONS.length ? EMOTIONS[this.previewIdx] : null;
    if (this.preview) { this.ui.message(t('moodPreview', { m: t('mood_' + this.preview) })); this.voice.say(EMOTION_VOICE[this.preview] || 'curious', this.preview); }
    else { this.previewIdx = -1; this.ui.message(t('moodAuto')); this.audio.play('tap'); }
    this.ui.setMood(this.preview ? t('mood_' + this.preview) : null);
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    if (this.audio.muted) this.voice.stop();
    this.prefs.muted = this.audio.muted; savePrefs(this.storage, this.prefs);
    this.ui.setMuted(this.audio.muted);
  }

  spawnProps(kind) {
    const now = this.time.now;
    if (kind === 'nuts') for (let i = 0; i < 4; i++) this.props.push({ kind, at: now + i * 220, dur: 700, dx: (i - 1.5) * 12 });
    else this.props.push({ kind, at: now, dur: 2400 });
  }

  drawProps(now, chest, S) {
    const g = this.propG; g.clear();
    this.props = this.props.filter((p) => now < p.at + p.dur);
    for (const p of this.props) {
      const u = (now - p.at) / p.dur; if (u < 0) continue;
      if (p.kind === 'nuts') {
        const x = chest.x + p.dx * (1 - u), y = chest.y - 220 + u * u * 220;
        const hex = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + u * 6; hex.push({ x: x + Math.cos(a) * 9, y: y + Math.sin(a) * 9 }); }
        g.fillStyle(COL.metalHi, 1 - Math.max(0, u - 0.85) * 6); g.fillPoints(hex, true);
        g.fillStyle(0x1a1e24, 1 - Math.max(0, u - 0.85) * 6); g.fillCircle(x, y, 3.5);
      } else {
        const bx = chest.x + Math.sin(u * Math.PI * 2) * S * 1.3, by = groundY(this.drive.z) - 14 - Math.abs(Math.sin(u * Math.PI * 4)) * S * 0.9;
        g.fillStyle(0x000000, 0.3); g.fillEllipse(bx, groundY(this.drive.z) + 6, 26, 8);
        g.fillStyle(COL.red, 1); g.fillCircle(bx, by, 14); g.fillStyle(0xffffff, 0.8); g.fillCircle(bx - 4, by - 5, 4);
      }
    }
    if (this.marker) {
      const u = (now - this.marker.at) / 700;
      if (u > 1 || !this.drive.target) this.marker = null;
      else { g.lineStyle(3, COL.teal, 1 - u); g.strokeEllipse(this.marker.x, this.marker.y, 30 + u * 40, 10 + u * 14); }
    }
  }

  simulate(force = false) {
    const now = Date.now();
    if (!force && now - this.lastSim < 1000) return;
    this.lastSim = now;
    const wasCharging = this.state.charging;
    this.state = catchUp(this.state, now);
    if (wasCharging && !this.state.charging) { this.say('chargeFull', 'happy'); this.setEvent('wake'); }
    const need = worstNeed(this.state);
    if (need && now - this.lastNeedTalk > 30000 && !this.state.charging) {
      const key = { food: 'needFood', energy: 'needEnergy', fun: 'needFun' }[need];
      const style = need === 'energy' ? 'sleepy' : 'sad';
      const a = this.voice.admit(RESULT_VOICE[key], style, { priority: PRIORITY.need, onStart: () => this.ui.message(t(key)) });
      // deferred: not counted, it waits and plays (with its bubble) once the reaction line ends.
      // Not unlocked yet (before the first gesture) or muted: no need talk, checked again next second.
      if (a.play || a.defer) this.lastNeedTalk = now;
      if (a.play) this.voice.play(a);
    }
    if (now - this.lastSave > 5000) this.persist();
    this.refreshUi();
  }

  persist() { this.state = catchUp(this.state, Date.now()); savePet(this.storage, this.state); this.lastSave = Date.now(); }

  refreshUi(force = false) {
    this.ui.setNeeds(this.state, force);
    this.ui.setCharging(this.state.charging);
  }

  update(time, delta) {
    const dt = Math.min(0.05, delta / 1000);
    this.simulate();

    // drive
    const stick = this.ui.readPad(); // screen-relative, up = negative y
    const allowed = canDrive(this.state);
    if (!allowed && Math.hypot(stick.x, stick.y) > 0.3) this.refuseDrive();
    const prevMode = this.drive.mode;
    this.drive = driveStep(this.drive, stick, dt, { allowed });
    if (this.drive.moved > 0) this.state = spendDrive(this.state, this.drive.moved);
    if (this.drive.mode === 'bump' && prevMode !== 'bump') { this.audio.play('bump'); this.voice.say('bump', 'annoyed'); }
    const drivingNow = this.drive.mode === 'forward' || this.drive.mode === 'reverse' || this.drive.mode === 'turn';
    // drive line only for a move the player asked for (pad / keys / floor tap), not the idle turn back to face you
    const commanded = Math.hypot(stick.x, stick.y) >= 0.2 || !!this.drive.target;
    if (drivingNow && !this.wasDriving && !this.floorTapMove && commanded) this.voice.say('drive', 'curious');
    // the floor-tap flag lives until that move ends (arrived, stopped or pad takes over)
    if (!drivingNow && !this.drive.target) this.floorTapMove = false;
    this.wasDriving = drivingNow;
    this.phaseL += this.drive.vL * LINK_PER_UNIT * dt;
    this.phaseR += this.drive.vR * LINK_PER_UNIT * dt;
    const motion = (Math.abs(this.drive.vL) + Math.abs(this.drive.vR)) / 2 / DRIVE.speed;
    this.audio.setMotor(motion);
    this.ui.setDrive(t('drive_' + this.drive.mode), this.drive.mode);

    // emotion + gestures
    const driving = this.drive.mode !== 'stop';
    this.emotion = emotionOf(this.state, { event: this.event, eventAt: this.eventAt, now: time, driving, preview: this.preview });
    let target = poseOf(this.emotion);
    const ga = this.gesture ? gestureArms(this.gesture, time - this.gestureAt) : null;
    if (this.gesture && !ga) this.gesture = null;
    if (ga) target = { ...target, ...ga };
    // lean into turns, little rumble while rolling
    const lean = this.drive.mode === 'turn' ? Math.sign(this.drive.vR - this.drive.vL) * 5 : 0;
    target = { ...target, tilt: target.tilt + lean + (driving ? Math.sin(time / 45) * 0.8 : 0) };
    this.pose = blendPose(this.pose, target, 1 - Math.exp(-dt * (ga ? 18 : 8)));

    // blink every 3-6 s (not while charging: lids already low)
    let blink = 0;
    if (time > this.blinkAt) { const u = (time - this.blinkAt) / 160; blink = u < 1 ? Math.sin(u * Math.PI) : 0; if (u >= 1) this.blinkAt = time + 3000 + Math.random() * 3000; }

    const z = this.drive.z, S = ROBOT_PX * scaleAt(z);
    const bob = driving ? Math.sin(time / 60) * 1.2 : Math.sin(time / 900) * 1.5;
    const out = this.robot.draw({
      sx: screenX(this.drive.x, z), sy: groundY(z) + (this.drive.mode === 'bump' ? Math.sin(time / 20) * 2 : 0), S,
      h: this.drive.h, phaseL: this.phaseL, phaseR: this.phaseR, pose: { ...this.pose, tilt: this.pose.tilt + bob * 0.4 },
      spk: this.audio.level(), t: time, charging: this.state.charging, blink,
    });
    const d = 10 + z * 5; this.robot.layers.forEach((l, i) => l.setDepth(d + i * 0.1));
    this.propG.setDepth(d + 0.5);
    this.drawProps(time, out.chest, S);
    this.followCamera(groundY(z) - S * 2.2, groundY(z) + S * 0.12, this.firstFrame ? 1e3 : dt);
    this.firstFrame = false;
    this.drawDock(time);
  }
}
