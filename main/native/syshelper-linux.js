#!/usr/bin/env node
// Linux (Bazzite) version of native/syshelper.exe.
//
// Same protocol as the Windows helper: one JSON request per line on stdin
// ({ id, cmd, ...args }), one JSON answer per line on stdout
// ({ id, ok, data } / { id, ok: false, error }), plus unsolicited events
// ({ event: 'guide' }, { event: 'pad', action }, ...). main/system.js starts this
// file instead of syshelper.exe when it runs on Linux; nothing else in the
// launcher changes.
//
// It only uses tools that Bazzite ships: wpctl / pactl (PipeWire), ddcutil,
// bluetoothctl, playerctl, kwriteconfig6 / qdbus6 (KDE), and reads controllers
// straight from /dev/input (no native modules). Anything missing answers with
// an empty or "not available" result instead of failing.

'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { execFile, spawn } = require('child_process');

/* ------------------------------------------------------------------ io */

function emit(obj) {
  try { process.stdout.write(JSON.stringify(obj) + '\n'); } catch {}
}

function run(cmd, args, timeout = 6000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' } }, (err, stdout, stderr) => {
      resolve({ ok: !err, out: String(stdout || ''), err: String(stderr || (err && err.message) || '') });
    });
  });
}
const has = (() => {
  const cache = new Map();
  return async (bin) => {
    if (!cache.has(bin)) cache.set(bin, (await run('sh', ['-c', `command -v ${bin}`])).ok);
    return cache.get(bin);
  };
})();

/* --------------------------------------------------------------- sound */

const SINK = '@DEFAULT_AUDIO_SINK@';
async function volume() {
  const r = await run('wpctl', ['get-volume', SINK]);
  const m = /Volume:\s*([\d.]+)/.exec(r.out);
  return { volume: m ? Math.round(parseFloat(m[1]) * 100) : 0, muted: /MUTED/.test(r.out) };
}
async function setVolume(v) {
  v = Math.max(0, Math.min(100, Number(v) || 0));
  await run('wpctl', ['set-volume', SINK, (v / 100).toFixed(2)]);
  return true;
}
async function setMute(m) { await run('wpctl', ['set-mute', SINK, m ? '1' : '0']); return true; }

async function pactlJson(args) {
  const r = await run('pactl', ['-f', 'json', ...args]);
  try { return JSON.parse(r.out); } catch { return []; }
}
async function devices(flow) {   // flow 0: outputs (sinks), 1: inputs (sources)
  const kind = flow ? 'sources' : 'sinks';
  const list = await pactlJson(['list', kind]);
  const def = (await run('pactl', [flow ? 'get-default-source' : 'get-default-sink'])).out.trim();
  return list
    .filter((d) => !(flow && /\.monitor$/.test(d.name)))
    .map((d) => ({
      id: d.name,
      name: d.description || d.name,
      desc: (d.properties && (d.properties['device.product.name'] || d.properties['device.description'])) || '',
      adapter: (d.properties && d.properties['alsa.card_name']) || '',
      default: d.name === def,
    }));
}
async function setDefault(flow, id) {
  await run('pactl', [flow ? 'set-default-source' : 'set-default-sink', String(id)]);
  return true;
}

// Per-app volume ("only Discord quieter"): match a playing stream by app name or binary.
async function appStreams(app) {
  const want = String(app || '').toLowerCase().replace(/\.exe$/, '');
  const list = await pactlJson(['list', 'sink-inputs']);
  return list.filter((s) => {
    const p = s.properties || {};
    const names = [p['application.name'], p['application.process.binary'], p['application.id'], p['node.name']]
      .filter(Boolean).map((x) => String(x).toLowerCase());
    return want && names.some((n) => n.includes(want) || want.includes(n));
  });
}
async function appVolume(app) {
  const s = (await appStreams(app))[0];
  if (!s) return null;
  const ch = Object.values(s.volume || {})[0];
  const pct = ch && ch.value_percent ? parseInt(ch.value_percent, 10) : 100;
  return { volume: pct, muted: !!s.mute };
}
async function setAppVolume(app, v) {
  for (const s of await appStreams(app)) await run('pactl', ['set-sink-input-volume', String(s.index), `${Math.round(v)}%`]);
  return true;
}
async function setAppMute(app, m) {
  for (const s of await appStreams(app)) await run('pactl', ['set-sink-input-mute', String(s.index), m ? '1' : '0']);
  return true;
}

/* ---------------------------------------------- brightness (ddcutil / software) */

