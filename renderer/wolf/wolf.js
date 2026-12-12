// Wolf TV additions to the launcher's interface (loaded after it by index.html).
// Nothing in the launcher's own code depends on this: if it fails, the launcher runs as before.

import { wolf, notify, confirmDialog, topOverlay } from './ui.js';
import { state, on } from '../js/state.js';
import { externalAction } from '../js/input.js';
import { activeProfileId } from '../js/profiles.js';
import { openQuickSettings, isQuickOpen, restoreDisplay } from './quicksettings.js';
import { initConnectScreen } from './connect.js';
import { initPlayers } from './players.js';
import { initAiPill, openDevMode, currentFps } from './devmode.js';
import { initCopyPaste, typeFromPhone } from './share.js';
import { maybeAnnounceWrapped } from './playtime.js';
import { applyBackground, openCustomize } from './customize.js';
import { openApps } from './apps.js';
import { openWolfStore, STORE_SVG, loadPic } from './store.js';
import { watchSwitcherButton } from './switcher.js';
import { openAvatarPicker } from './avatars.js';

// Settings › Profile and the welcome screen's "Choose Picture…" open Wolf TV's picture picker.
window.wolfAvatars = { open: (id) => openAvatarPicker(id) };

// Home's store tile opens Wolf Store (renderer/js/views/home.js and ui/tiles.js check for this).
window.wolfStore = { open: () => openWolfStore(), svg: STORE_SVG, hero: null };
(window.wolf ? window.wolf.invoke('wolf:store:app', 'org.vinegarhq.Sober') : Promise.resolve(null))
  .then((d) => (d && d.screenshots && d.screenshots[0] ? loadPic(d.screenshots[0]) : null))
  .then((r) => { if (r) window.wolfStore.hero = r.src; }).catch(() => {});
import { playIntro, introEnabled } from './intro.js';
import { cameraState } from './camera.js';
import { initAiGlow } from './aiglow.js';

const devOpen = () => openDevMode();
const quick = () => openQuickSettings({ onDev: devOpen });

/* December: a Santa hat on the profile pictures (renderer/wolf/local/santa-hat.png, kept out of git; else our own drawing). */
const HAT_SVG = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3b3b"/><stop offset="1" stop-color="#b40d14"/></linearGradient></defs><path d="M46 78C40 40 70 8 112 12c22 2 34 22 38 52L46 78z" fill="url(#r)"/><path d="M50 40C40 50 30 66 26 82" stroke="#c4121a" stroke-width="16" stroke-linecap="round" fill="none"/><rect x="38" y="68" width="120" height="30" rx="15" fill="#f4f4f4"/><circle cx="24" cy="86" r="15" fill="#f4f4f4"/></svg>')}`;
function xmas() {
  const on = new Date().getMonth() === 11;
  document.body.classList.toggle('wolf-xmas', on);
  if (on && !document.body.style.getPropertyValue('--wolf-hat')) {
    const img = new Image();
    img.onload = () => document.body.style.setProperty('--wolf-hat', `url("${img.src}")`);   // (full address: a var()'s url is read from wolf.css's folder)
    img.onerror = () => document.body.style.setProperty('--wolf-hat', `url("${HAT_SVG}")`);
    img.src = new URL('wolf/local/santa-hat.png', location.href).href;
  }
}

