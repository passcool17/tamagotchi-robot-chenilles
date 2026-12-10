import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const core = JSON.parse(sw.match(/const CORE = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));

test('every precached file exists', () => {
  for (const f of core) if (f !== './') assert.ok(existsSync(new URL(f, root)), f);
});
test('every src module is precached', () => {
  for (const f of readdirSync(new URL('src', root))) assert.ok(core.includes('src/' + f), f);
});
test('cache name matches the game version and only trk-* caches are deleted', () => {
  const v = readFileSync(new URL('src/main.js', root), 'utf8').match(/VERSION = '([\d.]+)'/)[1];
  assert.ok(sw.includes(`'trk-${v}'`));
  assert.ok(sw.includes("k.startsWith('trk-')"));
});
