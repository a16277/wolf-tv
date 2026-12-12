// Wolf Store on Windows 11: the same shelves as on Linux, installed with winget (the
// package manager that comes with Windows). The store keeps the Flathub ids as its own
// ids (the pictures and texts still come from Flathub and the App Store); this table
// says what each one is on Windows. Apps that have no Windows version aren't shown.
// Sites (Netflix, YouTube TV, Xbox Cloud…) open full screen in Microsoft Edge.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const win = require('./win');

//   winget   the winget package id
//   lnk      its Start menu shortcut (to open it)
//   exe      its process (open apps / play time)
//   web      on Windows it's a site instead
const WIN = {
  'org.vinegarhq.Sober': { winget: 'Roblox.Roblox', lnk: /^Roblox Player$/i, exe: 'RobloxPlayerBeta.exe' },
  'com.mojang.Minecraft': { winget: 'Mojang.MinecraftLauncher', lnk: /^Minecraft( Launcher)?$/i, exe: 'MinecraftLauncher.exe' },
  'web:fortnite': { fortnite: true, winget: 'EpicGames.EpicGamesLauncher' },
  'web:xcloud': {},
  'sh.ppy.osu': { winget: 'ppy.osu', lnk: /^osu!?(lazer)?$/i, exe: 'osu!.exe' },
  'net.supertuxkart.SuperTuxKart': { winget: 'SuperTuxKart.SuperTuxKart', lnk: /supertuxkart/i, exe: 'supertuxkart.exe' },
  'org.luanti.luanti': { winget: 'LuantiTeam.Luanti', lnk: /^(luanti|minetest)$/i, exe: 'luanti.exe' },
  'org.xonotic.Xonotic': { winget: 'Xonotic.Xonotic', lnk: /^xonotic$/i, exe: 'xonotic.exe' },
  'com.play0ad.zeroad': { winget: 'WildfireGames.0AD', lnk: /^0 ?a\.?d\.?$/i, exe: 'pyrogenesis.exe' },
  'org.openttd.OpenTTD': { winget: 'OpenTTD.OpenTTD', lnk: /^openttd$/i, exe: 'openttd.exe' },
  'org.hedgewars.Hedgewars': { winget: 'Hedgewars.Hedgewars', lnk: /^hedgewars$/i, exe: 'hedgewars.exe' },
  'org.supertuxproject.SuperTux': { winget: 'SuperTux.SuperTux', lnk: /^supertux( 2)?$/i, exe: 'supertux2.exe' },
  'net.veloren.airshipper': { winget: 'Veloren.Airshipper', lnk: /airshipper|veloren/i, exe: 'airshipper.exe' },
  'com.heroicgameslauncher.hgl': { winget: 'HeroicGamesLauncher.HeroicGamesLauncher', lnk: /^heroic/i, exe: 'Heroic.exe' },
  'com.spotify.Client': { winget: 'Spotify.Spotify', lnk: /^spotify$/i, exe: 'Spotify.exe' },
  'com.discordapp.Discord': { winget: 'Discord.Discord', lnk: /^discord$/i, exe: 'Discord.exe' },
  'com.rtosta.zapzap': { web: 'https://web.whatsapp.com' },
  'org.telegram.desktop': { winget: 'Telegram.TelegramDesktop', lnk: /^telegram/i, exe: 'Telegram.exe' },
  'org.signal.Signal': { winget: 'OpenWhisperSystems.Signal', lnk: /^signal$/i, exe: 'Signal.exe' },
  'com.valvesoftware.Steam': { winget: 'Valve.Steam', lnk: /^steam$/i, exe: 'steam.exe' },
  // Game stores and launchers (no Flathub version: their pictures come from the store's own list)
  'win:ea': { winget: 'ElectronicArts.EADesktop', lnk: /^EA( app)?$/i, exe: 'EADesktop.exe' },
  'win:ubisoft': { winget: 'Ubisoft.Connect', lnk: /^Ubisoft Connect$/i, exe: 'upc.exe' },
  'win:battlenet': { winget: 'Blizzard.BattleNet', lnk: /^Battle\.net$/i, exe: 'Battle.net.exe' },
  'win:gog': { winget: 'GOG.Galaxy', lnk: /^GOG GALAXY$/i, exe: 'GalaxyClient.exe' },
  'win:valorant': { winget: 'RiotGames.Valorant.EU', lnk: /^VALORANT$/i, exe: 'VALORANT.exe' },
  'win:lol': { winget: 'RiotGames.LeagueOfLegends.EUW', lnk: /^League of Legends$/i, exe: 'LeagueClient.exe' },
  // Apps (their Flathub ids, so the pictures and texts come from Flathub)
  'org.videolan.VLC': { winget: 'VideoLAN.VLC', lnk: /^VLC media player$/i, exe: 'vlc.exe' },
  'tv.kodi.Kodi': { winget: 'XBMCFoundation.Kodi', lnk: /^Kodi$/i, exe: 'kodi.exe' },
  'tv.plex.PlexHTPC': { winget: 'Plex.PlexHTPC', lnk: /^Plex HTPC$/i, exe: 'Plex HTPC.exe' },
  'com.stremio.Stremio': { winget: 'Stremio.Stremio', lnk: /^Stremio/i, exe: 'stremio.exe' },
  'com.parsecgaming.parsec': { winget: 'Parsec.Parsec', lnk: /^Parsec$/i, exe: 'parsecd.exe' },
  'com.moonlight_stream.Moonlight': { winget: 'MoonlightGameStreamingProject.Moonlight', lnk: /^Moonlight/i, exe: 'Moonlight.exe' },
  'com.obsproject.Studio': { winget: 'OBSProject.OBSStudio', lnk: /^OBS Studio/i, exe: 'obs64.exe' },
  'com.google.Chrome': { winget: 'Google.Chrome', lnk: /^Google Chrome$/i, exe: 'chrome.exe' },
  'org.mozilla.firefox': { winget: 'Mozilla.Firefox', lnk: /^Firefox$/i, exe: 'firefox.exe' },
  'us.zoom.Zoom': { winget: 'Zoom.Zoom', lnk: /^Zoom( Workplace)?$/i, exe: 'Zoom.exe' },
  'org.libretro.RetroArch': { winget: 'Libretro.RetroArch', lnk: /^RetroArch/i, exe: 'retroarch.exe' },
  'org.ppsspp.PPSSPP': { winget: 'PPSSPPTeam.PPSSPP', lnk: /^PPSSPP/i, exe: 'PPSSPPWindows64.exe' },
  'net.pcsx2.PCSX2': { winget: 'PCSX2Team.PCSX2', lnk: /^PCSX2/i, exe: 'pcsx2-qt.exe' },
  // Every other "web:" entry is a site and works as it is; "steam:<appid>" is a Steam game (see below).
};
const supported = (id) => !!WIN[id] || /^(web|steam|epic):/.test(String(id));
const FORTNITE = 'fn%3A4fe75bbc5a674f4f9b356b5c90567da5%3AFortnite';
const TV_AGENT = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.5 TV Safari/537.36';

