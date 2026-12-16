// Wolf TV on Windows 11: the system bits that main/wolf/*.js does with Linux tools
// (nmcli, flatpak, /proc…) done with what every Windows 11 has: netsh, tasklist,
// taskkill, PowerShell, the Start menu's shortcuts and Microsoft Edge.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');

const IS_WIN = process.platform === 'win32';

function run(cmd, args, timeout = 8000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 20e6 }, (err, stdout, stderr) =>
      resolve({ ok: !err, code: err && err.code, out: String(stdout || ''), err: String(stderr || (err && err.message) || '') }));
  });
}

/** PowerShell, without a window and without the profile. */
function ps(script, timeout = 15000) {
  // (-EncodedCommand: no quoting problems with quotes or new lines on the command line)
  const enc = Buffer.from(`$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; ${script}`, 'utf16le').toString('base64');
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], timeout);
}
async function psJson(script, timeout) {
  const r = await ps(`${script} | ConvertTo-Json -Compress -Depth 4`, timeout);
  try { const v = JSON.parse(r.out.trim() || 'null'); return v == null ? [] : Array.isArray(v) ? v : [v]; } catch { return []; }
}

/* ------------------------------------------------------------- network */
// Reading it starts PowerShell (a second of CPU on this PC): the last answer is given straight
// away and read again behind when it's older than 15 s; a switch flipped reads it fresh.
let netCache = { at: 0, data: null, busy: null };
function network({ fresh = false } = {}) {
  const read = () => (netCache.busy = netCache.busy || readNetwork().then((d) => { netCache = { at: Date.now(), data: d, busy: null }; return d; }, () => { netCache.busy = null; return netCache.data; }));
  if (fresh || !netCache.data) return read();
  if (Date.now() - netCache.at > 15000) read();
  return Promise.resolve(netCache.data);
}
let radioCache = { at: 0, list: [] };
async function cachedRadios() {
  if (Date.now() - radioCache.at > 60000) radioCache = { at: Date.now(), list: await radios() };
  return radioCache.list;
}
async function readNetwork() {
  const out = { wifi: { available: false, on: false, ssid: '', signal: 0 }, ethernet: false, online: false, ip: '', airplane: false, hostname: os.hostname() };
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !out.ip) out.ip = a.address;
  }
  // Get-NetAdapter is the same in every Windows language (netsh's labels are translated).
  // (Every adapter, not only "physical" ones: some USB sticks' drivers don't say they are.)
  const ads = await psJson("Get-NetAdapter | Select-Object Name, InterfaceDescription, Status, MediaType, NdisPhysicalMedium", 10000);
  const isWifi = (a) => a.NdisPhysicalMedium === 9 || /802\.11|wireless|wi-?fi|wlan/i.test(`${a.MediaType} ${a.Name} ${a.InterfaceDescription}`);
  const wifi = ads.filter((a) => isWifi(a) && !/virtual|direct|bluetooth/i.test(`${a.InterfaceDescription} ${a.Name}`));
  const wired = ads.filter((a) => !isWifi(a) && !/virtual|bluetooth|loopback/i.test(`${a.InterfaceDescription} ${a.Name}`));
  out.adapters = ads.map((a) => `${a.InterfaceDescription || a.Name} (${a.Status})`);
  out.ethernet = wired.some((a) => String(a.Status) === 'Up' || a.Status === 2);
  const radio0 = await cachedRadios();
  if (wifi.length || radio0.some((r) => r.Kind === 'WiFi')) {
    out.wifi.available = true;
    out.wifi.on = true;
    if (wifi.length === 0 || wifi.some((a) => String(a.Status) === 'Up' || a.Status === 2)) {
      const w = await run('netsh', ['wlan', 'show', 'interfaces']);
      const ssid = /^\s*SSID\s*:\s*(.+)$/m.exec(w.out);
      const sig = /:\s*(\d{1,3})\s*%/.exec(w.out);
      out.wifi.ssid = ssid ? ssid[1].trim() : '';
      out.wifi.signal = sig ? +sig[1] : 0;
      out.online = true;
    }
    const radio = await cachedRadios();
    const wifiRadio = radio.find((r) => r.Kind === 'WiFi');
    if (wifiRadio) out.wifi.on = wifiRadio.State === 'On';
    out.airplane = radio.length > 0 && radio.every((r) => r.State !== 'On');
  }
  if (out.ethernet) out.online = true;
  if (!out.online) out.online = !!out.ip;
  return out;
}

