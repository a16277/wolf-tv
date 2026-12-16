// Wolf TV additions to the launcher's interface (loaded after it by index.html).
// Nothing in the launcher's own code depends on this: if it fails, the launcher runs as before.

import { wolf, notify, confirmDialog, topOverlay } from './ui.js';
import { state, on, emit } from '../js/state.js';
import { externalAction } from '../js/input.js';
import { activeProfileId } from '../js/profiles.js';
import { openQuickSettings, isQuickOpen, restoreDisplay } from './quicksettings.js';
import { initConnectScreen } from './connect.js';
import { initPlayers } from './players.js';
import { initAiPill, openDevMode, currentFps, devSections } from './devmode.js';
import { initCopyPaste, typeFromPhone } from './share.js';
import { maybeAnnounceWrapped } from './playtime.js';
import { applyBackground, openCustomize, customizeSections } from './customize.js';
import { openApps } from './apps.js';
import { openWolfStore, STORE_SVG, loadPic } from './store.js';
import { watchSwitcherButton, openSwitcher } from './switcher.js';
import { networkPanel } from './ccnetwork.js';
import { wifiItems, scanWifi } from './wifi.js';
import { wrappedSeason, openPlaytime } from './playtime.js';
import { router } from '../js/app.js';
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

/** Open a screen by name (the AI's ui_open tool). */
async function openByName(name) {
  const closeTop = () => { for (let i = 0; i < 6 && topOverlay(); i++) externalAction('back'); };
  const cc = async (panel) => {
    const q = router.quick;
    if (!q) return;
    if (panel) q.openTo(panel);
    else if (!q.ctl) q.open();
  };
  switch (name) {
    case 'home': closeTop(); router.home ? router.home() : router.open('home'); return 'Home';
    case 'library': closeTop(); router.open('library'); return 'Game Library';
    case 'settings': closeTop(); router.open('settings'); return 'Settings';
    case 'search': closeTop(); router.openSearch ? router.openSearch() : router.open('search'); return 'Search';
    case 'store': openWolfStore(); return 'Wolf Store';
    case 'apps': openApps(); return 'Apps';
    case 'customize': openCustomize(); return 'Customize';
    case 'control_center': await cc(null); return 'Control Center';
    case 'network': await cc('wolf-network'); return 'Control Center › Network';
    case 'developer': openDevMode(); return 'Developer Mode';
    case 'playtime': openPlaytime(); return 'Play Time';
    default: return `Unknown screen ${name}`;
  }
}
const quick = () => openQuickSettings({ onDev: devOpen });

/* December: a Santa hat on the profile pictures (our own drawing; renderer/wolf/local/santa-hat.png, kept out of git, wins if it's there). */
const HAT_SVG = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140"><defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2373a"/><stop offset=".6" stop-color="#d11a22"/><stop offset="1" stop-color="#8f0b12"/></linearGradient><radialGradient id="f" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#f1f1f1"/><stop offset="1" stop-color="#cfcfd4"/></radialGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d9d9de"/></linearGradient></defs><path d="M34 104C40 58 74 22 122 20c38-2 58 26 56 66l-12 18z" fill="url(#r)"/><path d="M136 50c10 16 18 34 30 54h-16c-4-18-10-38-14-54z" fill="#000" opacity=".16"/><path d="M60 70c12-24 34-38 58-42" stroke="#fff" stroke-opacity=".22" stroke-width="7" stroke-linecap="round" fill="none"/><rect x="18" y="94" width="166" height="32" rx="16" fill="url(#b)"/><rect x="18" y="94" width="166" height="32" rx="16" fill="none" stroke="#000" stroke-opacity=".08" stroke-width="2"/><circle cx="172" cy="90" r="17" fill="url(#f)"/></svg>')}`;
function xmas() {
  const on = new Date().getMonth() === 11;
  document.body.classList.toggle('wolf-xmas', on);
  if (on && !document.body.style.getPropertyValue('--wolf-hat')) {
    const img = new Image();
    img.onload = () => { document.body.style.setProperty('--wolf-hat', `url("${img.src}")`); document.body.classList.toggle('wolf-hat-photo', img.src !== HAT_SVG); };   // (full address: a var()'s url is read from wolf.css's folder)
    img.onerror = () => document.body.style.setProperty('--wolf-hat', `url("${HAT_SVG}")`);
    // Your own picture in Wolf TV's data folder first (santa-hat.png), then renderer/wolf/local/, then our drawing.
    wolf.invoke('wolf:hat').catch(() => null).then((own) => { img.src = own || new URL('wolf/local/santa-hat.png', location.href).href; });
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
      if (ev.action === 'options' && !topOverlay() && !ev.exact) externalAction('guide');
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
  // For the Control Center (quickmenu.js), the AI's ui_open tool (main/wolf/mcp.js) and tests.
  // Settings › Wi-Fi: the network state is read when it opens, the networks are searched for.
  let wifiNet = null;
  const readNet = () => wolf.invoke('wolf:network').catch(() => null).then((n) => { if (n) wifiNet = n; return n; });
  const wifiEnter = async () => { await readNet(); emit('wolf-wifi'); if (wifiNet && wifiNet.wifi.on) scanWifi(); };
  const wifiRecheck = async () => { wifiNet = await wolf.invoke('wolf:network:fresh').catch(() => wifiNet); emit('wolf-wifi'); if (wifiNet && wifiNet.wifi && wifiNet.wifi.on) scanWifi(); };
  const wifiSections = () => [{ label: 'Networks', items: () => wifiItems(wifiNet, wifiRecheck) }];
  window.wolfTV = { wifiEnter, wifiSections, quick, openApps, openCustomize, openDevMode, openSwitcher, networkPanel, wrappedSeason, devSections, customizeSections, router, open: openByName };
  devSections(router);
  customizeSections(router);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
