// Wolf TV: Developer Mode, a category of the launcher's own Settings (renderer/js/views/settings.js
// and settingsSchema.js), so it looks and moves exactly like the PS5's Settings: tabs on the left,
// rows with their values on the right. Overview (FPS, CPU, RAM, network…), Connect AI (the MCP
// server, main/wolf/mcp.js), Logs, Input Test and Services.
// The rows are drawn from what was read last; what changes is read behind and only the rows whose
// values changed are redrawn (the Settings page patches them in place).

import { wolf, notify, confirmDialog, h } from './ui.js';
import { escapeHtml } from '../js/util.js';
import { cameraState } from './camera.js';
import { openCameraTest } from './camtest.js';
import { detectController } from './controllers.js';

let fps = 0;
(function measure() {
  let n = 0, t = performance.now();
  const f = (now) => { n++; if (now - t >= 1000) { fps = Math.round((n * 1000) / (now - t)); n = 0; t = now; } requestAnimationFrame(f); };
  requestAnimationFrame(f);
})();
export function currentFps() { return fps; }

const LEVELS = [['read', 'Read Only', 'Logs, errors, state and screenshots.'], ['full', 'Full Access', 'Runs commands and edits Wolf TV; asks you before deleting, installing or restarting.'], ['unlimited', 'Unlimited', 'Does whatever it needs without asking. Disconnect stays on the screen.']];

let st = null;     // wolf:status
let mcp = null;    // wolf:mcp:status
let logs = { logs: [], errors: [] };
let inputLog = [];
let timer = 0;
let router = null;

const view = () => router && router.views && router.views.settings;
const here = () => { const v = view(); return !!(v && v.active && v.cat && v.cat.id === 'developer'); };
const section = () => { const v = view(); return v && v.cat && v.cat.sections[v.section] ? v.cat.sections[v.section].label : ''; };
function redraw() { const v = view(); if (here() && v.mode === 'page') v.renderList(true); }

async function load(what) {
  if (what === 'status') st = await wolf.invoke('wolf:status').catch(() => st);
  if (what === 'mcp') mcp = await wolf.invoke('wolf:mcp:status').catch(() => mcp);
  if (what === 'logs') logs = await wolf.invoke('wolf:logs', 200).catch(() => logs);
  redraw();
}

/** While Developer Mode is on the screen: its values every 2 s (only the tab shown). */
function watch() {
  clearInterval(timer);
  timer = setInterval(() => {
    if (!here()) { clearInterval(timer); timer = 0; untap(); return; }
    const s = section();
    if (s === 'Overview') load('status');
    else if (s === 'Logs') load('logs');
    else if (s === 'Input Test') redraw();
  }, 2000);
  tap();
}

// Input Test: our own listeners (keyboard + every controller); the launcher's input is left alone.
let tapped = false, padTimer = 0;
const prevBtn = new Map();
const logIn = (txt) => { inputLog.unshift(`${new Date().toLocaleTimeString()}  ${txt}`); inputLog = inputLog.slice(0, 24); };
const onKey = (e) => logIn(`key ${e.key}`);
function tap() {
  if (tapped) return;
  tapped = true;
  addEventListener('keydown', onKey, true);
  padTimer = setInterval(() => {
    for (const p of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!p) continue;
      p.buttons.forEach((b, i) => { const k = `${p.index}:${i}`; if (b.pressed && !prevBtn.get(k)) logIn(`controller ${p.index} button ${i}`); prevBtn.set(k, b.pressed); });
    }
  }, 50);
}
function untap() { if (!tapped) return; tapped = false; removeEventListener('keydown', onKey, true); clearInterval(padTimer); }

const gb = (b) => `${(b / 1073741824).toFixed(1)} GB`;
const pre = (text, cls = '') => ({ type: 'block', cls: 'wd-block', html: () => `<pre class="wd-pre ${cls}">${escapeHtml(text || 'Nothing')}</pre>` });
const fmt = (l) => `${new Date(l.t).toLocaleTimeString()} ${l.level.toUpperCase().padEnd(5)} [${l.source}] ${l.text}`;