// Windows.Devices.Radios (the same switches as the Action Center): no admin needed.
const RADIO_PS = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($op, $t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }
[Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
$list = Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
`;
async function radios() {
  return psJson(`${RADIO_PS}; $list | % { [pscustomobject]@{ Kind = [string]$_.Kind; State = [string]$_.State; Name = $_.Name } }`, 15000);
}
async function setRadio(kinds, on) {
  const filter = kinds.map((k) => `[string]$_.Kind -eq '${k}'`).join(' -or ');
  await ps(`${RADIO_PS}; $list | ? { ${filter} } | % { Await ($_.SetStateAsync('${on ? 'On' : 'Off'}')) ([Windows.Devices.Radios.RadioAccessStatus]) | Out-Null }`, 15000);
  return true;
}
const afterSwitch = async (p) => { await p; radioCache.at = 0; await network({ fresh: true }); return true; };
const setWifi = (on) => afterSwitch(setRadio(['WiFi'], on));
const setAirplane = (on) => afterSwitch(setRadio(['WiFi', 'Bluetooth', 'MobileBroadband'], !on));


/* ------------------------------------------------------- Wi-Fi networks */
// List, connect (with a password), forget. netsh's labels are translated, so the scan is read
// by its layout: "SSID n : name", then network type, authentication, encryption, then the BSSIDs.
const xmlEsc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

async function knownProfiles() {
  const r = await run('netsh', ['wlan', 'show', 'profiles']);
  const names = [];
  for (const line of r.out.split(/\r?\n/)) { const m = /^\s+[^:]+:\s*(.+?)\s*$/.exec(line); if (m) names.push(m[1]); }
  return names;
}
async function currentSsid() {
  const w = await run('netsh', ['wlan', 'show', 'interfaces']);
  const m = /^\s*SSID\s*:\s*(.+?)\s*$/m.exec(w.out);
  return m ? m[1] : '';
}
// Windows only looks for networks now and then: this asks every Wi-Fi adapter to look right away
// (WlanScan). Gives how many adapters Windows' WLAN service knows (0 = no usable adapter / driver).
const SCAN_CS = [
  'using System; using System.Runtime.InteropServices;',
  'public class WolfWlan {',
  '  [DllImport("wlanapi.dll")] static extern int WlanOpenHandle(uint v, IntPtr r, out uint neg, out IntPtr h);',
  '  [DllImport("wlanapi.dll")] static extern int WlanEnumInterfaces(IntPtr h, IntPtr r, out IntPtr list);',
  '  [DllImport("wlanapi.dll")] static extern int WlanScan(IntPtr h, ref Guid g, IntPtr a, IntPtr b, IntPtr c);',
  '  [DllImport("wlanapi.dll")] static extern int WlanCloseHandle(IntPtr h, IntPtr r);',
  '  [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr p);',
  '  public static int Scan() {',
  '    IntPtr h; uint neg; if (WlanOpenHandle(2, IntPtr.Zero, out neg, out h) != 0) return -1;',
  '    IntPtr l; int found = 0;',
  '    if (WlanEnumInterfaces(h, IntPtr.Zero, out l) == 0) {',
  '      int c = Marshal.ReadInt32(l);',
  '      for (int i = 0; i < c; i++) {',
  '        byte[] gb = new byte[16]; Marshal.Copy(IntPtr.Add(l, 8 + i * 532), gb, 0, 16); Guid g = new Guid(gb);',
  '        WlanScan(h, ref g, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero); found++;',
  '      }',
  '      WlanFreeMemory(l);',
  '    }',
  '    WlanCloseHandle(h, IntPtr.Zero); return found;',
  '  }',
  '}',
].join('\n');
async function wlanAdapters() {
  const r = await ps(`$src = @'\n${SCAN_CS}\n'@\nAdd-Type -TypeDefinition $src -ErrorAction Stop\n[WolfWlan]::Scan()`, 25000);
  const n = parseInt(r.out.trim().split(/\s+/).pop(), 10);
  return Number.isFinite(n) ? n : -1;
}
async function wifiScan() {
  const adapters = await wlanAdapters();
  if (adapters === 0) return { available: false, networks: [], error: 'Windows has no Wi-Fi adapter ready (the driver of the USB stick is probably missing)' };
  if (adapters > 0) await new Promise((r) => setTimeout(r, 3500));
  const [r, known, cur] = await Promise.all([run('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], 15000), knownProfiles(), currentSsid()]);
  if (!r.ok && !r.out.trim()) return { available: false, networks: [], error: 'Windows could not search for networks (is the WLAN AutoConfig service running?)' };
  const networks = [];
  const seen = new Map();
  for (const block of r.out.split(/^SSID \d+\s*:/m).slice(1)) {
    const lines = block.split(/\r?\n/);
    const ssid = (lines[0] || '').trim();
    if (!ssid) continue; // hidden networks
    const labelled = lines.slice(1).map((l) => /^\s{2,}([^:]+?)\s*:\s*(.*)$/.exec(l)).filter(Boolean).filter((m) => !/^BSSID/i.test(m[1].trim()) && !/%/.test(m[2]));
    const auth = (labelled[1] && labelled[1][2]) || '';
    const signal = Math.max(0, ...[...block.matchAll(/(\d{1,3})\s*%/g)].map((m) => +m[1]));
    const secure = !/^(open|abert|ouvert|offen|abiert)/i.test(auth.trim());
    const n = { ssid, signal, secure, auth, enterprise: /enterprise|802\.1x/i.test(auth), known: known.includes(ssid), connected: ssid === cur };
    if (seen.has(ssid)) { const o = seen.get(ssid); o.signal = Math.max(o.signal, signal); continue; }
    seen.set(ssid, n); networks.push(n);
  }
  // A saved or connected network the scan didn't list still shows.
  for (const name of known) if (!seen.has(name)) networks.push({ ssid: name, signal: 0, secure: true, auth: '', enterprise: false, known: true, connected: name === cur, out: true });
  if (cur && !seen.has(cur) && !known.includes(cur)) networks.push({ ssid: cur, signal: 0, secure: true, auth: '', enterprise: false, known: false, connected: true });
  networks.sort((a, b) => (b.connected - a.connected) || (!!a.out - !!b.out) || (b.signal - a.signal) || a.ssid.localeCompare(b.ssid));
  return { available: true, networks };
}
function profileXml(ssid, password, auth) {
  const open = !password;
  const wpa3 = /wpa3/i.test(auth) && !/wpa2/i.test(auth);
  const type = open ? 'open' : wpa3 ? 'WPA3SAE' : /wpa2|wpa3/i.test(auth) || !/wpa/i.test(auth) ? 'WPA2PSK' : 'WPAPSK';
  const enc = open ? 'none' : /tkip/i.test(auth) ? 'TKIP' : 'AES';
  return `<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1"><name>${xmlEsc(ssid)}</name><SSIDConfig><SSID><name>${xmlEsc(ssid)}</name></SSID></SSIDConfig><connectionType>ESS</connectionType><connectionMode>auto</connectionMode><MSM><security><authEncryption><authentication>${type}</authentication><encryption>${enc}</encryption><useOneX>false</useOneX></authEncryption>${open ? '' : `<sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>${xmlEsc(password)}</keyMaterial></sharedKey>`}</security></MSM></WLANProfile>`;
}
async function wifiConnect(ssid, password = '', auth = '') {
  ssid = String(ssid || '');
  if (!ssid) return { ok: false, error: 'No network chosen' };
  const had = (await knownProfiles()).includes(ssid);
  let added = false;
  if (password || !had) {
    // The password is in this file only while netsh reads it.
    const file = path.join(os.tmpdir(), `wolftv-wifi-${process.pid}-${Date.now()}.xml`);
    try {
      fs.writeFileSync(file, profileXml(ssid, password, auth), { mode: 0o600 });
      const a = await run('netsh', ['wlan', 'add', 'profile', `filename=${file}`, 'user=current']);
      if (!a.ok) return { ok: false, error: 'Windows would not save this network' };
      added = !had;
    } finally { try { fs.unlinkSync(file); } catch {} }
  }
  await run('netsh', ['wlan', 'connect', `name=${ssid}`, `ssid=${ssid}`], 15000);
  for (let i = 0; i < 14; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if ((await currentSsid()) === ssid) { netCache.at = 0; network({ fresh: true }).catch(() => {}); return { ok: true }; }
  }
  if (added) await run('netsh', ['wlan', 'delete', 'profile', `name=${ssid}`]);
  return { ok: false, error: password ? 'Could not connect. Check the password.' : 'Could not connect to this network' };
}
async function wifiForget(ssid) {
  if ((await currentSsid()) === ssid) await run('netsh', ['wlan', 'disconnect']);
  const r = await run('netsh', ['wlan', 'delete', 'profile', `name=${ssid}`]);
  netCache.at = 0;
  return { ok: r.ok };
}
async function wifiDisconnect() { await run('netsh', ['wlan', 'disconnect']); netCache.at = 0; return { ok: true }; }