let ddcDisplays = null;   // [{ bus, name }]
async function ddcDetect() {
  if (ddcDisplays) return ddcDisplays;
  ddcDisplays = [];
  if (!(await has('ddcutil'))) return ddcDisplays;
  const r = await run('ddcutil', ['detect', '--brief'], 20000);
  let cur = null;
  for (const line of r.out.split('\n')) {
    if (/^Display \d+/.test(line)) { cur = { bus: null, name: '' }; ddcDisplays.push(cur); }
    const bus = /I2C bus:\s*\/dev\/i2c-(\d+)/.exec(line);
    if (bus && cur) cur.bus = bus[1];
    const mon = /Monitor:\s*(.*)/.exec(line);
    if (mon && cur) cur.name = mon[1].split(':').filter(Boolean).slice(1, 2).join('') || mon[1];
  }
  ddcDisplays = ddcDisplays.filter((d) => d.bus);
  return ddcDisplays;
}
async function brightness() {
  const out = [];
  for (const d of await ddcDetect()) {
    const r = await run('ddcutil', ['--bus', d.bus, 'getvcp', '10', '--brief'], 15000);
    const m = /VCP 10 C (\d+) (\d+)/.exec(r.out);
    if (m && +m[2] > 0) out.push({ name: d.name || 'TV', percent: Math.round((+m[1] * 100) / +m[2]), method: 'ddc' });
  }
  return out;   // empty: the TV doesn't take DDC/CI (the launcher then dims in software)
}
async function setBrightness(v, index) {
  const list = await ddcDetect();
  const targets = index >= 0 ? [list[index]].filter(Boolean) : list;
  for (const d of targets) await run('ddcutil', ['--bus', d.bus, 'setvcp', '10', String(Math.round(v))], 15000);
  return true;
}

/* ------------------------------------------------ night light (KDE Plasma) */

async function nightLight() {
  if (!(await has('kreadconfig6'))) return { available: false, on: false };
  const r = await run('kreadconfig6', ['--file', 'kwinrc', '--group', 'NightColor', '--key', 'Active']);
  return { available: true, on: r.out.trim() === 'true' };
}
async function setNightLight(on) {
  await run('kwriteconfig6', ['--file', 'kwinrc', '--group', 'NightColor', '--key', 'Active', on ? 'true' : 'false']);
  await run('kwriteconfig6', ['--file', 'kwinrc', '--group', 'NightColor', '--key', 'Mode', 'Constant']);
  for (const q of ['qdbus6', 'qdbus']) if (await has(q)) { await run(q, ['org.kde.KWin', '/KWin', 'reconfigure']); break; }
  return true;
}

/* -------------------------------------------------------------- bluetooth */

