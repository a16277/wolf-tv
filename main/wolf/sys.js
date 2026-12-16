// Wolf TV: system state for Quick Settings and Developer Mode (Linux).
// Wi-Fi / airplane mode (NetworkManager, rfkill), power (systemd), controller
// batteries (/sys/class/power_supply), CPU / RAM, and a log ring buffer.
// Every call answers something sensible when a tool is missing.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

function run(cmd, args, timeout = 6000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, env: { ...process.env, LC_ALL: 'C' } }, (err, stdout, stderr) =>
      resolve({ ok: !err, out: String(stdout || ''), err: String(stderr || (err && err.message) || '') }));
  });
}

/* ---------------------------------------------------------------- logs */
const LOG_MAX = 600;
const logs = [];
const errors = [];
function log(level, source, text) {
  const item = { t: Date.now(), level, source, text: String(text).slice(0, 2000) };
  logs.push(item);
  if (logs.length > LOG_MAX) logs.shift();
  if (level === 'error') {
    errors.push(item);
    if (errors.length > 100) errors.shift();
  }
}
// Everything the main process prints goes to the ring buffer too.
for (const level of ['log', 'warn', 'error']) {
  const orig = console[level].bind(console);
  console[level] = (...args) => {
    try { log(level === 'log' ? 'info' : level, 'main', args.map((a) => (a instanceof Error ? a.stack : typeof a === 'string' ? a : JSON.stringify(a))).join(' ')); } catch {}
    orig(...args);
  };
}
process.on('uncaughtException', (e) => log('error', 'main', e && e.stack));

/* ------------------------------------------------------------- network */
const win = process.platform === 'win32' ? require('./win') : null;
async function network() {
  if (win) return win.network();
  const out = { wifi: { available: false, on: false, ssid: '', signal: 0 }, ethernet: false, online: false, ip: '', airplane: false, hostname: os.hostname() };
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !out.ip) out.ip = a.address;
  }
  const g = await run('nmcli', ['-t', '-f', 'WIFI,STATE', 'g']);
  if (g.ok) {
    const [wifi, st] = g.out.trim().split(':');
    out.wifi.available = true;
    out.wifi.on = wifi === 'enabled';
    out.online = /connected/.test(st || '') && !/disconnected/.test(st || '');
    const w = await run('nmcli', ['-t', '-f', 'ACTIVE,SSID,SIGNAL', 'dev', 'wifi']);
    const act = w.out.split('\n').find((l) => l.startsWith('yes:'));
    if (act) { const p = act.split(':'); out.wifi.ssid = p[1] || ''; out.wifi.signal = +p[2] || 0; }
    const d = await run('nmcli', ['-t', '-f', 'TYPE,STATE', 'dev']);
    out.ethernet = /ethernet:connected/.test(d.out);
  } else out.online = !!out.ip;
  const rf = await run('rfkill', ['-J']);
  try {
    const devs = JSON.parse(rf.out)[''] || [];
    out.airplane = devs.length > 0 && devs.every((x) => x.soft === 'blocked');
  } catch {}
  return out;
}
const networkFresh = () => (win ? win.network({ fresh: true }) : network());
async function setWifi(on) {
  if (win) return win.setWifi(on);
  await run('nmcli', ['radio', 'wifi', on ? 'on' : 'off']); return true; }
async function setAirplane(on) {
  if (win) return win.setAirplane(on);
  await run('nmcli', ['radio', 'all', on ? 'off' : 'on']);
  await run('rfkill', [on ? 'block' : 'unblock', 'bluetooth']);
  return true;
}


/* ------------------------------------------------------- Wi-Fi networks */
async function wifiScan() {
  if (win) return win.wifiScan();
  const r = await run('nmcli', ['-t', '-f', 'IN-USE,SSID,SIGNAL,SECURITY', 'dev', 'wifi', 'list', '--rescan', 'auto']);
  if (!r.ok) return { available: false, networks: [] };
  const known = (await run('nmcli', ['-t', '-f', 'NAME,TYPE', 'connection', 'show'])).out.split('\n').filter((l) => /:(802-11-wireless|wifi)$/.test(l)).map((l) => l.replace(/:[^:]*$/, '').replace(/\\:/g, ':'));
  const seen = new Map();
  for (const line of r.out.split('\n')) {
    const p = line.match(/(?:\\.|[^:])+/g) || [];
    const [use, ssidRaw, sig, sec] = [p[0], p[1], p[2], p[3]];
    const ssid = (ssidRaw || '').replace(/\\:/g, ':');
    if (!ssid) continue;
    const n = { ssid, signal: +sig || 0, secure: !!(sec && sec !== '--'), auth: sec || '', enterprise: /802\.1X/.test(sec || ''), known: known.includes(ssid), connected: use === '*' };
    const o = seen.get(ssid);
    if (o) { o.signal = Math.max(o.signal, n.signal); o.connected = o.connected || n.connected; } else seen.set(ssid, n);
  }
  const networks = [...seen.values()].sort((a, b) => (b.connected - a.connected) || (b.signal - a.signal));
  return { available: true, networks };
}
async function wifiConnect(ssid, password = '', auth = '') {
  if (win) return win.wifiConnect(ssid, password, auth);
  const args = ['dev', 'wifi', 'connect', ssid];
  if (password) args.push('password', password);
  const r = await run('nmcli', args, 30000);
  return r.ok ? { ok: true } : { ok: false, error: password ? 'Could not connect. Check the password.' : 'Could not connect to this network' };
}
async function wifiForget(ssid) {
  if (win) return win.wifiForget(ssid);
  return { ok: (await run('nmcli', ['connection', 'delete', 'id', ssid])).ok };
}
async function wifiDisconnect() {
  if (win) return win.wifiDisconnect();
  const d = (await run('nmcli', ['-t', '-f', 'DEVICE,TYPE', 'dev'])).out.split('\n').find((l) => /:wifi$/.test(l));
  if (d) await run('nmcli', ['dev', 'disconnect', d.split(':')[0]]);
  return { ok: true };
}