/* --------------------------------------------------------------- power */
function power(action) {
  if (action === 'shutdown') execFile('shutdown.exe', ['/s', '/t', '0'], () => {});
  else if (action === 'restart') execFile('shutdown.exe', ['/r', '/t', '0'], () => {});
  // (Hibernation is turned off by install/windows/setup.ps1, so this is sleep.)
  else if (action === 'sleep') execFile('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0'], () => {});
  else return false;
  return true;
}

/* ------------------------------------------------------------ processes */
/** Image names of every process that's running (lower case). */
async function processNames() {
  const r = await run('tasklist.exe', ['/fo', 'csv', '/nh']);
  const out = new Set();
  for (const line of r.out.split('\n')) { const m = /^"([^"]+)"/.exec(line); if (m) out.add(m[1].toLowerCase()); }
  return out;
}
function killImage(exe) { execFile('taskkill.exe', ['/IM', exe, '/T', '/F'], { windowsHide: true }, () => {}); }
function killPid(pid) { execFile('taskkill.exe', ['/PID', String(pid | 0), '/T', '/F'], { windowsHide: true }, () => {}); }

// Windows' own helpers and our own window: never shown as open apps.
const NOT_APPS = /^(explorer|applicationframehost|textinputhost|shellexperiencehost|searchhost|startmenuexperiencehost|systemsettings|lockapp|widgets|gamebar|gamebarftserver|nvcontainer|ps5 game launcher|wolf tv|electron|syshelper|steamwebhelper|epicwebhelper|crashpad_handler)$/i;