function btKind(name, icon) {
  const n = String(name || '').toLowerCase(), i = String(icon || '');
  if (/controller|dualsense|dualshock|xbox|gamepad|joy-con|pro controller|wireless controller/.test(n) || i === 'input-gaming') return 'gamepad';
  if (/headphone|headset|speaker|buds|airpods|jbl|soundbar/.test(n) || /^audio/.test(i)) return 'audio';
  if (n.includes('keyboard') || i === 'input-keyboard') return 'keyboard';
  if (n.includes('mouse') || i === 'input-mouse') return 'mouse';
  if (n.includes('phone') || i === 'phone') return 'phone';
  if (i === 'computer') return 'computer';
  return 'other';
}
async function btInfo(addr) {
  const r = await run('bluetoothctl', ['info', addr]);
  const f = (k) => { const m = new RegExp(`^\\s*${k}:\\s*(.*)$`, 'm').exec(r.out); return m ? m[1].trim() : ''; };
  return { name: f('Name') || f('Alias'), icon: f('Icon'), connected: f('Connected') === 'yes', paired: f('Paired') === 'yes' };
}
async function btList(filter) {
  const r = await run('bluetoothctl', ['devices', ...(filter ? [filter] : [])]);
  return [...r.out.matchAll(/^Device ([0-9A-F:]{17}) (.*)$/gm)].map((m) => ({ address: m[1], name: m[2] }));
}
async function bt() {
  if (!(await has('bluetoothctl'))) return { available: false, on: false, radio: 'None', devices: [] };
  const show = await run('bluetoothctl', ['show']);
  const available = /Controller [0-9A-F:]{17}/.test(show.out);
  const on = /Powered:\s*yes/.test(show.out);
  const list = [];
  if (available) {
    for (const d of await btList('Paired')) {
      const info = await btInfo(d.address);
      const kind = btKind(info.name || d.name, info.icon);
      list.push({ id: d.address, name: info.name || d.name, address: d.address, connected: info.connected, le: false, kind, audio: kind === 'audio' });
    }
  }
  return { available, on, radio: available ? (on ? 'On' : 'Off') : 'None', devices: list };
}
async function btRadio(on) { await run('bluetoothctl', ['power', on ? 'on' : 'off']); return true; }
async function btConnection(addr, on) {
  const r = await run('bluetoothctl', [on ? 'connect' : 'disconnect', addr], 15000);
  if (on && !/successful/i.test(r.out)) throw new Error('Could not connect');
  return true;
}
async function btPair(addr) {
  // Controllers pair, trust (so they reconnect on their own) and connect.
  const p = await run('bluetoothctl', ['--timeout', '30', 'pair', addr], 60000);
  if (!/successful|AlreadyExists/i.test(p.out + p.err)) throw new Error('Pairing failed');
  await run('bluetoothctl', ['trust', addr]);
  await run('bluetoothctl', ['connect', addr], 15000);
  return true;
}
async function btUnpair(addr) { await run('bluetoothctl', ['remove', addr], 15000); return true; }
let scanProc = null;
function btScanStart() {
  if (!scanProc) {
    scanProc = spawn('bluetoothctl', ['--timeout', '120', 'scan', 'on'], { stdio: 'ignore' });
    scanProc.on('exit', () => { scanProc = null; });
  }
  return true;
}
async function btScan() {
  const paired = new Set((await btList('Paired')).map((d) => d.address));
  const devices = [];
  for (const d of await btList()) {
    if (paired.has(d.address) || /^([0-9A-F]{2}[-:]){5}[0-9A-F]{2}$/i.test(d.name.replace(/-/g, ':'))) continue;   // (unnamed)
    devices.push({ id: d.address, name: d.name, address: d.address, kind: btKind(d.name), connected: false, le: false });
  }
  devices.sort((a, b) => a.name.localeCompare(b.name));
  return { scanning: !!scanProc, devices };
}
function btScanStop() { if (scanProc) { try { scanProc.kill(); } catch {} } run('bluetoothctl', ['scan', 'off']); return true; }

/* ------------------------------------------------------- media (MPRIS) */