/* ------------------------------------------------------- our own records */
// What was installed from the store (name, tab, icon), so it shows on Home and in the library.
const DIR = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'WolfTV');
const FILE = path.join(DIR, 'store-apps.json');
const ICONS = path.join(DIR, 'icons');
function readApps() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } }
function writeApps(a) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(a, null, 2)); }
async function remember(id, entry) {
  const apps = readApps();
  const name = String((entry && entry.name) || id);
  let icon = (apps[id] && apps[id].icon) || '';
  if (entry && /^https:\/\//.test(entry.icon || '')) {
    try {
      const r = await fetch(entry.icon);
      if (r.ok) {
        fs.mkdirSync(ICONS, { recursive: true });
        icon = path.join(ICONS, `${String(id).replace(/[^\w.-]/g, '_')}.${/png/.test(r.headers.get('content-type') || '') ? 'png' : 'jpg'}`);
        fs.writeFileSync(icon, Buffer.from(await r.arrayBuffer()));
      }
    } catch {}
  }
  apps[id] = { name, tab: (entry && entry.tab) || (apps[id] && apps[id].tab) || 'apps', icon, url: (entry && entry.url) || (apps[id] && apps[id].url) || null, tvAgent: !!(entry && entry.tvAgent) };
  writeApps(apps);
}
function forget(id) { const apps = readApps(); delete apps[id]; writeApps(apps); }

