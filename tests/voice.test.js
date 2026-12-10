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