/* -------------------------------------------------------- batteries */
// Controllers report their battery through the kernel on Linux:
// ps-controller-battery-* (DualSense / DualShock 4), nintendo_switch_controller_battery_*,
// xpadneo / hid-*-battery (Xbox over Bluetooth), wiimote_battery_*.
function batteries() {
  if (win) return [];   // (on Windows the launcher shows the DualSense's battery itself)
  const dir = '/sys/class/power_supply';
  const out = [];
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return out; }
  for (const n of names) {
    const p = path.join(dir, n);
    const read = (f) => { try { return fs.readFileSync(path.join(p, f), 'utf8').trim(); } catch { return ''; } };
    if (read('scope') !== 'Device' && !/controller|nintendo|wiimote|xpadneo|hid-/.test(n)) continue;
    let pct = parseInt(read('capacity'), 10);
    if (Number.isNaN(pct)) pct = { Full: 100, High: 80, Normal: 50, Low: 15, Critical: 5 }[read('capacity_level')] ?? -1;
    if (pct < 0) continue;
    const kind = /ps-controller/.test(n) ? 'ps' : /nintendo|wiimote/.test(n) ? 'nintendo' : 'xbox';
    const model = read('model_name') || { ps: 'DualSense', nintendo: /wiimote/.test(n) ? 'Wii Remote' : 'Nintendo controller', xbox: 'Xbox controller' }[kind];
    out.push({ id: n, name: model, kind, percent: pct, charging: /Charging|Full/.test(read('status')) });
  }
  return out;
}

/* ------------------------------------------------------------- stats */
let lastCpu = os.cpus();
function stats() {
  const now = os.cpus();
  let idle = 0, total = 0;
  now.forEach((c, i) => {
    const a = c.times, b = (lastCpu[i] || c).times;
    const t = (a.user - b.user) + (a.nice - b.nice) + (a.sys - b.sys) + (a.irq - b.irq) + (a.idle - b.idle);
    total += t; idle += a.idle - b.idle;
  });
  lastCpu = now;
  return {
    cpu: total > 0 ? Math.round(100 * (1 - idle / total)) : 0,
    ramUsed: os.totalmem() - os.freemem(),
    ramTotal: os.totalmem(),
    uptime: os.uptime(),
    appMemory: process.memoryUsage().rss,
    load: os.loadavg()[0],
    cpuModel: (now[0] && now[0].model) || '',
  };
}

/* ------------------------------------------------------------- power */
function power(action) {
  if (win) return win.power(action);
  const map = { sleep: ['suspend'], restart: ['reboot'], shutdown: ['poweroff'] };
  if (!map[action]) return false;
  execFile('systemctl', map[action], () => {});
  return true;
}

/** Is someone in a call or watching something? (Then standby waits.) */
async function busyAudio() {
  if (win) {
    // Windows notes which apps are using the microphone now (LastUsedTimeStop = 0): a call.
    const r = await win.ps("Get-ChildItem 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone' -Recurse -ErrorAction SilentlyContinue | ? { $_.GetValue('LastUsedTimeStop') -eq 0 -and $_.GetValue('LastUsedTimeStart') -gt 0 -and $_.PSChildName -notmatch 'wolf|launcher' } | Measure-Object | % Count");
    return (parseInt(r.out, 10) || 0) > 0;
  }
  const r = await run('pactl', ['-f', 'json', 'list', 'source-outputs']);
  try {
    const list = JSON.parse(r.out);
    return list.some((s) => !s.corked && !/pavucontrol|wolf/i.test((s.properties && s.properties['application.name']) || ''));
  } catch { return false; }
}

module.exports = { run, log, logs, errors, network, networkFresh, setWifi, setAirplane, wifiScan, wifiConnect, wifiForget, wifiDisconnect, batteries, stats, power, busyAudio };