/* -------------------------------------------------------------- winget */
// winget is slow on this PC (10-60 s, lots of CPU): it runs one at a time, at low priority,
// and the store never waits for it: it answers from the last saved list and refreshes behind.
let chain = Promise.resolve();
function winget(args, onData, timeout = 30 * 60 * 1000, { low = false } = {}) {
  const run = () => new Promise((resolve) => {
    let p;
    try { p = spawn('winget', args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { resolve({ code: -1, out: e.message }); return; }
    if (low) try { os.setPriority(p.pid, os.constants.priority.PRIORITY_LOW); } catch {}
    let out = '';
    const t = setTimeout(() => { try { p.kill(); } catch {} }, timeout);
    const read = (b) => { const s = String(b); out += s; if (onData) onData(s); };
    p.stdout.on('data', read);
    p.stderr.on('data', read);
    p.on('error', (e) => { clearTimeout(t); resolve({ code: -1, out: e.message }); });
    p.on('close', (code) => { clearTimeout(t); resolve({ code, out }); });
  });
  const next = chain.then(run, run);
  chain = next.catch(() => {});
  return next;
}
const AGREE = ['--accept-source-agreements', '--disable-interactivity'];

// Saved between runs, so the store opens instantly even right after the PC starts.
const STATE = path.join(DIR, 'store-state.json');
let state = (() => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return { winget: [], updates: [], at: 0, updAt: 0 }; } })();
const saveState = () => { try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(state)); } catch {} };
let onChange = () => {};
const setOnChange = (fn) => { onChange = fn || (() => {}); };

// winget export lists every installed app winget knows, as JSON (its tables cut long ids short).
let exporting = null;
function refreshInstalled() {
  if (exporting) return exporting;
  exporting = (async () => {
    const file = path.join(os.tmpdir(), `wolf-winget-${process.pid}.json`);
    await winget(['export', '-o', file, ...AGREE], null, 180000, { low: true });
    const ids = [];
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
      for (const src of j.Sources || []) for (const pk of src.Packages || []) ids.push(String(pk.PackageIdentifier).toLowerCase());
    } catch {}
    try { fs.rmSync(file, { force: true }); } catch {}
    if (ids.length) {
      const changed = ids.sort().join() !== [...(state.winget || [])].sort().join();
      state.winget = ids; state.at = Date.now(); saveState();
      if (changed) onChange();
    }
    exporting = null;
  })();
  return exporting;
}

/** Games installed by the Epic Games Launcher: their names (from its manifests). */
function epicInstalledNames() {
  const dir = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  try { return fs.readdirSync(dir).filter((f) => f.endsWith('.item')).map((f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } }).filter(Boolean); } catch { return []; }
}
const EPIC = { 'epic:rocket-league': { slug: 'rocket-league', app: 'Sugar', name: /rocket league/i } };

function fortniteInstalled() {
  const dir = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.item')).some((f) => /"DisplayName"\s*:\s*"Fortnite"/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  } catch { return false; }
}