function overviewItems() {
  if (!st) { load('status'); return [{ type: 'info', label: 'Reading the system', value: '…' }]; }
  const cam = cameraState();
  const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
  const n = st.network;
  return [
    { type: 'header', label: 'Performance' },
    { type: 'info', label: 'Screen', value: `${fps} FPS` },
    { type: 'info', label: 'Processor', value: st.stats ? `${st.stats.cpu}%` : '–', desc: st.stats ? st.stats.cpuModel : '' },
    { type: 'info', label: 'Memory', value: st.stats ? `${gb(st.stats.ramUsed)} of ${gb(st.stats.ramTotal)}` : '–', desc: st.stats ? `Wolf TV uses ${Math.round(st.stats.appMemory / 1048576)} MB` : '' },
    { type: 'header', label: 'Connections' },
    { type: 'info', label: 'Network', value: n ? (n.online ? (n.ethernet ? 'Wired (LAN)' : n.wifi.ssid || 'Connected') : 'Not connected') : '–', desc: n && n.ip ? `IP address ${n.ip}` : '' },
    { type: 'info', label: 'Controllers', value: pads.length ? pads.map((p) => detectController(p.id)).join(', ') : 'None' },
    { type: 'info', label: 'Controller Batteries', value: (st.batteries || []).map((b) => `${b.name} ${b.percent}%`).join(' · ') || '–' },
    { type: 'info', label: 'Camera', value: cam.running ? `${cam.fps} FPS · ${cam.latency} ms` : 'Off', desc: cam.running ? `${cam.players} people${cam.light ? ' · light mode' : ''}` : cam.message || '' },
    { type: 'action', label: 'Test Camera', run: () => openCameraTest() },
    { type: 'header', label: 'Wolf TV' },
    { type: 'info', label: 'Playing', value: st.playing ? st.playing.name : 'Nothing' },
    { type: 'info', label: 'Discord Status', value: st.presence && st.presence.configured ? (st.presence.connected ? 'Showing what you play' : 'Discord isn’t open') : 'Not set up' },
    { type: 'info', label: 'PS2 BIOS', value: st.pcsx2Bios ? 'Found' : 'Missing' },
    { type: 'info', label: 'Version', value: st.version || '–', desc: st.platform || '' },
  ];
}

function aiItems() {
  if (!mcp) { load('mcp'); return [{ type: 'info', label: 'AI Connection', value: '…' }]; }
  const m = mcp;
  const items = [
    { type: 'toggle', label: 'AI Connection', desc: 'Lets Claude on another computer in your home find and fix problems in Wolf TV and the PC. Every connection is confirmed here on the TV.', get: () => !!(mcp && mcp.on), set: async (on) => { await wolf.invoke(on ? 'wolf:mcp:start' : 'wolf:mcp:stop', 'read'); if (!on) notify('AI disconnected', 'Everything it was doing was stopped.'); await load('mcp'); } },
  ];
  if (m.on) {
    items.push(
      { type: 'block', cls: 'wd-block', html: () => `<div class="wd-code"><b>${escapeHtml(String(m.code || '').replace(/(\d{3})(\d{3})/, '$1 $2'))}</b><span>Pairing code</span></div>` },
      { type: 'note', label: 'On the other computer, in a terminal:' },
      { type: 'block', cls: 'wd-block', html: () => `<code class="wd-cmd">claude mcp add --transport http wolf-tv ${escapeHtml(m.url || '')}</code>` },
      { type: 'info', label: 'Connected', value: m.clients && m.clients.length ? m.clients.map((c) => c.client).join(', ') : 'Nobody yet' },
    );
  }
  items.push({ type: 'header', label: 'Access Level' });
  for (const [id, name, desc] of LEVELS) {
    items.push({ type: 'radio', label: name, desc, get: () => !!(mcp && mcp.level === id), set: async () => {
      if (id === 'unlimited' && !(await confirmDialog({ title: 'Unlimited access?', detail: 'The AI will run commands and change files without asking you. You can always press Disconnect.', yes: 'Allow', no: 'Cancel', danger: true }))) return;
      await wolf.invoke(mcp && mcp.on ? 'wolf:mcp:level' : 'wolf:mcp:start', id);
      await load('mcp');
    } });
  }
  const hist = (m.history || []).slice(-12).reverse();
  items.push({ type: 'header', label: 'What the AI Did' });
  if (!hist.length) items.push({ type: 'note', label: 'Nothing yet.' });
  for (const x of hist) {
    if (x.undo) items.push({ type: 'action', label: `Undo: ${x.summary || x.tool}`.slice(0, 80), value: new Date(x.t).toLocaleTimeString(), run: async () => { await wolf.invoke('wolf:mcp:undo', x.id); notify('Undone'); load('mcp'); } });
    else items.push({ type: 'info', label: `${x.ok ? '' : 'Failed: '}${x.tool}`, value: new Date(x.t).toLocaleTimeString(), desc: (x.summary || '').slice(0, 160) });
  }
  return items;
}

