// main.js — boots Phaser 3.90 (vendored) after the fonts, mounts the DOM UI, registers the service worker.
import { RobotScene, W, H } from './scene.js';
import { createUi } from './ui.js';
import { safeStorage } from './storage.js';

export const VERSION = '1.0.1';

async function fontsReady() {
  try {
    await Promise.race([
      Promise.all(['700 20px "Chakra Petch"', '500 16px Rubik', '500 14px "JetBrains Mono"'].map((f) => document.fonts.load(f))),
      new Promise((r) => setTimeout(r, 2000)),
    ]);
  } catch { /* system fonts */ }
}

await fontsReady();
const ui = createUi(VERSION);
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'stage',
  width: W, height: H,
  backgroundColor: '#0c1016',
  scale: { mode: Phaser.Scale.ENVELOP, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 3 },
  render: { antialias: true, powerPreference: 'low-power' },
  fps: { target: 60 },
  banner: false,
});
game.scene.add('Robot', RobotScene, true, { ui, storage: safeStorage() });
window.__game = game;
document.getElementById('boot')?.remove();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