/* --------------------------------------------------------------- Steam */
// "steam:<appid>" entries are installed, opened and removed by Steam itself (it's on every Wolf TV);
// the launcher's own scan then puts the game on Home with its Steam pictures.
const STEAM_ROOT = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam');
let steamDirsCache = { at: 0, dirs: [] };
function steamLibraries() {
  if (Date.now() - steamDirsCache.at < 60000) return steamDirsCache.dirs;
  const dirs = [path.join(STEAM_ROOT, 'steamapps')];
  try {
    const vdf = fs.readFileSync(path.join(STEAM_ROOT, 'steamapps', 'libraryfolders.vdf'), 'utf8');
    for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) dirs.push(path.join(m[1].replace(/\\\\/g, '\\'), 'steamapps'));
  } catch {}
  steamDirsCache = { at: Date.now(), dirs: [...new Set(dirs)] };
  return steamDirsCache.dirs;
}
const steamId = (id) => (/^steam:(\d+)$/.exec(String(id)) || [])[1] || null;
function steamInstalled(appid) { return steamLibraries().some((d) => fs.existsSync(path.join(d, `appmanifest_${appid}.acf`))); }
const steamGames = new Set();   // the steam: ids the store asked about (to list as installed)

/** Ids (the store's) of what's installed: straight away, from the last list (refreshed behind, every 2 min at most). */
async function installed() {
  if (Date.now() - (state.at || 0) > 120000) refreshInstalled();
  const have = new Set(state.winget || []);
  const menu = win.startMenuApps();   // (cached)
  const inMenu = (re) => menu.some((a) => re.test(a.name));
  const apps = readApps();
  const out = [];
  for (const [id, w] of Object.entries(WIN)) {
    if (w.fortnite) { if (fortniteInstalled()) out.push(id); continue; }
    if (w.web) { if (apps[id]) out.push(id); continue; }
    if (w.winget && (have.has(w.winget.toLowerCase()) || (w.lnk && inMenu(w.lnk)))) out.push(id);
  }
  for (const id of Object.keys(apps)) if (id.startsWith('web:') && !WIN[id] && !out.includes(id)) out.push(id);
  if (!steamGames.size) {   // (the store's own list names its Steam games)
    try { for (const m of fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'wolf', 'catalog.js'), 'utf8').matchAll(/id:\s*'(steam:\d+)'/g)) steamGames.add(m[1]); } catch {}
  }
  for (const id of steamGames) if (steamInstalled(steamId(id))) out.push(id);
  const epicGames = epicInstalledNames();
  for (const [id, g] of Object.entries(EPIC)) if (epicGames.some((m) => g.name.test(m.DisplayName || '') || m.AppName === g.app)) out.push(id);
  if (apps['web:xcloud'] && !out.includes('web:xcloud')) out.push('web:xcloud');
  lastInstalled = out;
  return out;
}
let lastInstalled = [];
const installedSync = () => lastInstalled;

/** Ids with an update waiting: the last check (winget upgrade runs behind, every 6 hours at most). */
let checking = null;
function checkUpdates() {
  if (checking) return checking;
  checking = (async () => {
    const r = await winget(['upgrade', '--include-unknown', ...AGREE], null, 180000, { low: true });
    if (r.code === -1) { checking = null; return; }
    const lines = r.out.split(/\r?\n/).map((l) => l.toLowerCase());
    const out = [];
    for (const [id, w] of Object.entries(WIN)) {
      if (!w.winget || w.fortnite) continue;
      const key = w.winget.slice(0, 18).toLowerCase();
      if (lines.some((l) => l.includes(key))) out.push(id);
    }
    const changed = out.join() !== (state.updates || []).join();
    state.updates = out; state.updAt = Date.now(); saveState();
    if (changed) onChange();
    checking = null;
  })();
  return checking;
}
async function updates({ wait = false } = {}) {
  if (Date.now() - (state.updAt || 0) > 6 * 3600 * 1000) { const c = checkUpdates(); if (wait) await c; }
  return (state.updates || []).slice();
}

const jobs = new Map();

