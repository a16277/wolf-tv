// Wolf TV: Developer Mode (hidden: press the version 7 times in Quick Settings).
// Logs, FPS, CPU / RAM, camera and controllers, an input test, restarting
// services, recent errors, and "Connect AI" (the MCP server, main/wolf/mcp.js).

import { h, openScreen, icon, sfx, wolf, notify, confirmDialog } from './ui.js';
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

const LEVELS = [['read', 'Read only', 'Logs, errors, state and screenshots'], ['full', 'Full access', 'Run commands and edit Wolf TV; asks you before deleting, installing or restarting'], ['unlimited', 'Unlimited', 'Does whatever it needs without asking (Disconnect stays on screen)']];

export async function openDevMode({ tab = 'overview' } = {}) {
  const tabs = h('div', { class: 'dv-tabs' });
  const body = h('div', { class: 'dv-body' });
  const root = h('div', { class: 'wolf-layer page-layer' }, h('div', { class: 'wp-page dv-page' }, h('div', { class: 'wp-title' }, 'Developer Mode'), tabs, body));
  const scr = openScreen(root, { onClose: () => { clearInterval(timer); untap(); } });
  sfx.optionsOpen && sfx.optionsOpen();
  const TABS = [['overview', 'Overview'], ['ai', 'Connect AI'], ['logs', 'Logs'], ['input', 'Input test'], ['services', 'Services']];
  let cur = tab, timer = 0, inputLog = [];
  // Input test: our own listeners (keyboard + every controller), the launcher's input is left alone.
  const logIn = (txt) => { inputLog.unshift(`${new Date().toLocaleTimeString()}  ${txt}`); inputLog = inputLog.slice(0, 30); if (cur === 'input') render(); };
  const onKey = (e) => logIn(`key ${e.key}`);
  addEventListener('keydown', onKey, true);
  const prevBtn = new Map();
  let padRaf = 0;
  const padPoll = () => {
    for (const p of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!p) continue;
      p.buttons.forEach((b, i) => { const k = `${p.index}:${i}`; if (b.pressed && !prevBtn.get(k)) logIn(`pad ${p.index} button ${i}`); prevBtn.set(k, b.pressed); });
    }
    padRaf = requestAnimationFrame(padPoll);
  };
  padRaf = requestAnimationFrame(padPoll);
  const untap = () => { removeEventListener('keydown', onKey, true); cancelAnimationFrame(padRaf); };

  function drawTabs() {
    tabs.innerHTML = '';
    for (const [id, label] of TABS) tabs.append(h('button', { class: `wf dv-tab${id === cur ? ' on' : ''}`, onclick: () => { cur = id; drawTabs(); scr.focus(tabs.querySelector('.dv-tab.on'), { quiet: true }); render(); } }, label));
  }

  async function render() {
    const keep = scr.focused && scr.focused.dataset && scr.focused.dataset.k;
    body.innerHTML = '';
    if (cur === 'overview') {
      const st = await wolf.invoke('wolf:status').catch(() => ({}));
      const cam = cameraState();
      const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
      const gb = (b) => `${(b / 1073741824).toFixed(1)} GB`;
      body.append(h('div', { class: 'dv-cards' },
        card('Screen', `${fps} FPS`, 'Interface frames per second'),
        card('CPU', `${st.stats ? st.stats.cpu : '–'}%`, st.stats ? st.stats.cpuModel : ''),
        card('RAM', st.stats ? `${gb(st.stats.ramUsed)} / ${gb(st.stats.ramTotal)}` : '–', st.stats ? `Wolf TV: ${Math.round(st.stats.appMemory / 1048576)} MB` : ''),
        card('Network', st.network ? (st.network.online ? (st.network.ethernet ? 'Ethernet' : st.network.wifi.ssid || 'Online') : 'Offline') : '–', st.network ? st.network.ip : ''),
        card('Camera', cam.running ? `${cam.fps} FPS · ${cam.latency} ms` : 'Off', cam.running ? `${cam.players} people${cam.light ? ' · light mode' : ''}` : (cam.message || 'Not in use')),
        card('Controllers', `${pads.length}`, pads.map((p) => detectController(p.id)).join(', ') || 'None (Gamepad API)'),
        card('Batteries', (st.batteries || []).map((b) => `${b.percent}%`).join(' · ') || '–', (st.batteries || []).map((b) => b.name).join(', ')),
        card('Playing', st.playing ? st.playing.name : 'Nothing', st.presence && st.presence.configured ? (st.presence.connected ? 'Discord: showing it' : 'Discord: not open') : 'Discord status: set it up in Customize'),
        card('PS2 BIOS', st.pcsx2Bios ? 'Found' : 'Missing', st.pcsx2Bios ? '' : 'Needed for PS2 games'),
        card('Version', st.version || '–', st.platform || ''),
      ), h('button', { class: 'wf wbtn', 'data-k': 'camtest', onclick: () => openCameraTest() }, h('span', { html: icon('camera') }), 'Test camera'));
    } else if (cur === 'ai') {
      const m = await wolf.invoke('wolf:mcp:status').catch(() => ({ on: false }));
      const pill = h('div', { class: `dv-ai-state${m.on ? ' on' : ''}` }, m.on ? 'AI connection is ON' : 'AI connection is OFF');
      body.append(h('div', { class: 'dv-ai' },
        pill,
        m.on ? h('div', { class: 'dv-code' }, h('div', { class: 'dv-code-n' }, m.code.replace(/(\d{3})(\d{3})/, '$1 $2')), h('div', { class: 'dv-code-s' }, 'Pairing code')) : null,
        m.on ? h('div', { class: 'dv-howto' }, 'On the other computer (same Wi-Fi), in a terminal:', h('code', {}, `claude mcp add --transport http wolf-tv ${m.url}`), 'Claude Desktop: Settings › Connectors › Add custom connector, with that same address. You\'ll be asked here on the TV to allow it.') : h('div', { class: 'dv-howto' }, 'Lets Claude on another computer in your home find and fix problems in Wolf TV and the PC. Only works on your home network; every connection is confirmed here on the TV.'),
        h('div', { class: 'dv-levels' }, ...LEVELS.map(([id, name, desc]) => h('button', { class: `wf dv-level${m.level === id ? ' on' : ''}`, 'data-k': `lv-${id}`, onclick: async () => {
          if (id === 'unlimited' && !(await confirmDialog({ title: 'Unlimited access?', detail: 'The AI will run commands and change files without asking you. You can always press Disconnect AI.', yes: 'Allow', no: 'Cancel', danger: true }))) return;
          await wolf.invoke(m.on ? 'wolf:mcp:level' : 'wolf:mcp:start', id); render();
        } }, h('b', {}, name), h('span', {}, desc)))),
        m.on
          ? h('button', { class: 'wf wbtn danger big', 'data-k': 'stop', onclick: async () => { await wolf.invoke('wolf:mcp:stop'); notify('AI disconnected', 'Everything it was doing was stopped.'); render(); } }, 'Disconnect AI')
          : h('button', { class: 'wf wbtn primary big', 'data-k': 'start', onclick: async () => { await wolf.invoke('wolf:mcp:start', 'read'); render(); } }, 'Connect AI'),
        m.clients && m.clients.length ? h('div', { class: 'dv-sub' }, `Connected: ${m.clients.map((c) => `${c.client} (${c.ip})`).join(', ')}`) : null,
        h('div', { class: 'dv-sub' }, 'History'),
        h('div', { class: 'dv-history' }, ...(m.history && m.history.length ? m.history.slice().reverse().map((x) => h('div', { class: `dv-h${x.ok ? '' : ' err'}` },
          h('span', { class: 'dv-h-t' }, new Date(x.t).toLocaleTimeString()), h('span', { class: 'dv-h-n' }, x.tool), h('span', { class: 'dv-h-s' }, x.summary || JSON.stringify(x.args)),
          x.undo ? h('button', { class: 'wf wbtn small', 'data-k': `undo-${x.id}`, onclick: async () => { await wolf.invoke('wolf:mcp:undo', x.id); notify('Undone'); render(); } }, 'Undo') : null)) : [h('div', { class: 'dv-empty' }, 'Nothing yet')]))));
    } else if (cur === 'logs') {
      const { logs = [], errors = [] } = await wolf.invoke('wolf:logs', 200).catch(() => ({}));
      body.append(h('div', { class: 'dv-sub' }, `Recent errors (${errors.length})`), logBox(errors.slice(-20).reverse(), 'err'), h('div', { class: 'dv-sub' }, 'Log'), logBox(logs.slice(-120).reverse()));
    } else if (cur === 'input') {
      const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
      body.append(h('div', { class: 'dv-sub' }, 'Press anything on a controller, the keyboard or the phone:'),
        h('div', { class: 'dv-pads' }, ...pads.map((p) => h('div', { class: 'dv-pad' }, h('b', {}, p.id.slice(0, 60)), h('div', { class: 'dv-btns' }, ...p.buttons.map((b, i) => h('i', { class: b.pressed ? 'on' : '' }, String(i)))), h('div', { class: 'dv-axes' }, p.axes.map((a) => a.toFixed(2)).join('  '))))),
        h('pre', { class: 'dv-log' }, inputLog.join('\n') || '…'));
    } else if (cur === 'services') {
      const row = (k, name, desc) => h('button', { class: 'wf dv-svc', 'data-k': k, onclick: async () => {
        if (!(await confirmDialog({ title: `Restart ${name}?`, yes: 'Restart', no: 'Cancel' }))) return;
        await wolf.invoke('wolf:restart', k); notify(`${name} restarted`);
      } }, h('span', { html: icon('restart') }), h('b', {}, name), h('span', {}, desc));
      body.append(h('div', { class: 'dv-svcs' },
        row('helper', 'System helper', 'Volume, Bluetooth, controllers\' PS button'),
        ...(wolf.platform === 'linux' ? [row('sound', 'Sound', 'PipeWire, if there\'s no sound')] : []),
        row('presence', 'Discord status', 'Reconnect to Discord'),
        row('launcher', 'Wolf TV', 'Close and open Wolf TV again')),
        h('button', { class: 'wf wbtn', 'data-k': 'demo', onclick: async () => { const { openWrapped } = await import('./playtime.js'); openWrapped({ demo: true }); } }, 'Preview Year in Review (test data)'),
        ...(wolf.platform === 'win32' ? [h('button', { class: 'wf wbtn', 'data-k': 'desk', onclick: async () => {
          if (!(await confirmDialog({ title: 'Go to the Windows desktop?', detail: 'Wolf TV signs out and Windows opens its normal desktop. To come back, open "Back to Wolf TV" on the desktop.', yes: 'Go to desktop', no: 'Cancel' }))) return;
          wolf.invoke('wolf:desktopMode');
        } }, 'Windows desktop (for maintenance)')] : []),
        h('button', { class: 'wf wbtn', 'data-k': 'off', onclick: () => { localStorage.removeItem('wolf.dev'); notify('Developer Mode is off'); scr.close(); } }, 'Turn off Developer Mode'));
    }
    if (keep) { const el = body.querySelector(`[data-k="${keep}"]`); if (el) scr.focus(el, { quiet: true }); }
    if (!scr.focused || !scr.focused.isConnected) scr.focus(tabs.querySelector('.dv-tab.on'), { quiet: true });
    scr.refocus();
  }
  function card(t, v, s) { return h('div', { class: 'dv-card' }, h('div', { class: 'dv-card-t' }, t), h('div', { class: 'dv-card-v' }, v), h('div', { class: 'dv-card-s' }, s || '')); }
  function logBox(list, cls = '') { return h('pre', { class: `dv-log ${cls}` }, list.map((l) => `${new Date(l.t).toLocaleTimeString()} ${l.level.toUpperCase().padEnd(5)} [${l.source}] ${l.text}`).join('\n') || 'Nothing'); }

  drawTabs();
  await render();
  timer = setInterval(() => { if (cur === 'overview' || cur === 'input' || cur === 'ai') render(); }, 2000);
}

/** The "AI connected" pill, always on screen while the AI connection is on (with Disconnect). */
export function initAiPill() {
  const pill = h('div', { id: 'wolf-ai-pill' }, h('span', { class: 'dot' }), h('span', { class: 'txt' }, 'AI connected'), h('button', { onclick: async () => { await wolf.invoke('wolf:mcp:stop'); notify('AI disconnected'); } }, 'Disconnect'));
  document.body.append(pill);
  const apply = (m) => {
    pill.classList.toggle('on', !!(m && m.on));
    pill.querySelector('.txt').textContent = m && m.on ? (m.clients && m.clients.length ? `AI connected · ${m.level === 'unlimited' ? 'Unlimited' : m.level === 'full' ? 'Full access' : 'Read only'}` : `AI waiting · code ${m.code}`) : '';
  };
  wolf.on((ev) => { if (ev.type === 'mcp') apply(ev); });
  wolf.invoke('wolf:mcp:status').then(apply).catch(() => {});
}