/** Apps with a window on the screen now: [{ pid, name, title, path }]. */
async function windows() {
  const list = await psJson("Get-Process | ? { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle } | Select-Object Id, ProcessName, MainWindowTitle, Path, @{n='Desc';e={$_.MainModule.FileVersionInfo.FileDescription}}", 15000);
  return list.filter((p) => p && !NOT_APPS.test(p.ProcessName || '') && p.Id !== process.pid)
    .map((p) => ({ pid: p.Id, exe: `${p.ProcessName}.exe`, name: (p.Desc || p.ProcessName || '').trim(), title: p.MainWindowTitle || '', path: p.Path || '' }));
}

/** Bring a program's window to the front (no administrator needed). */
function focusPid(pid) {
  return ps(`$w = New-Object -ComObject WScript.Shell; [void]$w.AppActivate(${pid | 0})`, 8000);
}

/** Bring the window whose title starts with this to the front. */
function focusTitle(title) {
  return ps(`$w = New-Object -ComObject WScript.Shell; [void]$w.AppActivate('${String(title).replace(/'/g, "''")}')`, 8000);
}

/**
 * Is it open already? Then bring it to the front instead of opening another (true).
 * exe: its program (Discord.exe), name: words in its window's title (Netflix).
 */
async function focusIfOpen({ exe = null, name = null } = {}) {
  const list = await windows().catch(() => []);
  const hit = list.find((w) => (exe && w.exe.toLowerCase() === exe.toLowerCase())
    || (name && w.title.toLowerCase().includes(String(name).toLowerCase())));
  if (!hit) return false;
  if (exe && hit.exe.toLowerCase() === exe.toLowerCase()) await focusPid(hit.pid); else await focusTitle(hit.title);
  return true;
}