/** Install / update / remove one app, with progress (onProgress({ id, kind, pct, done, error })). */
function job(kind, id, onProgress, entry) {
  if (EPIC[id]) {
    // The Epic Games Launcher installs it (installed first if it isn't there yet).
    return (async () => {
      const g = EPIC[id];
      if (kind === 'uninstall') { win.openPath('com.epicgames.launcher://library'); onProgress({ id, kind, done: true, error: 'Remove it in the Epic Games Launcher (it just opened).' }); return false; }
      if (!(state.winget || []).includes('epicgames.epicgameslauncher')) {
        onProgress({ id, kind, pct: 5 });
        const r = await winget(['install', '--id', 'EpicGames.EpicGamesLauncher', '-e', '--silent', ...AGREE, '--accept-package-agreements', '--source', 'winget'], null);
        if (!(r.code === 0 || r.code === -1978335189 || r.code === 0x8A15002B)) { onProgress({ id, kind, done: true, error: 'The Epic Games Launcher could not be installed.' }); return false; }
        setTimeout(refreshInstalled, 2000);
      }
      win.openPath(`com.epicgames.launcher://store/p/${g.slug}`);
      await remember(id, entry);
      onProgress({ id, kind, pct: 100, done: true });
      return true;
    })();
  }
  const appid = steamId(id);
  if (appid) {
    // Steam's own install / remove dialog (on the TV, full screen); it downloads the game itself.
    steamGames.add(id);
    win.openPath(kind === 'uninstall' ? `steam://uninstall/${appid}` : entry && entry.paid && !steamInstalled(appid) ? `steam://store/${appid}` : `steam://install/${appid}`);
    onProgress({ id, kind, pct: 100, done: true });
    return Promise.resolve(true);
  }
  const w = WIN[id];
  if (w && w.web) return Promise.resolve(kind === 'uninstall' ? removeWeb(id, onProgress) : kind === 'install' ? installWeb({ ...(entry || {}), id }, onProgress) : false);
  if (!w || !w.winget || jobs.has(id)) return Promise.resolve(false);
  jobs.set(id, { kind, pct: 0 });
  const tell = (p) => { const j = jobs.get(id); if (j && typeof p.pct === 'number') j.pct = p.pct; onProgress({ id, kind, ...p }); };
  return (async () => {
    tell({ pct: 1 });
    let last = 0;
    const read = (text) => {
      const pcts = [...text.matchAll(/(\d{1,3})\s?%/g)];
      const mb = [...text.matchAll(/([\d.]+)\s*(KB|MB|GB)\s*\/\s*([\d.]+)\s*(KB|MB|GB)/g)];
      let pct = null;
      if (pcts.length) pct = +pcts[pcts.length - 1][1];
      else if (mb.length) {
        const m = mb[mb.length - 1], u = { KB: 1, MB: 1024, GB: 1048576 };
        pct = Math.round((100 * +m[1] * u[m[2]]) / Math.max(1, +m[3] * u[m[4]]));
      }
      if (pct != null) { pct = Math.max(1, Math.min(95, Math.round(pct * 0.9))); if (pct !== last) { last = pct; tell({ pct }); } }
      if (/Successfully verified|Hash verificado|Starting package install|A iniciar a instala/i.test(text) && last < 92) { last = 92; tell({ pct: 92 }); }
    };
    const common = ['--id', w.winget, '-e', '--silent', ...AGREE];
    const args = kind === 'install' ? ['install', ...common, '--accept-package-agreements', '--source', 'winget']
      : kind === 'update' ? ['upgrade', ...common, '--accept-package-agreements', '--include-unknown']
        : ['uninstall', ...common];
    const r = await winget(args, read);
    jobs.delete(id);
    state.at = 0;
    if (kind !== 'install') { state.updates = (state.updates || []).filter((x) => x !== id); saveState(); }
    win.forgetStartMenu();
    setTimeout(refreshInstalled, 2000);
    // 0 = done; -1978335189 = already installed / nothing to update: fine too.
    const ok = r.code === 0 || r.code === -1978335189 || r.code === 0x8A15002B;
    if (!ok) {
      const msg = (r.out.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^[-\\|/█▒\s]+$/.test(l)).pop() || `winget ended with ${r.code}`).slice(0, 200);
      tell({ done: true, error: msg });
      return false;
    }
    if (kind === 'install') {
      await remember(id, entry);
      if (w.fortnite) win.openPath(`com.epicgames.launcher://apps/${FORTNITE}?action=install`);   // Epic asks to sign in, then installs Fortnite
    }
    if (kind === 'uninstall') forget(id);
    tell({ pct: 100, done: true });
    return true;
  })();
}