function servicesItems() {
  const restart = (k, name, desc) => ({ type: 'action', label: `Restart ${name}`, desc, run: async () => {
    if (!(await confirmDialog({ title: `Restart ${name}?`, yes: 'Restart', no: 'Cancel' }))) return;
    await wolf.invoke('wolf:restart', k); notify(`${name} restarted`);
  } });
  return [
    restart('helper', 'System Helper', 'Volume, Bluetooth and the controllers’ PS button.'),
    ...(wolf.platform === 'linux' ? [restart('sound', 'Sound', 'PipeWire, if there’s no sound.')] : []),
    restart('presence', 'Discord Status', 'Reconnects to Discord.'),
    restart('launcher', 'Wolf TV', 'Closes Wolf TV and opens it again.'),
    { type: 'header', label: 'Other' },
    { type: 'action', label: 'Preview Year in Review', desc: 'With test data.', run: async () => (await import('./playtime.js')).openWrapped({ demo: true }) },
    ...(wolf.platform === 'win32' ? [{ type: 'action', label: 'Windows Desktop', desc: 'For maintenance. Wolf TV signs out and Windows opens its normal desktop; "Back to Wolf TV" on the desktop comes back.', run: async () => {
      if (!(await confirmDialog({ title: 'Go to the Windows desktop?', detail: 'Wolf TV signs out and Windows opens its normal desktop. To come back, open "Back to Wolf TV" on the desktop.', yes: 'Go to Desktop', no: 'Cancel' }))) return;
      wolf.invoke('wolf:desktopMode');
    } }] : []),
    { type: 'action', label: 'Turn Off Developer Mode', run: () => { localStorage.removeItem('wolf.dev'); notify('Developer Mode is off'); const v = view(); if (v) router.back ? router.back() : v.hide && v.hide(); } },
  ];
}

/** Developer Mode's tabs for Settings (settingsSchema.js asks for them on Wolf TV). Made once. */
let sections = null;
export function devSections(r) {
  router = r || router;
  if (!sections) sections = [
    { label: 'Overview', items: () => (watch(), overviewItems()), onEnter: () => load('status') },
    { label: 'Connect AI', items: () => (watch(), aiItems()), onEnter: () => load('mcp') },
    { label: 'Logs', items: () => { watch(); return [{ type: 'header', label: `Recent Errors (${logs.errors.length})` }, pre(logs.errors.slice(-20).reverse().map(fmt).join('\n'), 'err'), { type: 'header', label: 'Log' }, pre(logs.logs.slice(-80).reverse().map(fmt).join('\n'))]; }, onEnter: () => load('logs') },
    { label: 'Input Test', items: () => { watch(); return [{ type: 'note', label: 'Press anything on a controller, the keyboard or the phone.' }, pre(inputLog.join('\n') || '…')]; } },
    { label: 'Services', items: () => (watch(), servicesItems()) },
  ];
  return sections;
}

wolf.on && wolf.on((ev) => { if (ev.type === 'mcp') { mcp = ev; if (here() && section() === 'Connect AI') redraw(); } });

/** Open Developer Mode (Settings › Developer Mode). */
export function openDevMode({ tab = 'Overview' } = {}) {
  if (!router) return;
  const names = { overview: 'Overview', ai: 'Connect AI', logs: 'Logs', input: 'Input Test', services: 'Services' };
  router.open('settings', { category: 'developer', section: names[tab] || tab });
}

/** The "AI connected" box, on screen while the AI connection is on (with Disconnect). */
export function initAiPill() {
  const pill = h('div', { id: 'wolf-ai-pill' }, h('span', { class: 'dot' }), h('span', { class: 'txt' }, 'AI connected'), h('button', { onclick: async () => { await wolf.invoke('wolf:mcp:stop'); notify('AI disconnected'); } }, 'Disconnect'));
  document.body.append(pill);
  const apply = (m) => {
    pill.classList.toggle('on', !!(m && m.on));
    pill.querySelector('.txt').textContent = m && m.on ? (m.clients && m.clients.length ? `AI connected · ${m.level === 'unlimited' ? 'Unlimited' : m.level === 'full' ? 'Full Access' : 'Read Only'}` : `AI waiting · code ${m.code}`) : '';
  };
  wolf.on((ev) => { if (ev.type === 'mcp') apply(ev); });
  wolf.invoke('wolf:mcp:status').then(apply).catch(() => {});
}
