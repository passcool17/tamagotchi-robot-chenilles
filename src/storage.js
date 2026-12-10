// storage.js — localStorage with its own keys (trk.*), injectable for tests; falls back to memory.
import { createState, deserialize, serialize } from './logic.js';

export const SAVE_KEY = 'trk.save.v1';
export const PREFS_KEY = 'trk.prefs.v1';

export function safeStorage() {
  try {
    const s = window.localStorage;
    s.setItem('trk.probe', '1'); s.removeItem('trk.probe');
    return s;
  } catch {
    const mem = new Map();
    return { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  }
}

export function loadPet(storage, now) {
  const raw = storage.getItem(SAVE_KEY);
  return raw ? deserialize(raw, now) : createState(now);
}
export function savePet(storage, s) { try { storage.setItem(SAVE_KEY, serialize(s)); } catch { /* quota: next save retries */ } }

export function loadPrefs(storage) {
  let o = null;
  try { o = JSON.parse(storage.getItem(PREFS_KEY)); } catch { /* bad prefs -> defaults */ }
  return { muted: !!(o && o.muted) };
}
export function savePrefs(storage, p) { try { storage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* ignore */ } }
