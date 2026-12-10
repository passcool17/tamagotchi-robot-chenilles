// voice.js — recorded voice lines (made by the Voix bot) with the synth beeps as fallback.
// Files: assets/voice/<lang>/<key>.mp3. assets/voice/manifest.json lists which files exist, so a
// missing file is never requested (no 404 in the console). Playback only after the first gesture,
// never two lines at once (the latest line wins, unless it has a lower priority: v1.0.4), muted with the sound button.

export const VOICE_KEYS = ['hello', 'happy', 'eat', 'full', 'charge_start', 'charge_full', 'low_battery', 'tired',
  'play', 'bored', 'hungry', 'surprised', 'curious', 'sad', 'annoyed', 'sleepy', 'wake', 'drive', 'bump'];

export const COOLDOWN_MS = { drive: 8000, bump: 3000, curious: 6000 };
export const MIN_GAP_MS = 350; // back-to-back triggers: the newer line replaces the older

export const voiceUrl = (lang, key) => `assets/voice/${lang === 'en' ? 'en' : 'fr'}/${key}.mp3`;

// v1.0.4 priorities: reaction lines (user actions, taps, mood) > ambient (drive, bump) > needs.
// A lower-priority line never cuts a higher one: ambient is skipped, a need is deferred until the
// higher line ends. Equal priority: the newest line wins (old rule).
export const PRIORITY = { reaction: 3, ambient: 2, need: 1 };
const AMBIENT = new Set(['drive', 'bump']);
const NEEDS = new Set(['low_battery', 'hungry', 'bored']);
export const priorityOf = (key) => (AMBIENT.has(key) ? PRIORITY.ambient : NEEDS.has(key) ? PRIORITY.need : PRIORITY.reaction);

// Pure decision. state = { speaking, startedAt, lastByKey: {key: ms}, unlocked, muted, currentPriority }
// speaking = a line is playing OR loading (reserved), so a line loading for 20 ms already protects itself.
export function decide(key, now, state, priority = priorityOf(key)) {
  if (!VOICE_KEYS.includes(key)) return { play: false, why: 'unknown' };
  if (state.muted) return { play: false, why: 'muted' };
  if (!state.unlocked) return { play: false, why: 'locked' };
  const last = state.lastByKey?.[key];
  const cd = COOLDOWN_MS[key] ?? 0;
  if (last != null && now - last < cd) return { play: false, why: 'cooldown' };
  if (state.speaking && priority < (state.currentPriority ?? PRIORITY.reaction)) {
    return priority === PRIORITY.need ? { play: false, defer: true, why: 'deferred' } : { play: false, why: 'lower-priority' };
  }
  return { play: true, interrupt: !!state.speaking };
}

// Maps a logic.js result key (strings.js key) to a voice key.
export const RESULT_VOICE = {
  feedOk: 'eat', playOk: 'play', chargeOn: 'charge_start', chargeOff: 'wake', chargeFull: 'charge_full',
  refuseFull: 'full', refuseTired: 'tired', refuseCharging: 'sleepy', refuseDrive: 'low_battery',
  needFood: 'hungry', needEnergy: 'low_battery', needFun: 'bored', poke: 'surprised', hello: 'hello',
};
// Emotion shown -> voice key (Mood preview button).
export const EMOTION_VOICE = { happy: 'happy', sad: 'sad', curious: 'curious', sleepy: 'sleepy', annoyed: 'annoyed', surprised: 'surprised' };

export function createVoice({ synth, lang = 'fr', manifestUrl = 'assets/voice/manifest.json' }) {
  let manifest = null;       // { fr: [...], en: [...] }
  let manifestP = null;
  const buffers = new Map(); // url -> Promise<AudioBuffer|null>
  const st = { speaking: false, startedAt: -1e9, lastByKey: {}, unlocked: false, muted: false, currentPriority: 0, currentKey: null };
  let current = null;        // { stop() }
  let token = 0;
  let deferred = null;       // one waiting need line: { key, style, onStart }

  function loadManifest() {
    if (!manifestP) {
      manifestP = fetch(manifestUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null)
        .then((m) => { manifest = m && typeof m === 'object' ? m : { fr: [], en: [] }; return manifest; });
    }
    return manifestP;
  }

  function load(url) {
    if (!buffers.has(url)) {
      const c = synth.ctx();
      buffers.set(url, !c ? Promise.resolve(null) : fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab ? c.decodeAudioData(ab) : null)).catch(() => null));
    }
    return buffers.get(url);
  }

  function stopCurrent() {
    if (current) { try { current.stop(); } catch { /* already ended */ } current = null; }
  }

  // The line `my` is over (ended, or failed to start): free the channel and play a waiting need line.
  function release(my) {
    if (my !== token) return;
    current = null; st.speaking = false; st.currentPriority = 0; st.currentKey = null;
    if (deferred) {
      const d = deferred; deferred = null;
      say(d.key, d.style, { onStart: d.onStart, deferred: true });
    }
  }

  // Synchronous part: priority / cooldown / mute decision, reservation of the channel, deferred slot.
  // opts: { priority, onStart, deferred }. onStart() runs when the line really starts (bubble sync).
  function admit(key, synthStyle = 'neutral', opts = {}) {
    const now = performance.now();
    st.muted = synth.muted;
    const priority = opts.priority ?? priorityOf(key);
    const d = decide(key, now, st, priority);
    if (!d.play) {
      if (d.defer) deferred = { key, style: synthStyle, onStart: opts.onStart };
      return { ...d, key };
    }
    if (priority === PRIORITY.need) deferred = null; // a need that plays now replaces a waiting need
    const my = ++token;
    if (d.interrupt) stopCurrent();
    current = null;
    st.speaking = true; st.currentPriority = priority; st.currentKey = key; st.startedAt = now;
    st.lastByKey[key] = now;
    return { ...d, key, my, synthStyle, onStart: opts.onStart };
  }

  async function start(a) {
    if (!a.play) return a;
    const { key, my, synthStyle } = a;
    const m = await loadManifest();
    const c = synth.ctx();
    const has = c && (m[lang] || []).includes(key);
    const buf = has ? await load(voiceUrl(lang, key)) : null;
    if (my !== token) return { play: false, why: 'superseded' };
    if (synth.muted) { release(my); return { play: false, why: 'muted' }; }
    a.onStart?.();
    if (buf) {
      const src = c.createBufferSource();
      src.buffer = buf; src.connect(synth.voiceBus());
      st.startedAt = performance.now();
      synth.setRecordedLevel(st.startedAt, buf.duration * 1000);
      src.onended = () => release(my);
      current = { src, stop: () => src.stop() };
      src.start();
      return { play: true, source: 'recorded', key };
    }
    synth.say(synthStyle); // fallback beeps
    st.startedAt = performance.now();
    setTimeout(() => release(my), 900);
    current = { stop: () => {} };
    return { play: true, source: 'synth', key };
  }

  // Returns the decision (for tests / QA hook).
  function say(key, synthStyle = 'neutral', opts = {}) {
    return start(admit(key, synthStyle, opts));
  }

  function stop() {
    token++; stopCurrent(); deferred = null;
    st.speaking = false; st.currentPriority = 0; st.currentKey = null;
  }

  return {
    say,
    admit,
    play: start,
    unlock() { st.unlocked = true; loadManifest(); },
    stop,
    status: () => ({ ...st, lastByKey: { ...st.lastByKey }, deferred: deferred?.key ?? null, manifest, lang }),
  };
}
