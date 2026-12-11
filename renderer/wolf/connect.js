// Wolf TV: the "Connecting controller" screen (Apple / PS5 quality).
// Left: the controller as a white line drawing that draws itself (~1 s), then glows.
// Right: "Connecting…" → "Connected ✓" with the controller's name. Closes by itself
// 2.5 s after it's connected; ✕ / B / Back closes it straight away.

import { h, openScreen, sfx, icon, wolf } from './ui.js';
import { controllerSvg, detectController, CONTROLLERS } from './controllers.js';

const STARTED = Date.now();
const announced = new Set();
let current = null;

export function showConnecting(kind, { name, connected = true, player = null } = {}) {
  if (current) current.close();
  const title = h('div', { class: 'cc-title' }, 'Connecting…');
  const sub = h('div', { class: 'cc-name' }, name || (CONTROLLERS[kind] || CONTROLLERS.generic).name);
  const check = h('div', { class: 'cc-check', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>' });
  const art = h('div', { class: 'cc-art', html: controllerSvg(kind, 'draw') });
  const close = h('button', { class: 'wf cc-close', 'aria-label': 'Close', html: icon('close') });
  const root = h('div', { class: 'wolf-layer cc-layer' },
    h('div', { class: 'cc-card' }, close, art, h('div', { class: 'cc-text' }, h('div', { class: 'cc-row' }, title, check), sub,
      player ? h('div', { class: 'cc-player' }, `Player ${player}`) : null)));
  const scr = openScreen(root, { closeDelay: 520, onClose: () => { if (current === scr) current = null; } });
  close.addEventListener('click', () => scr.close());
  current = scr;
  const done = () => {
    root.classList.add('connected');
    title.textContent = 'Connected';
    sfx.checkOn ? sfx.checkOn() : sfx.select && sfx.select();
    setTimeout(() => scr.close(), 2600);
  };
  if (connected) setTimeout(done, 1250);
  return { done, close: () => scr.close() };
}

export function initConnectScreen() {
  window.addEventListener('gamepadconnected', (e) => {
    const g = e.gamepad;
    const key = `${g.id}#${g.index}`;
    if (announced.has(key)) return;
    announced.add(key);
    // Controllers already on when Wolf TV starts don't get the screen (only new connections).
    if (Date.now() - STARTED < 8000) return;
    showConnecting(detectController(g.id));
  });
  window.addEventListener('gamepaddisconnected', (e) => announced.delete(`${e.gamepad.id}#${e.gamepad.index}`));
  // The TV remote (Flirc) is a keyboard to the PC: the system helper tells us when it's plugged in.
  wolf.on((ev) => { if (ev.type === 'tvremote') showConnecting('tv', { name: 'TV Remote' }); });
}
