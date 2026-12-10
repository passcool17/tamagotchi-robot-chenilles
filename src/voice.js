// voice.js — recorded voice lines (made by the Voix bot) with the synth beeps as fallback.
// Files: assets/voice/<lang>/<key>.mp3. assets/voice/manifest.json lists which files exist, so a
// missing file is never requested (no 404 in the console). Playback only after the first gesture,
// never two lines at once (the latest line wins), muted with the sound button.

export const VOICE_KEYS = ['hello', 'happy', 'eat', 'full', 'charge_start', 'charge_full', 'low_battery', 'tired',
  'play', 'bored', 'hungry', 'surprised', 'curious', 'sad', 'annoyed', 'sleepy', 'wake', 'drive', 'bump'];

export const COOLDOWN_MS = { drive: 8000, bump: 3000, curious: 6000 };
export const MIN_GAP_MS = 350; // back-to-back triggers: the newer line replaces the older

export const voiceUrl = (lang, key) => `assets/voice/${lang === 'en' ? 'en' : 'fr'}/${key}.mp3`;

// Pure decision. state = { speaking, startedAt, lastByKey: {key: ms}, unlocked, muted }
export function decide(key, now, state) {
  if (!VOICE_KEYS.includes(key)) return { play: false, why: 'unknown' };
  if (state.muted) return { play: false, why: 'muted' };
  if (!state.unlocked) return { play: false, why: 'locked' };
  const last = state.lastByKey?.[key];
  const cd = COOLDOWN_MS[key] ?? 0;
  if (last != null && now - last < cd) return { play: false, why: 'cooldown' };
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
  const st = { speaking: false, startedAt: -1e9, lastByKey: {}, unlocked: false, muted: false };
  let current = null;        // { stop() }
  let token = 0;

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
    st.speaking = false;
  }

  // Returns the decision (for tests / QA hook).
  async function say(key, synthStyle = 'neutral') {
    const now = performance.now();
    st.muted = synth.muted;
    const d = decide(key, now, st);
    if (!d.play) { if (d.why === 'gap' || d.why === 'cooldown') return d; return d; }
    const my = ++token;
    if (d.interrupt) stopCurrent();
    st.lastByKey[key] = now;
    const m = await loadManifest();
    const c = synth.ctx();
    const has = c && (m[lang] || []).includes(key);
    const buf = has ? await load(voiceUrl(lang, key)) : null;
    if (my !== token) return { play: false, why: 'superseded' };
    if (synth.muted) return { play: false, why: 'muted' };
    if (buf) {
      const src = c.createBufferSource();
      src.buffer = buf; src.connect(synth.voiceBus());
      const started = performance.now();
      st.speaking = true; st.startedAt = started;
      synth.setRecordedLevel(started, buf.duration * 1000);
      src.onended = () => { if (current && current.src === src) { current = null; st.speaking = false; } };
      current = { src, stop: () => src.stop() };
      src.start();
      return { play: true, source: 'recorded' };
    }
    synth.say(synthStyle); // fallback beeps
    st.speaking = true; st.startedAt = performance.now();
    const est = 900;
    setTimeout(() => { if (my === token) st.speaking = false; }, est);
    current = { stop: () => {} };
    return { play: true, source: 'synth' };
  }

  return {
    say,
    unlock() { st.unlocked = true; loadManifest(); },
    stop: stopCurrent,
    status: () => ({ ...st, lastByKey: { ...st.lastByKey }, manifest, lang }),
  };
}
