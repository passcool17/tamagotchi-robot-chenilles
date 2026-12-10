// ui.js — DOM side: need meters, care buttons, shared drive pad, speech line, status chip.
// Texts come from strings.js only. Buttons are real <button>s with labels (keyboard 1-4, M = mute).
import { createMoveInput, screenRelative2D } from '../vendor/touch-controls/touch-controls.js';
import { STATS, CONFIG, ageDays } from './logic.js';
import { t, getLang } from './strings.js';

const $ = (id) => document.getElementById(id);

export function createUi(version) {
  const lang = getLang();
  document.documentElement.lang = lang === 'en' ? 'en' : 'fr-CA';
  document.title = `${t('title')} ${version}`;
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t, { v: version }); });
  document.querySelectorAll('[data-t-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.tLabel)));
  const langLink = $('lang');
  langLink.textContent = t('langSwitch');
  langLink.href = lang === 'en' ? '?' : '?lang=en';

  let handlers = {};
  const unlock = () => handlers.unlock && handlers.unlock();
  const pad = createMoveInput({ element: $('pad'), keyboard: true, azerty: true, gamepad: true, onStart: unlock });

  const buttons = { feed: $('b-feed'), charge: $('b-charge'), play: $('b-play'), mood: $('b-mood') };
  for (const [id, el] of Object.entries(buttons)) {
    el.addEventListener('click', () => (id === 'mood' ? handlers.mood() : handlers.action(id)));
  }
  $('b-mute').addEventListener('click', () => handlers.mute());
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    unlock();
    const map = { Digit1: 'feed', Digit2: 'charge', Digit3: 'play', Digit4: 'mood' };
    if (map[e.code]) buttons[map[e.code]].click();
    if (e.code === 'KeyM') handlers.mute();
  });
  document.addEventListener('pointerdown', unlock, { capture: true });

  const meters = Object.fromEntries(STATS.map((k) => [k, { root: $('m-' + k), bar: $('m-' + k).querySelector('.fill'), val: $('m-' + k).querySelector('.val') }]));
  const shown = {};
  let msgTimer = 0, lastDrive = '', born = 0;

  return {
    bind(h) { handlers = h; },
    readPad() { const r = pad.read(); return screenRelative2D(r.x, r.y); },
    setNeeds(state, force) {
      if (state.born !== born) { born = state.born; $('age').textContent = t('age', { d: ageDays(state, Date.now()) }); }
      for (const k of STATS) {
        const v = Math.round(state[k]);
        if (!force && shown[k] === v) continue;
        shown[k] = v;
        const m = meters[k];
        m.bar.style.transform = `scaleX(${v / 100})`;
        m.val.textContent = `${v}`;
        m.root.setAttribute('aria-valuenow', String(v));
        m.root.dataset.level = v < CONFIG.critical ? 'critical' : v < CONFIG.low ? 'low' : 'ok';
      }
    },
    setCharging(on) {
      const b = buttons.charge.querySelector('.lbl');
      const want = t(on ? 'btnStop' : 'btnCharge');
      if (b.textContent !== want) b.textContent = want;
      buttons.charge.setAttribute('aria-pressed', on ? 'true' : 'false');
    },
    setMuted(m) {
      $('b-mute').setAttribute('aria-pressed', m ? 'true' : 'false');
      $('b-mute').setAttribute('aria-label', t(m ? 'muteOff' : 'muteOn'));
      $('b-mute').dataset.muted = m ? '1' : '0';
    },
    setMood(name) {
      buttons.mood.querySelector('.lbl').textContent = name || t('btnMood');
      buttons.mood.setAttribute('aria-pressed', name ? 'true' : 'false');
    },
    setDrive(text, mode) {
      if (text === lastDrive) return;
      lastDrive = text;
      const el = $('drive'); el.textContent = text; el.dataset.mode = mode;
    },
    message(text) {
      const el = $('say');
      el.textContent = text; el.classList.add('show');
      clearTimeout(msgTimer); msgTimer = setTimeout(() => el.classList.remove('show'), 3800);
    },
  };
}
