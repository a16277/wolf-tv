// Wolf TV: Quick Settings, sliding in from the LEFT like a phone's (over any game or app).
// Opens with a long press of the PS / Home button, F3, or the phone's ≡ button.
// Every tile shows the real state of the PC and changes it straight away.

import { h, openScreen, slider, icon, sfx, wolf, notify, confirmDialog } from './ui.js';
import { api, state, setSetting } from '../js/state.js';
import { controllerSvg, detectController } from './controllers.js';

const AIRPLANE = '<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V8.5l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-5l8 2.5z"/></svg>';
let screen = null;
let dimEl = null;

/** Software dimming when the TV doesn't take DDC/CI brightness (and warm night light). */
export function softDim(percent) {
  if (!dimEl) { dimEl = h('div', { id: 'wolf-dim' }); document.body.append(dimEl); }
  dimEl.style.opacity = String(Math.max(0, Math.min(0.85, (100 - percent) / 100 * 0.85)));
}

export function isQuickOpen() { return !!screen; }

export async function openQuickSettings({ onDev } = {}) {
  if (screen) { screen.close(); return; }
  const tiles = h('div', { class: 'qs-tiles' });
  const sliders = h('div', { class: 'qs-sliders' });
  const pads = h('div', { class: 'qs-pads' });
  const clips = h('div', { class: 'qs-clips' });
  const clock = h('div', { class: 'qs-clock' });
  const netLine = h('div', { class: 'qs-net' });
  const current = h('div', { class: 'qs-current' });
  const version = h('div', { class: 'wf qs-version' }, `Wolf TV ${state.info && state.info.version ? state.info.version : ''}`.trim());

  const link = (id, ic, label, open) => h('button', { class: 'wf qs-link', 'data-id': id, onclick: async () => { screen.close(); await open(); } }, h('span', { html: icon(ic) }), label);
  const links = h('div', { class: 'qs-links' },
    link('apps', 'grid', 'Apps', async () => (await import('./apps.js')).openApps()),
    link('customize', 'palette', 'Customize', async () => (await import('./customize.js')).openCustomize()),
    link('playtime', 'clock', 'Play time', async () => (await import('./playtime.js')).openPlaytime()),
    ...(await import('./playtime.js')).wrappedSeason() ? [link('year', 'sparkle', 'Your year', async () => (await import('./playtime.js')).openWrapped())] : [],
    ...(localStorage.getItem('wolf.dev') === '1' ? [link('dev', 'sliders', 'Developer', async () => onDev && onDev())] : []));

  const footer = h('div', { class: 'qs-footer' },
    powerBtn('sleep', 'moon', 'Sleep'), powerBtn('restart', 'restart', 'Restart'), powerBtn('shutdown', 'power', 'Turn off'));

  const panel = h('aside', { class: 'qs-panel' },
    h('div', { class: 'qs-head' }, clock, netLine),
    current, links, tiles, sliders,
    h('div', { class: 'qs-label' }, 'Controllers'), pads,
    h('div', { class: 'qs-label' }, 'Copied'), clips,
    footer, version);
  const root = h('div', { class: 'wolf-layer qs-layer' }, panel);
  root.addEventListener('click', (e) => { if (e.target === root) screen && screen.close(); });

  // 7 presses on the version: Developer Mode (like Android).
  let taps = 0, tapT = 0;
  version.addEventListener('click', () => {
    const now = Date.now();
    taps = now - tapT < 1500 ? taps + 1 : 1;
    tapT = now;
    if (localStorage.getItem('wolf.dev') === '1') { if (taps === 1 && onDev) { screen.close(); onDev(); } return; }
    if (taps >= 3 && taps < 7) notify(`${7 - taps} more to become a developer`, '', { duration: 1500 });
    if (taps >= 7) { localStorage.setItem('wolf.dev', '1'); notify('You are now a developer', 'Developer Mode is on (press the version again to open it)'); sfx.platinum && sfx.platinum(); }
  });

  screen = openScreen(root, { onClose: () => { screen = null; clearInterval(timer); } });
  sfx.optionsOpen && sfx.optionsOpen();

  /* ------------------------------------------------------------ state */
  let net = null, bt = null, vol = null, bright = null, night = null;
  const dnd = () => localStorage.getItem('wolf.dnd') === '1';

  function tile(id, ic, label, sub, on, click) {
    const el = h('button', { class: `wf qs-tile${on ? ' on' : ''}`, 'data-id': id, onclick: click },
      h('span', { class: 'qs-tic', html: ic === 'airplane' ? AIRPLANE : icon(ic) }), h('span', { class: 'qs-tl' }, label), h('span', { class: 'qs-ts' }, sub || (on ? 'On' : 'Off')));
    return el;
  }

  async function refresh() {
    const keep = screen && screen.focused && screen.focused.dataset.id;
    const [n, b, v, br, nl, cur] = await Promise.all([
      wolf.invoke('wolf:network').catch(() => null),
      api.btState ? api.btState().catch(() => null) : null,
      api.getVolume ? api.getVolume().catch(() => null) : null,
      api.getBrightness ? api.getBrightness().catch(() => null) : null,
      api.getNightLight ? api.getNightLight().catch(() => null) : null,
      wolf.invoke('wolf:usage:current').catch(() => null),
    ]);
    net = n; bt = b; vol = v; bright = br; night = nl;
    const time = new Date();
    clock.textContent = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    netLine.innerHTML = '';
    netLine.append(h('span', { html: icon(net && net.online ? 'wifi' : 'globe') }),
      net ? (net.ethernet ? 'Ethernet' : net.wifi.ssid || (net.online ? 'Online' : 'Offline')) : 'Network');
    current.innerHTML = '';
    if (cur) {
      current.append(h('div', { class: 'qs-cur-t' }, cur.kind === 'app' ? 'Using' : 'Playing'), h('div', { class: 'qs-cur-n' }, cur.name),
        h('button', { class: 'wf wbtn danger small', 'data-id': 'closegame', onclick: async () => {
          if (await confirmDialog({ title: `Close ${cur.name}?`, yes: 'Close', no: 'Cancel', danger: true })) { await wolf.invoke('wolf:usage:close'); notify(`${cur.name} closed`); refresh(); }
        } }, cur.kind === 'app' ? 'Close app' : 'Close game'));
    }

    tiles.innerHTML = '';
    tiles.append(
      tile('dnd', 'moon', 'Do not disturb', dnd() ? 'On' : 'Off', dnd(), () => { localStorage.setItem('wolf.dnd', dnd() ? '0' : '1'); applyDnd(); refresh(); }),
      tile('airplane', 'airplane', 'Airplane mode', net && net.airplane ? 'On' : 'Off', net && net.airplane, async () => { await wolf.invoke('wolf:airplane', !(net && net.airplane)); refresh(); }),
      tile('wifi', 'wifi', 'Wi-Fi', net && net.wifi.on ? (net.wifi.ssid || 'On') : net && net.wifi.available ? 'Off' : 'Not available', net && net.wifi.on, async () => { await wolf.invoke('wolf:wifi', !(net && net.wifi.on)); refresh(); }),
      tile('bt', 'bluetooth', 'Bluetooth', bt && bt.available ? (bt.on ? connectedName(bt) || 'On' : 'Off') : 'Not available', bt && bt.on, async () => { if (bt && bt.available) { await api.btRadio(!bt.on); refresh(); } }),
      tile('night', 'nightLight', 'Night light', night && night.available ? (night.on ? 'On' : 'Off') : 'Warm screen', night && night.available ? night.on : localStorage.getItem('wolf.warm') === '1', async () => {
        if (night && night.available) await api.setNightLight(!night.on);
        else { localStorage.setItem('wolf.warm', localStorage.getItem('wolf.warm') === '1' ? '0' : '1'); applyWarm(); }
        refresh();
      }),
      tile('mute', vol && vol.muted ? 'mute' : 'volume', 'Mute', vol && vol.muted ? 'On' : 'Off', vol && vol.muted, async () => { if (vol) { await api.setMute(!vol.muted); refresh(); } }),
    );

    if (!sliders.childElementCount) {
      const hasDdc = Array.isArray(bright) && bright.length > 0;
      const b0 = hasDdc ? bright[0].percent : +(localStorage.getItem('wolf.soft') || 100);
      sliders.append(
        slider({ label: hasDdc ? 'Brightness' : 'Brightness (screen)', iconName: 'sun', value: b0, onInput: (v) => {
          if (hasDdc) api.setBrightness(v).catch(() => { notify('Brightness', 'The TV did not accept it: dimming the picture instead'); softDim(v); });
          else { localStorage.setItem('wolf.soft', v); softDim(v); }
        } }),
        slider({ label: 'Volume', iconName: 'volume', value: vol ? vol.volume : 50, onInput: (v) => api.setVolume && api.setVolume(v) }),
      );
    }

    pads.innerHTML = '';
    const bats = await wolf.invoke('wolf:batteries').catch(() => []);
    const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
    const seen = new Set();
    for (const g of gp) {
      const kind = detectController(g.id);
      const bat = bats.find((x) => (kind === 'dualsense' || kind === 'dualshock4' ? x.kind === 'ps' : kind === 'xbox' ? x.kind === 'xbox' : x.kind === 'nintendo') && !seen.has(x.id));
      if (bat) seen.add(bat.id);
      pads.append(padRow(kind, bat));
    }
    for (const b2 of bats) if (!seen.has(b2.id)) pads.append(padRow(b2.kind === 'ps' ? 'dualsense' : b2.kind === 'nintendo' ? 'switchpro' : 'xbox', b2, b2.name));
    if (!pads.childElementCount) pads.append(h('div', { class: 'qs-empty' }, 'No controllers connected'));

    clips.innerHTML = '';
    const hist = await wolf.invoke('wolf:clip:history').catch(() => []);
    for (const t of hist.slice(0, 4)) clips.append(h('button', { class: 'wf qs-clip', onclick: async () => { await wolf.invoke('wolf:clip:write', t); notify('Copied', t.slice(0, 80)); } }, t.length > 70 ? `${t.slice(0, 70)}…` : t));
    if (!hist.length) clips.append(h('div', { class: 'qs-empty' }, 'Nothing copied yet'));
    if (hist.length) clips.append(h('button', { class: 'wf qs-clip qs-clip-phone', onclick: async () => { const r = await wolf.invoke('wolf:clip:toPhone'); notify(r.message); } }, 'Send to my phone'));

    if (keep) { const el = panel.querySelector(`[data-id="${keep}"]`); if (el) screen.focus(el, { quiet: true }); }
    screen && screen.refocus();
  }

  function padRow(kind, bat, name) {
    const pct = bat ? bat.percent : null;
    return h('div', { class: 'qs-pad' },
      h('span', { class: 'qs-pad-art', html: controllerSvg(kind) }),
      h('span', { class: 'qs-pad-n' }, name || ({ dualsense: 'DualSense', dualshock4: 'DualShock 4', xbox: 'Xbox Controller', switchpro: 'Pro Controller', joycons: 'Joy-Con', wiimote: 'Wii Remote', tv: 'TV Remote', generic: 'Controller' }[kind])),
      h('span', { class: `qs-bat${pct != null && pct <= 15 ? ' low' : ''}` }, pct == null ? '' : `${pct}%${bat.charging ? ' charging' : ''}`));
  }

  function powerBtn(action, ic, label) {
    return h('button', { class: 'wf qs-pow', onclick: async () => {
      const ok = await confirmDialog({ title: `${label}?`, detail: action === 'sleep' ? 'Press the PS button or a key to wake it up.' : 'Anything open will be closed.', yes: label, no: 'Cancel', danger: action !== 'sleep' });
      if (ok) api.power ? api.power(action) : wolf.invoke('wolf:power', action);
    } }, h('span', { html: icon(ic) }), label);
  }

  // Only the clock ticks; everything else is read when it opens and after each change
  // (reading the network on Windows starts system tools: not something to do every few seconds).
  const tick = () => { clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  const timer = setInterval(tick, 10000);
  await refresh();
}

function connectedName(bt) {
  const d = (bt.devices || []).find((x) => x.connected);
  return d ? d.name : '';
}

export function applyDnd() {
  document.body.classList.toggle('wolf-dnd', localStorage.getItem('wolf.dnd') === '1');
}
export function applyWarm() {
  document.body.classList.toggle('wolf-warm', localStorage.getItem('wolf.warm') === '1');
}
export function restoreDisplay() {
  applyDnd(); applyWarm();
  const s = localStorage.getItem('wolf.soft');
  if (s && +s < 100) softDim(+s);
}
