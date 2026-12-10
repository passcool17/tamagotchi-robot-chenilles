import test from 'node:test';
import assert from 'node:assert/strict';
import { EN, FR, t, getLang } from '../src/strings.js';
import { EMOTIONS } from '../src/emotion.js';
import { readFileSync } from 'node:fs';

test('EN and FR have exactly the same keys, none empty', () => {
  assert.deepEqual(Object.keys(FR).sort(), Object.keys(EN).sort());
  for (const [k, v] of Object.entries(FR)) assert.ok(v.trim(), k);
});

test('placeholders match between languages', () => {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const k of Object.keys(EN)) assert.equal(ph(FR[k]), ph(EN[k]), k);
});

test('every key used in the code and html exists', () => {
  const src = ['src/scene.js', 'src/ui.js', 'src/logic.js', 'index.html'].map((f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n');
  const used = new Set([...src.matchAll(/\bt\('(\w+_?)'/g), ...src.matchAll(/data-t(?:-label)?="(\w+)"/g), ...src.matchAll(/key: '(\w+)'/g)].map((m) => m[1]));
  for (const m of EMOTIONS) used.add('mood_' + m);
  for (const m of ['forward', 'reverse', 'turn', 'bump', 'stop']) used.add('drive_' + m);
  for (const k of used) if (!k.endsWith('_')) assert.ok(k in EN, k);
});

test('default French, ?lang=en for English, vars filled', () => {
  assert.equal(getLang(''), 'fr');
  assert.equal(getLang('?lang=en'), 'en');
  assert.equal(t('age', { d: 3 }, 'fr'), 'Jour 3');
  assert.equal(t('age', { d: 3 }, 'en'), 'Day 3');
});