/* ------------------------------------------------------ Start menu apps */
const START_DIRS = [
  path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
  path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
];
const SKIP_LNK = /uninstall|remove|readme|help|manual|website|documentation|license|release notes|safe mode|debug|config|settings tool|administrative|accessibility|accessories|system tools|windows (powershell|tools)|command prompt|wolf tv|ps5 game launcher|steam support|crash/i;

/** Every app shortcut in the Start menu: [{ name, lnk }], one per name. */
let menuCache = { at: 0, list: [] };
function forgetStartMenu() { menuCache.at = 0; }
function startMenuApps() {
  if (Date.now() - menuCache.at < 30000) return menuCache.list;
  const out = new Map();
  const walk = (dir, depth) => {
    let list = [];
    try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < 2 && !SKIP_LNK.test(e.name)) walk(full, depth + 1); continue; }
      if (!/\.(lnk|url)$/i.test(e.name)) continue;
      const name = e.name.replace(/\.(lnk|url)$/i, '');
      if (SKIP_LNK.test(name) || out.has(name.toLowerCase())) continue;
      out.set(name.toLowerCase(), { name, lnk: full });
    }
  };
  for (const d of START_DIRS) walk(d, 0);
  menuCache = { at: Date.now(), list: [...out.values()].sort((a, b) => a.name.localeCompare(b.name)) };
  return menuCache.list;
}
/** The Start menu shortcut whose name matches. */
function findShortcut(re) {
  return startMenuApps().find((a) => re.test(a.name)) || null;
}

/* ---------------------------------------------------------------- Edge */
function edgePath() {
  const cands = [
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ];
  return cands.find((p) => fs.existsSync(p)) || null;
}

/** Open a site as a full-screen app window (Netflix, YouTube TV, Xbox Cloud…). */
function openWebApp(url, { tvAgent = null } = {}) {
  const edge = edgePath();
  if (!edge) { require('electron').shell.openExternal(url); return true; }
  const args = [`--app=${url}`, '--start-fullscreen', '--no-first-run', '--disable-features=msEdgeSidebarV2'];
  if (tvAgent) args.push(`--user-agent=${tvAgent}`);
  spawn(edge, args, { detached: true, stdio: 'ignore', windowsHide: false }).on('error', () => {}).unref();
  return true;
}

/** Open anything (a .lnk, a URL like roblox:// or a file) the way Explorer would. */
function openPath(target) {
  const { shell } = require('electron');
  if (/^[a-z][\w+.-]*:\/\//i.test(target) && !/^[a-z]:\\/i.test(target)) return shell.openExternal(target).then(() => true, () => false);
  return shell.openPath(target).then((err) => !err);
}

module.exports = { IS_WIN, run, ps, psJson, network, setWifi, setAirplane, wifiScan, wifiConnect, wifiForget, wifiDisconnect, power, processNames, killImage, killPid, windows, focusPid, focusTitle, focusIfOpen, startMenuApps, forgetStartMenu, findShortcut, edgePath, openWebApp, openPath };
