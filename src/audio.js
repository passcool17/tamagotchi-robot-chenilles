// audio.js — all sound is synthesized with WebAudio (no files, no film lines).
// Silent until the first user gesture (mobile autoplay rules). Exposes `level()` (0..1)
// so the chest speaker grille can pulse while he "talks" (MAX98357A + 3 W on the real robot).

// Pitch contours per voice style: list of [semitone offset, duration s]. Pure data, tested.
export const VOICES = {
  happy:     [[0, .08], [4, .08], [7, .1], [12, .16]],
  sad:       [[5, .18], [3, .18], [0, .22], [-4, .34]],
  curious:   [[0, .1], [2, .1], [9, .22]],
  sleepy:    [[2, .22], [0, .26], [-3, .4]],
  annoyed:   [[-5, .1], [-5, .1], [-7, .24]],
  surprised: [[0, .05], [14, .22]],
  neutral:   [[0, .09], [3, .09], [1, .14]],
};
const BASE_HZ = 440;
export const semis = (n) => BASE_HZ * Math.pow(2, n / 12);

export function createAudio({ muted = false } = {}) {
  let ctx = null, master = null, sfx = null, motor = null, motorGain = null, motorFilter = null;
  let isMuted = muted, speakUntil = 0, voiceGain = null, recStart = 0, recEnd = 0;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch { return null; }
    master = ctx.createGain(); master.gain.value = isMuted ? 0 : 0.8; master.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = 0.5; sfx.connect(master);
    voiceGain = ctx.createGain(); voiceGain.gain.value = 1; voiceGain.connect(master);
    // track motor hum: two detuned saws through a low-pass, gain follows track speed
    motorGain = ctx.createGain(); motorGain.gain.value = 0;
    motorFilter = ctx.createBiquadFilter(); motorFilter.type = 'lowpass'; motorFilter.frequency.value = 420;
    motorFilter.connect(motorGain); motorGain.connect(master);
    motor = [62, 63.5].map((f) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(motorFilter); o.start(); return o; });
    return ctx;
  }

  function unlock() { const c = ensure(); if (c && c.state === 'suspended') c.resume().catch(() => {}); }

  function tone(freq, t0, dur, { type = 'square', vol = 0.18, glide = 0, formant = 1800 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * glide), t0 + dur);
    f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(formant, t0);
    f.frequency.linearRampToValueAtTime(formant * 0.6, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(f); f.connect(g); g.connect(sfx);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  // Robot voice: the contour, each note a short "syllable" with a formant sweep and a tiny vibrato.
  function say(style = 'neutral') {
    if (!ctx || isMuted) return;
    const seq = VOICES[style] || VOICES.neutral;
    let t = ctx.currentTime + 0.02;
    const pitchShift = style === 'sleepy' ? -5 : style === 'annoyed' ? -9 : 0;
    for (const [n, d] of seq) {
      tone(semis(n + pitchShift), t, d, { glide: style === 'surprised' ? 1.4 : 1.03, formant: 1400 + n * 60 });
      tone(semis(n + pitchShift + 12), t, d * 0.8, { type: 'triangle', vol: 0.05 });
      t += d + 0.03;
    }
    speakUntil = performance.now() + (t - ctx.currentTime) * 1000;
  }

  const SFX = {
    tap: () => tone(1320, ctx.currentTime, 0.05, { type: 'sine', vol: 0.12 }),
    poke: () => tone(900, ctx.currentTime, 0.12, { glide: 2.2, vol: 0.16 }),
    eat: () => { for (let i = 0; i < 4; i++) tone(180 + i * 40, ctx.currentTime + i * 0.11, 0.07, { type: 'square', vol: 0.12, formant: 700 }); },
    play: () => { tone(660, ctx.currentTime, 0.1, { type: 'triangle' }); tone(990, ctx.currentTime + 0.12, 0.14, { type: 'triangle' }); },
    charge: () => tone(220, ctx.currentTime, 0.5, { type: 'sine', glide: 3, vol: 0.14 }),
    unplug: () => tone(660, ctx.currentTime, 0.4, { type: 'sine', glide: 0.33, vol: 0.12 }),
    refuse: () => tone(140, ctx.currentTime, 0.22, { type: 'sawtooth', vol: 0.1, formant: 500 }),
    bump: () => tone(90, ctx.currentTime, 0.12, { type: 'square', vol: 0.12, formant: 300 }),
  };
  function play(name) { if (ctx && !isMuted && SFX[name]) SFX[name](); }

  // speed: 0..1 average absolute track speed
  function setMotor(speed) {
    if (!ctx) return;
    const t = ctx.currentTime, s = Math.min(1, Math.max(0, speed));
    motorGain.gain.setTargetAtTime(isMuted ? 0 : s * 0.09, t, 0.06);
    motorFilter.frequency.setTargetAtTime(300 + s * 900, t, 0.08);
    motor.forEach((o, i) => o.frequency.setTargetAtTime((i ? 63.5 : 62) * (1 + s * 0.9), t, 0.08));
  }

  function setMuted(m) {
    isMuted = !!m;
    if (master) master.gain.setTargetAtTime(isMuted ? 0 : 0.8, ctx.currentTime, 0.02);
  }

  // recorded line: the chest grille pulses for its duration
  function setRecordedLevel(start, durMs) { recStart = start; recEnd = start + durMs; }
  const level = () => {
    const now = performance.now();
    const rec = now >= recStart && now < recEnd;
    const left = speakUntil - now;
    return (rec || left > 0) ? 0.55 + 0.45 * Math.abs(Math.sin(now / 55)) : 0;
  };
  return { unlock, say, play, setMotor, setMuted, setRecordedLevel, level, ctx: () => ctx, voiceBus: () => voiceGain,
    get muted() { return isMuted; }, get ready() { return !!ctx && ctx.state === 'running'; } };
}