async function players() {
  if (!(await has('playerctl'))) return [];
  const r = await run('playerctl', ['-l']);
  return r.out.split('\n').map((s) => s.trim()).filter(Boolean);
}
async function mediaState(app, withArt) {
  const list = [];
  for (const p of await players()) {
    const st = (await run('playerctl', ['-p', p, 'status'])).out.trim();
    if (st) list.push({ app: p, status: st });
  }
  const pick = list.find((s) => app && s.app === app) || list.find((s) => s.status === 'Playing') || list[0];
  if (!pick) return { active: false, sessions: list };
  const fmt = '{{title}}\t{{artist}}\t{{album}}\t{{position}}\t{{mpris:length}}\t{{mpris:artUrl}}';
  const meta = (await run('playerctl', ['-p', pick.app, 'metadata', '--format', fmt])).out.replace(/\n$/, '').split('\t');
  const [title, artist, album, pos, len, artUrl] = meta;
  const d = {
    active: true, sessions: list, app: pick.app, title: title || '', artist: artist || '', album: album || '', status: pick.status,
    canPrev: true, canNext: true, canToggle: true, canSeek: true, canShuffle: false, canRepeat: false,
    position: (+pos || 0) / 1e6, duration: (+len || 0) / 1e6, updated: Date.now(), key: `${title}|${artist}|${album}`,
  };
  try { const av = await appVolume(pick.app.split('.')[0]); if (av) d.appVolume = av; } catch {}
  if (withArt && artUrl) {
    try {
      if (artUrl.startsWith('file://')) {
        const f = decodeURIComponent(artUrl.slice(7));
        const type = /\.png$/i.test(f) ? 'image/png' : 'image/jpeg';
        d.art = `data:${type};base64,${fs.readFileSync(f).toString('base64')}`;
      } else if (/^https?:/.test(artUrl)) {
        const res = await fetch(artUrl);
        d.art = `data:${res.headers.get('content-type') || 'image/jpeg'};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
      }
    } catch {}
  }
  return d;
}
async function mediaPlaying() {
  for (const p of await players()) if ((await run('playerctl', ['-p', p, 'status'])).out.trim() === 'Playing') return true;
  return false;
}
async function mediaCmd(app, action, value) {
  const p = app ? ['-p', app] : [];
  const map = { toggle: ['play-pause'], play: ['play'], pause: ['pause'], next: ['next'], prev: ['previous'], seek: ['position', String(value)],
    shuffle: ['shuffle', value ? 'On' : 'Off'], repeat: ['loop', value === 2 ? 'Playlist' : value === 1 ? 'Track' : 'None'] };
  if (!map[action]) return false;
  return (await run('playerctl', [...p, ...map[action]])).ok;
}

/* ---------------------------------------------------- processes and games */

function procs() {
  const out = [];
  for (const pid of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(pid)) continue;
    try { out.push({ pid: +pid, name: fs.readFileSync(`/proc/${pid}/comm`, 'utf8').trim() }); } catch {}
  }
  return out;
}
function procPath(pid) { try { return fs.readlinkSync(`/proc/${pid}/exe`); } catch { return ''; } }
function signal(pid, sig) { try { process.kill(pid, sig); return true; } catch { return false; } }
function launch(file, args, cwd) {
  // Windows: ShellExecute. Here: URLs and .desktop/flatpak ids open with xdg-open / gtk-launch, files run directly.
  let cmd = file, argv = splitArgs(args || '');
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(file)) { cmd = 'xdg-open'; argv = [file]; }
  else if (/\.desktop$/.test(file)) { cmd = 'gtk-launch'; argv = [path.basename(file, '.desktop')]; }
  const p = spawn(cmd, argv, { cwd: cwd || (fs.existsSync(file) ? path.dirname(file) : process.env.HOME), detached: true, stdio: 'ignore' });
  p.on('error', () => {});
  p.unref();
  return p.pid || 0;
}
function splitArgs(s) {
  const out = []; let cur = '', q = null;
  for (const c of s) {
    if (q) { if (c === q) q = null; else cur += c; }
    else if (c === '"' || c === "'") q = c;
    else if (/\s/.test(c)) { if (cur) { out.push(cur); cur = ''; } }
    else cur += c;
  }
  if (cur) out.push(cur);
  return out;
}
async function drives() {
  const r = await run('df', ['-B1', '--output=target,size,avail', '-x', 'tmpfs', '-x', 'devtmpfs', '-x', 'overlay', '-x', 'squashfs']);
  return r.out.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((c) => c.length === 3 && /^\//.test(c[0]) && !/^\/(boot|sysroot|usr|etc)/.test(c[0]))
    .map(([mount, size, free]) => ({ name: mount === '/' ? 'System' : path.basename(mount), root: mount, size: +size, free: +free }));
}

/* --------------------------------------------- controllers from /dev/input */
// Guide (PS / Xbox button) always reaches the launcher, even over a game, so
// the quick menu opens like on the console. Other buttons only while the
// launcher asked for them (padForward), exactly like syshelper.exe.

const EV_KEY = 1, EV_ABS = 3;
const BTN = { 0x130: 'confirm', 0x131: 'back', 0x133: 'y', 0x134: 'x', 0x136: 'l1', 0x137: 'r1', 0x138: 'l2', 0x139: 'r2',
  0x13a: 'select', 0x13b: 'options', 0x13c: 'guide', 0x13d: 'l3', 0x13e: 'r3',
  0x220: 'up', 0x221: 'down', 0x222: 'left', 0x223: 'right' };
let padForward = false, lastKind = 'xbox';
const pads = new Map();   // event path -> { stream, name, sony }
let flircSeen = false, scannedOnce = false;

function padEvent(action, kind) {
  if (action === 'guide') { emit({ event: 'guide', kind, hd: false }); return; }
  if (action === 'select' && kind === 'ps') emit({ event: 'share', kind, hd: false });
  if (padForward) emit({ event: 'pad', action, repeat: false, kind, hd: false });
}
function openPad(dev) {
  if (pads.has(dev)) return;
  let sony = false, name = '';
  try {
    const sys = `/sys/class/input/${path.basename(dev)}/device`;
    name = fs.readFileSync(`${sys}/name`, 'utf8').trim();
    sony = fs.readFileSync(`${sys}/id/vendor`, 'utf8').trim() === '054c';
  } catch {}
  if (/motion sensors|touchpad/i.test(name)) return;   // (a DualSense's extra devices)
  const kind = sony ? 'ps' : 'xbox';
  const st = fs.createReadStream(dev, { highWaterMark: 24 * 64 });
  const hat = { x: 0, y: 0 };
  let buf = Buffer.alloc(0);
  st.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 24) {
      const type = buf.readUInt16LE(16), code = buf.readUInt16LE(18), value = buf.readInt32LE(20);
      buf = buf.subarray(24);
      if (type === EV_KEY && value === 1 && BTN[code]) { lastKind = kind; padEvent(BTN[code], kind); }
      else if (type === EV_ABS && (code === 0x10 || code === 0x11)) {   // d-pad as a hat
        const axis = code === 0x10 ? 'x' : 'y';
        if (value !== 0 && hat[axis] !== value) padEvent(axis === 'x' ? (value < 0 ? 'left' : 'right') : (value < 0 ? 'up' : 'down'), kind);
        hat[axis] = value;
      }
    }
  });
  const drop = () => { pads.delete(dev); try { st.destroy(); } catch {} };
  st.on('error', drop); st.on('close', drop);
  pads.set(dev, { stream: st, name, sony });
}
function scanPads() {
  const dir = process.env.WOLF_INPUT_DIR || '/dev/input/by-id';   // (the override is only for tests)
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => /-event-joystick$/.test(n)); } catch {}
  for (const n of names) {
    try { openPad(fs.realpathSync(path.join(dir, n))); } catch {}
  }
  // A Flirc (the TV remote's USB receiver) is a keyboard: say when one is plugged in.
  let flirc = false;
  try { flirc = fs.readdirSync(dir).some((n) => /flirc/i.test(n)); } catch {}
  if (flirc && !flircSeen && scannedOnce) emit({ event: 'tvremote' });
  flircSeen = flirc;
  scannedOnce = true;
}
function gamepads() {
  return [...pads.values()].map((p, i) => ({ index: i, name: p.name, kind: p.sony ? 'ps' : 'xbox' }));
}

/* -------------------------------------------------------------- dispatch */

async function handle(req) {
  const s = (k) => String(req[k] == null ? '' : req[k]);
  const n = (k, d) => (req[k] == null ? d : Number(req[k]));
  const b = (k) => !!req[k];
  switch (req.cmd) {
    case 'ping': return 'pong';
    case 'volume': return volume();
    case 'setVolume': return setVolume(n('value', 50));
    case 'setMute': return setMute(b('value'));
    case 'appVolume': return appVolume(s('app'));
    case 'setAppVolume': return setAppVolume(s('app'), n('value', 50));
    case 'setAppMute': return setAppMute(s('app'), b('value'));
    case 'audioOutputs': return devices(0);
    case 'setAudioOutput': return setDefault(0, s('device'));
    case 'audioInputs': return devices(1);
    case 'setAudioInput': return setDefault(1, s('device'));
    case 'brightness': return brightness();
    case 'setBrightness': return setBrightness(n('value', 50), n('index', -1));
    case 'nightLight': return nightLight();
    case 'setNightLight': return setNightLight(b('value'));
    case 'hdr': return [];
    case 'setHdr': return false;
    case 'bt': return bt();
    case 'btRadio': return btRadio(b('value'));
    case 'btConnect': return btConnection(s('address'), true);
    case 'btDisconnect': return btConnection(s('address'), false);
    case 'btPair': return btPair(s('device'));
    case 'btUnpair': return btUnpair(s('device'));
    case 'btScanStart': return btScanStart();
    case 'btScan': return btScan();
    case 'btScanStop': return btScanStop();
    case 'media': return mediaState(s('app'), b('art'));
    case 'mediaPlaying': return mediaPlaying();
    case 'mediaCmd': return mediaCmd(s('app'), s('action'), n('value', 0));
    case 'procs': return procs();
    case 'procPath': return procPath(n('pid', 0));
    case 'closeWindows': return signal(n('pid', 0), 'SIGTERM');
    case 'suspend': return signal(n('pid', 0), 'SIGSTOP');
    case 'resume': return signal(n('pid', 0), 'SIGCONT');
    case 'resumeAll': return true;
    case 'launch': return launch(s('file'), s('args'), s('cwd'));
    case 'drives': return drives();
    case 'padForward': padForward = b('value'); return true;
    case 'gamepads': return gamepads();
    case 'dualsenseInfo': return [];
    case 'captureButton': return true;
    // Window focus and the rest of the Windows-only tools: Wayland doesn't let one
    // app move another's windows, so these answer "nothing" and the launcher carries on.
    case 'fgGet': return null;
    case 'fgSet': case 'focusProc': return false;
    case 'windowTitles': case 'appWindows': case 'dirWindows': case 'netConns': return [];
    default: return null;
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  let req;
  try { req = JSON.parse(line); } catch { return; }
  if (req.id == null) return;
  try { emit({ id: req.id, ok: true, data: await handle(req) }); }
  catch (e) { emit({ id: req.id, ok: false, error: (e && e.message) || String(e) }); }
});
rl.on('close', () => {
  // Like syshelper.exe: the launcher closed our stdin, so leave.
  process.exit(0);
});

scanPads();
setInterval(scanPads, 3000).unref();
