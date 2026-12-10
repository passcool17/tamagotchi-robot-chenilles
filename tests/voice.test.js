import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_KEYS, decide, RESULT_VOICE, EMOTION_VOICE, voiceUrl, COOLDOWN_MS } from '../src/voice.js';
import { readFileSync } from 'node:fs';

const base = { speaking: false, startedAt: 0, lastByKey: {}, unlocked: true, muted: false };

test('19 voice keys, exactly the requested list', () => {
  assert.equal(VOICE_KEYS.length, 19);
  assert.deepEqual([...VOICE_KEYS].sort(), ['annoyed', 'bored', 'bump', 'charge_full', 'charge_start', 'curious', 'drive', 'eat', 'full', 'happy', 'hello', 'hungry', 'low_battery', 'play', 'sad', 'sleepy', 'surprised', 'tired', 'wake']);
});

test('silent before first gesture and when muted', () => {
  assert.equal(decide('hello', 1000, { ...base, unlocked: false }).why, 'locked');
  assert.equal(decide('hello', 1000, { ...base, muted: true }).why, 'muted');
  assert.equal(decide('nope', 1000, base).why, 'unknown');
});

test('latest line wins: a new line interrupts the one speaking', () => {
  const d = decide('eat', 1100, { ...base, speaking: true, startedAt: 1000 });
  assert.equal(d.play, true); assert.equal(d.interrupt, true);
});

test('drive cooldown ~8 s, bump 3 s; other keys no cooldown', () => {
  assert.equal(COOLDOWN_MS.drive, 8000);
  assert.equal(decide('drive', 5000, { ...base, lastByKey: { drive: 1000 } }).why, 'cooldown');
  assert.equal(decide('drive', 9500, { ...base, lastByKey: { drive: 1000 } }).play, true);
  assert.equal(decide('bump', 3000, { ...base, lastByKey: { bump: 1000 } }).why, 'cooldown');
  assert.equal(decide('eat', 1100, { ...base, lastByKey: { eat: 1000 } }).play, true);
});

test('every game result and emotion maps to a known voice key', () => {
  for (const v of [...Object.values(RESULT_VOICE), ...Object.values(EMOTION_VOICE)]) assert.ok(VOICE_KEYS.includes(v), v);
});

test('file path assets/voice/<lang>/<key>.mp3; manifest lists only known keys', () => {
  assert.equal(voiceUrl('fr', 'hello'), 'assets/voice/fr/hello.mp3');
  assert.equal(voiceUrl('xx', 'eat'), 'assets/voice/fr/eat.mp3');
  const m = JSON.parse(readFileSync(new URL('../assets/voice/manifest.json', import.meta.url), 'utf8'));
  for (const lang of ['fr', 'en']) for (const k of m[lang]) assert.ok(VOICE_KEYS.includes(k), k);
});

test('v1.0.3: manifest lists 19/19 keys per language and every listed mp3 exists and is a real mp3', () => {
  const m = JSON.parse(readFileSync(new URL('../assets/voice/manifest.json', import.meta.url), 'utf8'));
  for (const lang of ['fr', 'en']) {
    assert.deepEqual([...m[lang]].sort(), [...VOICE_KEYS].sort(), lang);
    for (const k of m[lang]) {
      const buf = readFileSync(new URL(`../assets/voice/${lang}/${k}.mp3`, import.meta.url));
      assert.ok(buf.length > 5000, `${lang}/${k} too small`);
      const id3 = buf.subarray(0, 3).toString('latin1') === 'ID3';
      assert.ok(id3 || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0), `${lang}/${k} not mp3`);
    }
  }
});

// ---- v1.0.4 priority rules ----
import { PRIORITY, priorityOf } from '../src/voice.js';

test('v1.0.4 priorities: reaction > drive/bump ambient > needs', () => {
  assert.ok(PRIORITY.reaction > PRIORITY.ambient && PRIORITY.ambient > PRIORITY.need);
  for (const k of ['hello', 'eat', 'full', 'play', 'tired', 'charge_start', 'wake', 'charge_full', 'surprised', 'curious', 'happy', 'sad', 'annoyed', 'sleepy']) assert.equal(priorityOf(k), PRIORITY.reaction, k);
  for (const k of ['drive', 'bump']) assert.equal(priorityOf(k), PRIORITY.ambient, k);
  for (const k of ['low_battery', 'hungry', 'bored']) assert.equal(priorityOf(k), PRIORITY.need, k);
});

test('v1.0.4 floor tap: drive (ambient) is skipped while curious (reaction) is playing or loading', () => {
  const busyCurious = { ...base, speaking: true, currentPriority: PRIORITY.reaction };
  const d = decide('drive', 1024, busyCurious);
  assert.equal(d.play, false); assert.equal(d.why, 'lower-priority');
});

test('v1.0.4 Play refused: need low_battery is deferred while tired (reaction) is playing', () => {
  const d = decide('low_battery', 1100, { ...base, speaking: true, currentPriority: PRIORITY.reaction });
  assert.equal(d.play, false); assert.equal(d.defer, true);
});

test('v1.0.4 need deferred while ambient drive plays; ambient skipped while need plays', () => {
  assert.equal(decide('hungry', 1100, { ...base, speaking: true, currentPriority: PRIORITY.ambient }).defer, true);
  assert.equal(decide('drive', 1100, { ...base, speaking: true, currentPriority: PRIORITY.need }).play, true); // reaction/ambient > need: drive may cut a need
});

test('v1.0.4 equal priority keeps "latest wins"; reaction cuts anything', () => {
  const d = decide('eat', 1100, { ...base, speaking: true, currentPriority: PRIORITY.reaction });
  assert.equal(d.play, true); assert.equal(d.interrupt, true);
  const r = decide('surprised', 1100, { ...base, speaking: true, currentPriority: PRIORITY.need });
  assert.equal(r.play, true); assert.equal(r.interrupt, true);
});

test('v1.0.4 refuse-drive uses low_battery key but as a reaction (override)', () => {
  const d = decide('low_battery', 1100, { ...base, speaking: true, currentPriority: PRIORITY.reaction }, PRIORITY.reaction);
  assert.equal(d.play, true);
});

// Engine-level: reservation while loading + deferred need played at the end.
function fakeSynth() {
  const ended = [];
  const ctx = { state: 'running', createBufferSource() { const s = { connect() {}, start() { ended.push(s); }, stop() { s.onended && s.onended(); } }; return s; } };
  return { muted: false, ctx: () => ctx, voiceBus: () => ({}), setRecordedLevel() {}, say() {}, ended };
}

test('v1.0.4 engine: channel reserved at admit (before load), deferred need plays after reaction ends', async () => {
  const { createVoice } = await import('../src/voice.js');
  const synth = fakeSynth();
  const v = createVoice({ synth, lang: 'fr', manifestUrl: 'file:///nonexistent/manifest.json' });
  v.unlock();
  const a = v.admit('tired');
  assert.equal(a.play, true);
  assert.equal(v.status().speaking, true); // reserved while loading
  const n = v.admit('low_battery', 'sad', { priority: PRIORITY.need });
  assert.equal(n.defer, true);
  assert.equal(v.status().deferred, 'low_battery');
  const dr = v.admit('drive');
  assert.equal(dr.play, false);
  await v.play(a); // synth fallback (no manifest) -> ends after 900 ms
  assert.equal(v.status().currentKey, 'tired');
  await new Promise((r) => setTimeout(r, 1000));
  assert.equal(v.status().currentKey, 'low_battery'); // deferred need played
  assert.equal(v.status().deferred, null);
});