/* ------------------------------------------------------------ web apps */
async function installWeb(entry, onProgress) {
  const id = String(entry.id);
  if (id === 'web:fortnite') return job('install', id, onProgress, entry);   // Windows: the real game, through Epic
  const w = WIN[id] || {};
  const url = w.web || entry.url;
  if (!/^https:\/\//.test(String(url))) return false;
  onProgress({ id, kind: 'install', pct: 30 });
  await remember(id, { ...entry, url });
  onProgress({ id, kind: 'install', pct: 100, done: true });
  return true;
}
function removeWeb(id, onProgress) {
  // Fortnite is removed in the Epic Games Launcher (removing the launcher would take every Epic game with it).
  if (id === 'web:fortnite') { win.openPath('com.epicgames.launcher://library'); onProgress({ id, kind: 'uninstall', done: true, error: 'Remove Fortnite in the Epic Games Launcher (it just opened).' }); return false; }
  forget(id);
  onProgress({ id, kind: 'uninstall', pct: 100, done: true });
  return true;
}

/** Open an installed app. */
const lastOpen = new Map();
async function launch(id) {
  const appid = steamId(id);
  if (appid) return win.openPath(`steam://rungameid/${appid}`);
  if (EPIC[id]) return win.openPath(`com.epicgames.launcher://apps/${EPIC[id].app}?action=launch&silent=true`);
  const w = WIN[id] || {};
  const apps = readApps();
  // Pressed again while it opens: nothing more. Already open: to the front, never a second one.
  const t = lastOpen.get(id);
  if (t && Date.now() - t < 15000) return true;
  lastOpen.set(id, Date.now());
  if (await win.focusIfOpen({ exe: w.exe || null, name: (w.web || (apps[id] && apps[id].url)) ? apps[id] && apps[id].name : null })) return true;
  if (w.fortnite) return win.openPath(`com.epicgames.launcher://apps/${FORTNITE}?action=launch&silent=true`);
  const url = w.web || (apps[id] && apps[id].url);
  if (url) return win.openWebApp(url, { tvAgent: apps[id] && apps[id].tvAgent ? TV_AGENT : null });
  const lnk = w.lnk && win.findShortcut(w.lnk);
  if (lnk) return win.openPath(lnk.lnk);
  return false;
}

/* ---------------------------------------------------------- pictures */
// The store's own list (renderer/wolf/catalog.js): each app's real icon (as on phones), its
// trailer and its App Store id. Read as text: it's the screen's file, not a module here.
let catalogInfo = null;
function catalog() {
  if (catalogInfo) return catalogInfo;
  catalogInfo = new Map();
  try {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'wolf', 'catalog.js'), 'utf8');
    const icons = {};
    for (const m of src.matchAll(/^\s*(\w+):\s*'([^']+\.(?:jpg|png))',?\s*$/gm)) icons[m[1]] = m[2];
    for (const part of src.split(/\{\s*id:\s*'/).slice(1)) {
      const id = part.slice(0, part.indexOf("'"));
      const body = part.slice(0, part.search(/\n\s*\{\s*id:|\n\];/) > 0 ? part.search(/\n\s*\{\s*id:|\n\];/) : 2000);
      const ic = /icon:\s*IC\('(\w+)'\)/.exec(body);
      const video = /video:\s*'([\w-]+)'/.exec(body);
      const appstore = /appstore:\s*(\d+)/.exec(body);
      catalogInfo.set(id, {
        icon: ic && icons[ic[1]] ? `https://is1-ssl.mzstatic.com/image/thumb/${icons[ic[1]]}`.replace(/\/\d+x\d+bb\.jpg$/, '/1024x1024bb.jpg') : null,
        video: video ? video[1] : null,
        appstore: appstore ? appstore[1] : null,
      });
    }
  } catch (e) { console.warn('[wolf store] catalog', e.message); }
  return catalogInfo;
}

/** The pictures for an app's tile and its Home background: its own, never a guess by name. */
async function artFor(id, a) {
  const c = catalog().get(id) || {};
  const square = [c.icon].filter(Boolean);
  const wide = [];
  if (c.video) wide.push(`https://i.ytimg.com/vi/${c.video}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${c.video}/hqdefault.jpg`);
  if (c.appstore) {
    try {
      const r = await fetch(`https://itunes.apple.com/lookup?id=${c.appstore}&country=us&entity=software`, { signal: AbortSignal.timeout(10000) });
      const d = r.ok ? await r.json() : null;
      const it = d && d.results && d.results[0];
      const shots = it ? [...(it.appletvScreenshotUrls || []), ...(it.ipadScreenshotUrls || []), ...(it.screenshotUrls || [])] : [];
      for (const u of shots.slice(0, 3)) wide.push(String(u).replace(/\/\d+x\d+bb\.(png|jpg|jpeg)$/i, '/1920x0w.jpg'));
    } catch {}
  }
  if (!square.length && a && a.icon && /^https:/.test(a.icon)) square.push(a.icon);
  return { grid: square, capsule: [], hero: wide, banner: wide.slice(0, 1), logo: [] };
}

/** For the library (Home / Game Library / Media): what was installed from the store. */
async function libraryEntries() {
  const have = new Set(await installed().catch(() => []));
  const apps = readApps();
  const out = [];
  for (const [id, a] of Object.entries(apps)) {
    if (!have.has(id) || id === 'web:fortnite' || steamId(id) || EPIC[id]) continue;   // (Fortnite comes in with the Epic games, Steam games with Steam's)
    const w = WIN[id] || {};
    const url = w.web || a.url;
    let launch = null;
    if (url) {
      const edge = win.edgePath();
      launch = edge
        ? { type: 'exe', target: edge, args: `--app=${url} --start-fullscreen --no-first-run${a.tvAgent ? ` "--user-agent=${TV_AGENT}"` : ''}` }
        : { type: 'uri', target: url };
    } else {
      const lnk = w.lnk && win.findShortcut(w.lnk);
      if (!lnk) continue;
      launch = { type: 'shell', target: lnk.lnk };
    }
    // Its own pictures, worked out once and kept with the record.
    if (!a.art || a.artV !== 1) {
      a.art = await artFor(id, a).catch(() => null);
      a.artV = 1;
      const all = readApps();
      if (all[id]) { all[id].art = a.art; all[id].artV = 1; writeApps(all); }
    }
    out.push({
      id: `wolfstore-${id.replace(/[^\w.-]/g, '_')}`,
      noSteamMatch: true,
      wolfArt: a.art && (a.art.grid.length || a.art.hero.length) ? a.art : undefined,
      name: a.name,
      source: 'linux',   // (the library's rule for Wolf TV entries: kept while the scan still finds them)
      category: a.tab === 'games' ? 'game' : a.tab === 'watch' ? 'media' : 'app',
      icon: a.icon && fs.existsSync(a.icon) ? a.icon : null,
      installDir: null,
      exe: w.exe || null,
      launch,
    });
  }
  return out.filter((g) => g.category !== 'app');
}

/* ------------------------------------------------ Steam's own charts (live) */
// So the store is full like a phone's: Steam's most played, top sellers and free games, read live
// (no key needed) and kept for 12 hours. Each game's name, text and price come from Steam's store;
// adult-only games are left out.
const STEAM_FILE = path.join(DIR, 'steam-catalog.json');
const STEAM_DETAILS = path.join(DIR, 'steam-details.json');
let steamDetails = (() => { try { return JSON.parse(fs.readFileSync(STEAM_DETAILS, 'utf8')); } catch { return {}; } })();
const saveDetails = () => { try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(STEAM_DETAILS, JSON.stringify(steamDetails)); } catch {} };
async function getJ(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 WolfTV', 'Accept-Language': 'en' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Steam answered ${r.status}`);
  return r.json();
}
const ADULT = new Set([3, 4]);   // Steam's content descriptors: adult-only sexual content, frequent nudity
async function steamDetail(appid) {
  const c = steamDetails[appid];
  if (c && Date.now() - c.at < 7 * 86400000) return c.d;
  let d = null;
  try {
    const j = await getJ(`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=pt&l=english`);
    const x = j && j[appid] && j[appid].success ? j[appid].data : null;
    if (x) {
      const ids = (x.content_descriptors && x.content_descriptors.ids) || [];
      const genres = (x.genres || []).map((g) => g.description);
      d = { name: x.name, free: !!x.is_free, blurb: String(x.short_description || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').slice(0, 220), game: x.type === 'game', adult: ids.some((i) => ADULT.has(i)) || genres.some((g) => /^(Sexual Content|Nudity)$/i.test(g)), price: x.price_overview ? x.price_overview.final_formatted : '' };
    }
  } catch { return c ? c.d : null; }
  steamDetails[appid] = { at: Date.now(), d };
  return d;
}
async function detailsFor(ids) {
  const out = [];
  let i = 0;
  const worker = async () => { while (i < ids.length) { const id = ids[i++]; const d = await steamDetail(id); if (d && d.game && !d.adult && d.name) out.push({ id: `steam:${id}`, appid: id, ...d }); } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  saveDetails();
  const order = new Map(ids.map((x, k) => [String(x), k]));
  return out.sort((a, b) => order.get(String(a.appid)) - order.get(String(b.appid)));
}
const appidOf = (logo) => (/\/apps\/(\d+)\//.exec(String(logo)) || [])[1];
async function searchIds(params) {
  const j = await getJ(`https://store.steampowered.com/search/results/?query&start=0&json=1&category1=998&cc=pt&l=english&${params}`);
  return [...new Set((j.items || []).map((x) => appidOf(x.logo)).filter(Boolean))];
}
let steamBusy = null;
async function steamCatalog() {
  let cached = null;
  try { cached = JSON.parse(fs.readFileSync(STEAM_FILE, 'utf8')); } catch {}
  const build = async () => {
    const [most, sellers, free] = await Promise.all([
      getJ('https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/').then((j) => j.response.ranks.slice(0, 80).map((r) => String(r.appid))).catch(() => []),
      searchIds('filter=topsellers&count=80').catch(() => []),
      searchIds('filter=topsellers&maxprice=free&count=60').catch(() => []),
    ]);
    const all = await detailsFor([...new Set([...most, ...sellers, ...free])]);
    const by = new Map(all.map((g) => [String(g.appid), g]));
    const pick = (ids) => ids.map((x) => by.get(String(x))).filter(Boolean).map((g) => g.id);
    const cat = { at: Date.now(), games: all, mostPlayed: pick(most), topSellers: pick(sellers), free: pick(free) };
    if (all.length) { try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(STEAM_FILE, JSON.stringify(cat)); } catch {} }
    for (const g of all) steamGames.add(g.id);
    return cat;
  };
  if (cached && cached.games && cached.games.length) {
    for (const g of cached.games) steamGames.add(g.id);
    if (Date.now() - cached.at > 12 * 3600000 && !steamBusy) steamBusy = build().finally(() => { steamBusy = null; });
    return cached;
  }
  if (!steamBusy) steamBusy = build().finally(() => { steamBusy = null; });
  return steamBusy;
}
async function steamSearch(q) {
  const term = String(q || '').trim().slice(0, 80);
  if (!term) return [];
  const ids = (await searchIds(`term=${encodeURIComponent(term)}&count=24`).catch(() => [])).slice(0, 24);
  const list = await detailsFor(ids);
  for (const g of list) steamGames.add(g.id);
  return list;
}

function knowSteam(ids) { for (const id of ids || []) if (steamId(id)) steamGames.add(id); return true; }

module.exports = { knowSteam, steamCatalog, steamSearch, setOnChange, refreshInstalled, checkUpdates, WIN, supported, installed, installedSync, updates, job, installWeb, removeWeb, launch, libraryEntries, jobs };