async function start() {
  xmas();
  setInterval(xmas, 3600 * 1000);
  // Lighter effects on Windows (the TV's PC has a small Intel graphics chip).
  if (wolf.platform === 'win32' || (navigator.hardwareConcurrency || 8) <= 4) document.body.classList.add('wolf-lite');
  restoreDisplay();
  applyBackground().catch(() => {});
  initConnectScreen();
  initPlayers();
  initAiPill();
  initAiGlow();
  initCopyPaste();

  // Everything in English (unless you already picked a language in Settings).
  try {
    if (!localStorage.getItem('wolf.lang') && (!state.settings.language || state.settings.language === 'auto')) {
      localStorage.setItem('wolf.lang', '1');
      window.api.setSettings({ language: 'en' }).then(() => location.reload()).catch(() => {});
      return;
    }
  } catch {}

  // (Not over the first-time setup: it asks for the PS button itself.)
  setTimeout(() => { if (introEnabled() && document.body.classList.contains('booting') && !document.body.classList.contains('in-setup')) playIntro(); }, 50);

  // Who's playing (for play time and Year in Review, per profile).
  const sendProfile = () => { try { wolf.send('wolf:profile', activeProfileId()); } catch {} };
  sendProfile();
  on('settings', sendProfile);

  /* ------------------------------------------------ shortcuts and long press */
  watchSwitcherButton();   // hold Create (or F7): open apps
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.key === 'F3') { e.preventDefault(); if (!document.querySelector('#overlays > .qm:not(.closing)')) externalAction('guide'); }
    else if (e.key === 'F4') { e.preventDefault(); openApps(); }
    else if (e.key === 'F6') { e.preventDefault(); openCustomize(); }
  }, true);
  // The PS / Home button opens the launcher's PS5 Control Center (Wolf TV's screens are in its bar:
  // Wi-Fi and More, Apps, Customize). Controllers only count as activity here, a few times a second.
  setInterval(() => {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (pads.some((p) => p.buttons.some((b) => b.pressed) || p.axes.some((a) => Math.abs(a) > 0.5))) activity();
  }, 400);

  /* -------------------------------------------------------- activity (standby) */
  let lastAct = 0;
  function activity() { const n = Date.now(); if (n - lastAct > 20000) { lastAct = n; wolf.send('wolf:activity'); } }
  addEventListener('keydown', activity, true);
  addEventListener('pointermove', activity, true);

  /* ------------------------------------------------------- events from main */
  wolf.on(async (ev) => {
    if (ev.type === 'confirm') {
      const ok = await confirmDialog({ title: ev.title, detail: ev.detail, yes: 'Allow', no: 'Don\'t allow' });
      wolf.invoke('wolf:confirm:answer', ev.id, ok);
    } else if (ev.type === 'phone-action') {
      activity();
      if (ev.action === 'options' && !topOverlay()) externalAction('guide');
      else externalAction(ev.action, { repeat: !!ev.held });
    } else if (ev.type === 'phone-text') {
      typeFromPhone(ev.text, ev.enter);
    } else if (ev.type === 'background-added') {
      localStorage.setItem('wolf.bg', JSON.stringify({ file: ev.file }));
      applyBackground();
      notify('New background', 'Sent from your phone');
    }
  });

  /* ------------------------------------------------------ low battery warning */
  const warned = new Map();
  const checkBatteries = async () => {
    const list = await wolf.invoke('wolf:batteries').catch(() => []);
    for (const b of list || []) {
      const level = b.charging ? 100 : b.percent;
      const was = warned.get(b.id) ?? 100;
      if (level <= 5 && was > 5) notify(`${b.name}: battery almost empty (${b.percent}%)`, 'Plug it in now or it will turn off.', { kind: 'controller', icon: 'gamepad', error: true });
      else if (level <= 15 && was > 15) notify(`${b.name}: low battery (${b.percent}%)`, 'Charge it soon.', { kind: 'controller', icon: 'gamepad' });
      warned.set(b.id, level);
    }
  };
  setInterval(checkBatteries, 60000);
  setTimeout(checkBatteries, 15000);

  /* -------------------------------------------- state for the AI / Developer Mode */
  setInterval(() => {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean).map((p) => p.id) : [];
    wolf.send('wolf:report', { camera: cameraState(), controllers: pads, fps: currentFps() });
  }, 5000);
  for (const lvl of ['error']) {
    const orig = console[lvl].bind(console);
    console[lvl] = (...a) => { try { wolf.send('wolf:log', lvl, a.map((x) => (x instanceof Error ? x.stack : String(x))).join(' ')); } catch {} orig(...a); };
  }
  addEventListener('error', (e) => wolf.send('wolf:log', 'error', `${e.message} @ ${e.filename}:${e.lineno}`));
  addEventListener('unhandledrejection', (e) => wolf.send('wolf:log', 'error', `Unhandled: ${e.reason && (e.reason.stack || e.reason.message || e.reason)}`));

  maybeAnnounceWrapped();
  window.wolfTV = { quick, openApps, openCustomize, openDevMode };   // (for the console / tests)
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
