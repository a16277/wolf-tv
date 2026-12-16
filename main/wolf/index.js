// Wolf TV additions, main process. Everything goes through IPC channels that
// start with "wolf:" and one event channel to the window ("wolf:event").
// Called once from main.js; nothing here changes how the launcher worked before.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { ipcMain, app, clipboard } = require('electron');
const QRCode = require('qrcode');

const sys = require('./sys');
const roms = require('./roms');
const share = require('./share');
const { DsuServer } = require('./dsu');
const { Presence } = require('./presence');
const { Usage } = require('./usage');
const { PhoneLink, lanIp } = require('./phone');
const { McpServer } = require('./mcp');
const store = require('./store');

module.exports = function setupWolf({ getWin, send, library, settings, system, dataDir, showLauncher }) {
  // Profile pictures to choose from (Customize / Settings › Profile, sent from the phone too).
  const avatarLib = path.join(os.homedir(), 'Pictures', 'Wolf TV Avatars');
  const linux = process.platform === 'linux';
  const win = process.platform === 'win32';
  const wolfOs = linux || win;   // (Wolf TV's own PC: Bazzite or Windows 11)
  const winSys = win ? require('./win') : null;
  const event = (type, data = {}) => send('wolf:event', { type, ...data });
  const S = settings.data;

  // On Linux the in-game overlay window can't sit over a full-screen game (Wayland):
  // the PS button brings Wolf TV to the front instead (its Quick Settings can close the game).
  if (linux && S.wolfOverlayChecked !== true) { S.overlay = false; S.wolfOverlayChecked = true; settings.saveSoon(); }
  // Wolf TV is the whole screen: it never minimizes or closes when a game starts (the game opens on
  // top of it, and behind is always Wolf TV, never Windows), and comes back when the game closes.
  if (wolfOs && (S.onLaunch !== 'stay' || S.restoreOnExit === false)) { S.onLaunch = 'stay'; S.restoreOnExit = true; settings.saveSoon(); }

  // Windows console mode (WolfShell.exe next to the app): apps and games fill the screen without
  // Windows' frame, and Windows' taskbar never shows (main/wolf/winwatch.js).
  if (win && (fs.existsSync(path.resolve(path.dirname(process.execPath), '..', 'WolfShell.exe')) || process.env.WOLF_WINWATCH === '1')) {
    require('./winwatch').start((level, text) => sys.log(level, 'windows', text));
  }

  /* --------------------------------------------------------- presence + usage */
  const presence = new Presence();
  presence.setClientId(S.wolfDiscordId || '');
  const usage = new Usage({
    file: path.join(dataDir, 'wolf-usage.json'),
    onAlive: (id) => send('game:started', { id }),
    onChange: (cur, info = {}) => {
      presence.set(cur ? { name: cur.name, kind: cur.kind, since: cur.start } : null);
      event('usage', { current: cur });
      // Out of a game: back to Wolf TV.
      if (info.ended && !cur) {
        try { const w = getWin(); if (w && !w.isDestroyed()) { if (showLauncher) showLauncher(); else { w.show(); w.focus(); } } } catch {}
      }
    },
  });

  /* -------------------------------------------------------------------- DSU */
  const dsu = new DsuServer(roms.DSU_CAMERA_PORT);
  if (wolfOs) dsu.start();
  ipcMain.on('wolf:dsu', (_e, slot, state) => dsu.update(slot, state));
  // The camera keeps tracking while a game is in front (Chromium slows hidden windows down otherwise).
  ipcMain.on('wolf:camera', (_e, on) => { try { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.setBackgroundThrottling(!on); } catch {} });

  /* -------------------------------------------------------------- phone link */
  const phone = new PhoneLink({
    dataDir,
    onAction: (action, held) => event('phone-action', { action, held }),
    onText: (text, enter) => event('phone-text', { text, enter }),
    onUpload: (f) => event('background-added', { file: f.file, name: f.name, type: f.type }),
    avatarDir: avatarLib,
    onAvatar: (f) => event('avatar-added', { file: f.file }),
    onVolume: async (d) => {
      try { const v = await system.volume(); await system.setVolume(Math.max(0, Math.min(100, v.volume + d * 5))); event('volume', { volume: v.volume + d * 5 }); } catch {}
    },
  });
  if (wolfOs) phone.start();

  /* --------------------------------------------------- confirmations on the TV */
  const pending = new Map();
  function confirmOnTv(title, detail) {
    const id = crypto.randomBytes(4).toString('hex');
    return new Promise((resolve) => {
      pending.set(id, resolve);
      event('confirm', { id, title, detail });
      try { const w = getWin(); if (w && !w.isDestroyed()) { w.show(); w.focus(); } } catch {}
      setTimeout(() => { if (pending.has(id)) { pending.delete(id); resolve(false); event('confirm-timeout', { id }); } }, 120000);
    });
  }
  ipcMain.handle('wolf:confirm:answer', (_e, id, ok) => { const r = pending.get(id); if (r) { pending.delete(id); r(!!ok); } return true; });

  /* ---------------------------------------------------------------- reports */
  let rendererReport = {};
  ipcMain.on('wolf:report', (_e, r) => { rendererReport = r || {}; });
  ipcMain.on('wolf:log', (_e, level, text) => sys.log(level, 'ui', text));

  const sourceDir = [path.join(os.homedir(), 'wolf-tv'), app.getAppPath()].find((d) => fs.existsSync(path.join(d, '.git'))) || path.join(os.homedir(), 'wolf-tv');
  async function status() {
    return {
      version: app.getVersion(), platform: `${process.platform} ${os.release()}`, electron: process.versions.electron,
      stats: sys.stats(), network: await sys.network(), batteries: sys.batteries(),
      playing: usage.current(), presence: presence.status(),
      camera: rendererReport.camera || null, controllers: rendererReport.controllers || null, fps: rendererReport.fps || null,
      folders: { app: app.getAppPath(), data: dataDir, source: sourceDir, roms: roms.DEFAULT_FOLDERS.map((f) => f.dir) },
      pcsx2Bios: roms.pcsx2BiosReady(),
    };
  }

  /* -------------------------------------------------------------------- MCP */
  const mcp = new McpServer({
    ctx: {
      getWin, sys, getStatus: status, usage, appDir: app.getAppPath(), sourceDir, dataDir,
      restart: async (name) => {
        if (name === 'launcher') { setTimeout(() => { app.relaunch(); app.exit(0); }, 500); }
        else if (name === 'helper') { try { system.proc && system.proc.kill(); } catch {} }
        else if (name === 'sound' && linux) await sys.run('systemctl', ['--user', 'restart', 'pipewire', 'pipewire-pulse', 'wireplumber'], 20000);
        else if (name === 'presence') { presence.close(); presence.ensure(); }
      },
    },
    confirm: confirmOnTv,
    onState: (st) => event('mcp', st),
    onActivity: (a) => event('ai-activity', a),
  });

  /* ------------------------------------------------------------- standby */
  let lastInput = Date.now();
  ipcMain.on('wolf:activity', () => { lastInput = Date.now(); });
  system.on && system.on('guide', () => { lastInput = Date.now(); });
  system.on && system.on('pad', () => { lastInput = Date.now(); });
  system.on && system.on('tvremote', () => { lastInput = Date.now(); event('tvremote'); });
  setInterval(async () => {
    const mins = Number(S.wolfStandbyMinutes ?? 30);
    if (!wolfOs || !mins || Date.now() - lastInput < mins * 60000) return;
    if (usage.current()) return;                                   // a game or app is open
    if (await sys.busyAudio()) { lastInput = Date.now(); return; } // in a call (Discord…)
    try { if (await system.request('mediaPlaying')) return; } catch {}
    lastInput = Date.now();
    sys.log('info', 'standby', `No input for ${mins} min: sleeping`);
    sys.power('sleep');
  }, 60000).unref();

  /* --------------------------------------------------------------- IPC */
  const handle = (ch, fn) => ipcMain.handle(`wolf:${ch}`, (_e, ...a) => fn(...a));

  handle('status', status);
  // December's Santa hat: a picture of your own (not in the repository) in Wolf TV's data folder.
  handle('hat', () => {
    for (const f of ['santa-hat.png', 'santa-hat.webp']) {
      const p = path.join(dataDir, f);
      try { if (fs.existsSync(p)) return `data:image/${f.endsWith('png') ? 'png' : 'webp'};base64,${fs.readFileSync(p).toString('base64')}`; } catch {}
    }
    return null;
  });
  handle('network', () => sys.network());
  handle('wifi', (on) => sys.setWifi(on));
  handle('airplane', (on) => sys.setAirplane(on));
  handle('network:fresh', () => (sys.networkFresh ? sys.networkFresh() : sys.network()));
  handle('wifi:scan', () => sys.wifiScan());
  handle('wifi:connect', (ssid, password, auth) => sys.wifiConnect(String(ssid || ''), String(password || ''), String(auth || '')));
  handle('wifi:forget', (ssid) => sys.wifiForget(String(ssid || '')));
  handle('wifi:disconnect', () => sys.wifiDisconnect());
  handle('batteries', () => sys.batteries());
  handle('stats', () => sys.stats());
  handle('power', (a) => (wolfOs ? sys.power(a) : false));
  handle('logs', (n = 200) => ({ logs: sys.logs.slice(-n), errors: sys.errors.slice(-50) }));

  handle('usage:start', (gameId, opts = {}) => {
    const g = library.find ? library.find(gameId) : null;
    usage.start(g || opts.app || { id: gameId, name: opts.name || gameId }, opts);
    return true;
  });
  handle('usage:sessions', (q = {}) => usage.sessions(q));
  handle('usage:current', () => usage.current());
  handle('usage:close', () => usage.killCurrent());
  handle('usage:demo', () => demoSessions());

  handle('emu:prepare', (game, list) => (game ? prepareEmulator(game, list) : { ok: false }));
  handle('roms:folders', () => ({ defaults: roms.DEFAULT_FOLDERS, extra: S.wolfRomFolders || [] }));

  handle('presence:set', (id) => { S.wolfDiscordId = String(id || ''); settings.saveSoon(); presence.setClientId(S.wolfDiscordId); return presence.status(); });
  handle('presence:status', () => presence.status());

  handle('phone:urls', async () => {
    const remote = phone.url('remote'), upload = phone.url('upload'), avatar = phone.url('avatar');
    const qr = (u) => QRCode.toString(u, { type: 'svg', margin: 1 });
    return { remote, upload, avatar, remoteQr: await qr(remote), uploadQr: await qr(upload), avatarQr: await qr(avatar), ip: lanIp() };
  });
  handle('phone:shareFile', async (file, name, type) => {
    const url = phone.share(file, name, type);
    return { url, qr: await QRCode.toString(url, { type: 'svg', margin: 1 }) };
  });
  handle('qr', (text) => QRCode.toString(String(text), { type: 'svg', margin: 1 }));

  // Profile pictures: any image in ~/Pictures/Wolf TV Avatars shows in Customize › Profile picture;
  // the one chosen is copied into the launcher's own avatars folder (app://avatar/...).
  const AV_IMG = /\.(png|jpe?g|webp|gif|svg)$/i;
  const inLib = (file) => { const f = path.resolve(avatarLib, String(file)); return f.startsWith(avatarLib + path.sep) && AV_IMG.test(f) ? f : null; };
  // A gallery to choose from straight away: avatars downloaded once from DiceBear (free avatar
  // collections, free to use; see CREDITS.txt in the folder). Your own pictures go next to them.
  const AV_STYLES = ['adventurer', 'lorelei', 'notionists', 'avataaars', 'micah', 'pixel-art', 'bottts-neutral', 'personas'];
  const AV_SEEDS = ['Wolf', 'Nova', 'Blaze', 'Luna', 'Atlas', 'Kai'];
  const AV_BG = ['b6e3f4', 'c0aede', 'd1d4f9', 'ffd5dc', 'ffdfbf', '1f2a44'];
  let avatarsBusy = null, avatarsTried = 0;
  function ensureAvatars() {
    if (avatarsBusy) return avatarsBusy;
    if (Date.now() - avatarsTried < 10 * 60000) return Promise.resolve();   // (no internet: try again later)
    avatarsTried = Date.now();
    avatarsBusy = (async () => {
      try { fs.mkdirSync(avatarLib, { recursive: true }); } catch {}
      if (fs.existsSync(path.join(avatarLib, 'CREDITS.txt'))) { avatarsTried = Infinity; return; }
      let got = 0, n = 0;
      for (const style of AV_STYLES) {
        for (const [k, seed] of AV_SEEDS.entries()) {
          n++;
          const file = path.join(avatarLib, `${String(n).padStart(2, '0')} ${style} ${seed}.png`);
          if (fs.existsSync(file)) { got++; continue; }
          try {
            const r = await fetch(`https://api.dicebear.com/9.x/${style}/png?seed=${seed}&size=512&backgroundColor=${AV_BG[k]}`, { signal: AbortSignal.timeout(15000) });
            if (!r.ok || !/image\/png/.test(r.headers.get('content-type') || '')) continue;
            fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
            got++;
          } catch {}
        }
      }
      if (got >= AV_STYLES.length * AV_SEEDS.length * 0.8) {
        fs.writeFileSync(path.join(avatarLib, 'CREDITS.txt'), 'Avatars downloaded from DiceBear (https://www.dicebear.com). Each style has its own free licence:\nhttps://www.dicebear.com/licenses/\n');
      }
      sys.log('info', 'avatars', `Avatar gallery: ${got} pictures`);
    })().finally(() => { avatarsBusy = null; });
    return avatarsBusy;
  }
  if (wolfOs) setTimeout(() => ensureAvatars().catch(() => {}), 20000).unref();
  handle('avatar:library', async () => {
    await Promise.race([ensureAvatars().catch(() => {}), new Promise((r) => setTimeout(r, 12000))]);
    try { fs.mkdirSync(avatarLib, { recursive: true }); } catch {}
    let list = [];
    try { list = fs.readdirSync(avatarLib).filter((n) => AV_IMG.test(n) && !n.startsWith('.')).sort((x, y) => x.localeCompare(y, undefined, { numeric: true })); } catch {}
    return { dir: avatarLib, files: list };
  });
  handle('avatar:read', (file) => {
    const f = inLib(file);
    if (!f || !fs.existsSync(f)) return null;
    const ext = path.extname(f).slice(1).toLowerCase();
    return { data: fs.readFileSync(f), type: ext === 'svg' ? 'image/svg+xml' : `image/${ext === 'jpg' ? 'jpeg' : ext}` };
  });
  handle('avatar:use', async (file) => {
    const f = inLib(file);
    if (!f || !fs.existsSync(f)) return null;
    const name = `${Date.now().toString(36)}${path.extname(f).toLowerCase()}`;
    const dir = path.join(dataDir, 'avatars');
    await fs.promises.mkdir(dir, { recursive: true });
    await fs.promises.copyFile(f, path.join(dir, name));
    return `app://avatar/${name}`;
  });
  handle('bg:list', () => {
    const dir = path.join(dataDir, 'wolf', 'backgrounds');
    try { return fs.readdirSync(dir).filter((f) => /\.(png|jpe?g|webp|gif|mp4|webm|mov)$/i.test(f)).map((f) => ({ file: path.join(dir, f), name: f.replace(/^\d+-/, ''), video: /\.(mp4|webm|mov)$/i.test(f) })).reverse(); } catch { return []; }
  });
  handle('bg:read', (file) => {
    const dir = path.join(dataDir, 'wolf', 'backgrounds');
    if (!path.resolve(file).startsWith(dir)) return null;
    const ext = path.extname(file).toLowerCase();
    const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime' }[ext] || 'application/octet-stream';
    return { type, data: fs.readFileSync(file) };
  });
  handle('bg:remove', (file) => { const dir = path.join(dataDir, 'wolf', 'backgrounds'); if (path.resolve(file).startsWith(dir)) fs.rmSync(file, { force: true }); return true; });

  handle('share:targets', () => share.listTargets());
  handle('share:to', (target, item) => share.shareTo(target, item));
  handle('share:saveImage', (dataUrl, name) => {
    const m = /^data:image\/(png|jpeg);base64,(.*)$/.exec(String(dataUrl));
    if (!m) return null;
    const dir = path.join(os.homedir(), 'Pictures', 'Wolf TV');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${String(name || 'wolf').replace(/[^\w-]/g, '_')}.${m[1] === 'jpeg' ? 'jpg' : 'png'}`);
    fs.writeFileSync(file, Buffer.from(m[2], 'base64'));
    return file;
  });
  handle('clip:history', () => share.history.slice());
  handle('clip:write', (t) => { clipboard.writeText(String(t || '')); share.remember(t); return true; });
  handle('clip:read', async () => String((await clipboard.readText()) || ''));
  handle('clip:toPhone', () => share.clipboardToPhone());

  handle('mcp:start', (level) => mcp.start(level));
  handle('mcp:stop', () => { mcp.stop(); return mcp.status(); });
  handle('mcp:level', (level) => { mcp.setLevel(level); return mcp.status(); });
  handle('mcp:status', () => mcp.status());
  handle('mcp:undo', (id) => mcp.undo(id));

  handle('apps:list', async () => {
    if (win) {
      // Windows: the apps in the Start menu, with their own icons.
      const list = winSys.startMenuApps();
      return Promise.all(list.map(async (a, i) => {
        let icon = null;
        try { icon = (await app.getFileIcon(a.lnk, { size: 'large' })).toDataURL(); } catch {}
        return { id: `win-${i}-${a.name}`, name: a.name, icon, lnk: a.lnk };
      }));
    }
    return require('../linuxapps').scanApps().map((a) => {
      let icon = null;
      try {
        if (a.icon) icon = `data:${a.icon.endsWith('.svg') ? 'image/svg+xml' : 'image/png'};base64,${fs.readFileSync(a.icon).toString('base64')}`;
      } catch {}
      return { id: a.id, name: a.name, icon, flatpakId: a.flatpakId };
    });
  });
  const appOpened = new Map();
  handle('apps:open', async (id) => {
    if (win) {
      const name = String(id).replace(/^win-\d+-/, '');
      const t = appOpened.get(name);
      if (t && Date.now() - t < 15000) return true;   // (pressed again while it opens)
      appOpened.set(name, Date.now());
      if (await winSys.focusIfOpen({ name })) return true;   // already open: to the front
      const a = winSys.startMenuApps().find((x) => x.name === name);
      if (!a) return false;
      winSys.openPath(a.lnk);
      usage.start({ id: `app-${a.name}`, name: a.name, launch: null }, { profile, kind: 'app' });
      return true;
    }
    const a = require('../linuxapps').scanApps().find((x) => x.id === id);
    if (!a) return false;
    require('child_process').spawn(a.launch.target, require('../launcher').splitArgs(a.launch.args || ''), { detached: true, stdio: 'ignore', cwd: os.homedir() }).on('error', () => {}).unref();
    usage.start({ id: a.id, name: a.name, flatpakId: a.flatpakId, launch: a.launch }, { profile, kind: 'app' });
    return true;
  });
  // Wolf Store (renderer/wolf/store.js): Flathub apps, installed for this user.
  handle('store:app', (id) => store.app(id).catch(() => null));
  handle('store:search', (q) => store.search(q).catch(() => []));
  handle('store:installed', () => store.installed());
  handle('store:jobs', () => [...store.jobs.entries()].map(([id, j]) => ({ id, ...j })));
  const rescan = (ok) => { if (ok && library.scan) library.scan({ silent: true }); return ok; };
  const tell = (p) => event('store-progress', p);
  handle('store:appstore', (id) => store.appstore(id).catch(() => null));
  handle('store:collection', (name, page) => store.collection(name, page).catch(() => ({ hits: [], total: 0 })));
  handle('store:updates', () => store.updates());
  handle('store:install', (id, entry) => (String(id).startsWith('web:') ? store.installWeb({ ...(entry || {}), id }, tell) : store.job('install', id, tell, entry)).then(rescan));
  handle('store:update', (id) => store.job('update', id, tell));
  handle('store:uninstall', (id) => (String(id).startsWith('web:') ? Promise.resolve(store.removeWeb(id, tell)) : store.job('uninstall', id, tell)).then(rescan));
  handle('store:launch', (id) => store.launch(id));
  // Open apps (renderer/wolf/switcher.js): Flatpak apps that are running now.
  handle('running', async () => {
    if (win) {
      // Windows: every app with a window on the screen (one per program).
      const seen = new Map();
      for (const w of await winSys.windows()) {
        const key = w.exe.toLowerCase();
        if (seen.has(key)) continue;
        let icon = null;
        try { if (w.path) icon = (await app.getFileIcon(w.path, { size: 'large' })).toDataURL(); } catch {}
        seen.set(key, { id: `pid:${w.pid}`, name: w.name || w.title, icon, art: null, since: 0 });
      }
      return [...seen.values()];
    }
    const out = await new Promise((r) => require('child_process').execFile('flatpak', ['ps', '--columns=application,pid'], (e, o) => r(e ? '' : String(o))));
    const seen = new Map();
    for (const line of out.split('\n')) {
      const [id] = line.trim().split(/\s+/);
      if (!id || seen.has(id) || /^org\.(freedesktop|kde|gnome)\./.test(id)) continue;
      const app = (linux ? require('../linuxapps').scanApps() : []).find((a) => a.flatpakId === id);
      const info = await store.app(id).catch(() => null);
      seen.set(id, { id, name: (app && app.name) || (info && info.name) || id.split('.').pop(), icon: (info && info.icon) || null, art: (info && info.screenshots && info.screenshots[0]) || null, since: 0 });
    }
    return [...seen.values()];
  });
  handle('running:close', (id) => {
    if (win) { const m = /^pid:(\d+)$/.exec(String(id)); if (!m) return false; system.request('closeWindows', { pid: +m[1] }).catch(() => {}); setTimeout(() => winSys.killPid(+m[1]), 4000); return true; }
    if (!/^[\w.-]+$/.test(String(id))) return false; require('child_process').execFile('flatpak', ['kill', id], () => {}); return true;
  });
  handle('running:focus', (id) => {
    if (win) { const m = /^pid:(\d+)$/.exec(String(id)); if (!m) return false; return system.request('focusProc', { pid: +m[1] }).then(() => true, () => false); }
    return store.launch(id);
  });
  // The store's lists changed behind (winget finished checking): the open store redraws.
  if (store.setOnChange) store.setOnChange(() => event('store-changed'));
  // A picture the screen couldn't load itself: fetched here instead (and kept for a while).
  const imgCache = new Map();
  handle('img', async (url) => {
    url = String(url || '');
    if (!/^https:\/\//.test(url)) return null;
    if (imgCache.has(url)) return imgCache.get(url);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const type = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
      if (!/^image\//.test(type)) throw new Error(type);
      const data = `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
      if (imgCache.size > 300) imgCache.delete(imgCache.keys().next().value);
      imgCache.set(url, data);
      return data;
    } catch (e) {
      sys.log('warn', 'store', `Picture didn't load: ${url.slice(0, 120)} (${(e && (e.cause && e.cause.code || e.message)) || e})`);
      return null;
    }
  });
  handle('store:supported', () => (store.supported ? store.supported() : null));
  handle('store:steamCatalog', () => (store.steamCatalog ? store.steamCatalog().catch(() => null) : null));
  handle('store:steamSearch', (q) => (store.steamSearch ? store.steamSearch(q).catch(() => []) : []));
  // Apps keep themselves up to date: a minute after start, then every 6 hours, everything with an
  // update waiting is updated in the background (an app that's open gets it next time it starts).
  // Off with Customize's setting wolfAutoUpdate = false.
  const autoUpdate = async () => {
    if (!wolfOs || S.wolfAutoUpdate === false) return;
    const ups = await store.updates({ wait: true }).catch(() => []);
    for (const id of ups) await store.job('update', id, tell).catch(() => {});
  };
  // (Windows: 10 minutes after start, so winget doesn't slow the PC down while it's starting)
  if (wolfOs) { setTimeout(autoUpdate, (win ? 10 * 60 : 60) * 1000).unref(); setInterval(autoUpdate, 6 * 3600 * 1000).unref(); }
  handle('store:autoUpdate', (on) => { if (typeof on === 'boolean') { S.wolfAutoUpdate = on; settings.saveSoon(); } return S.wolfAutoUpdate !== false; });
  handle('store:open', () => {
    if (win) { require('electron').shell.openExternal('ms-windows-store://home'); return true; }
    // Bazzite's app store (Bazaar), else KDE Discover: install anything (TikTok, Netflix, browsers…).
    const cp = require('child_process');
    cp.execFile('flatpak', ['info', 'io.github.kolunmi.Bazaar'], (e) => {
      if (!e) cp.spawn('flatpak', ['run', 'io.github.kolunmi.Bazaar'], { detached: true, stdio: 'ignore' }).unref();
      else cp.spawn('plasma-discover', [], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
    });
    return true;
  });
  handle('restart', (what) => mcp.ctx.restart(what));
  // Windows: Wolf TV is the PC's whole screen (install/windows/setup.ps1 makes it the shell, so
  // Windows' desktop never shows). This goes to the normal Windows desktop until "Back to Wolf TV".
  handle('desktopMode', async () => {
    if (!win) return false;
    await winSys.run('reg.exe', ['add', 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon', '/v', 'Shell', '/t', 'REG_SZ', '/d', 'explorer.exe', '/f']);
    await winSys.run('shutdown.exe', ['/l']);
    return true;
  });
  handle('standby', (m) => { S.wolfStandbyMinutes = Number(m) || 0; settings.saveSoon(); return true; });
  handle('openSourceFolder', () => sourceDir);

  /* ---------------------------- starting a game: players screen + emulator setup */
  // main.js registers 'game:launch' after this runs: wrap it so Wii / GameCube games
  // ask who's playing first (and the emulator is set up for them), and every game
  // starts a play-time session. The launcher's own launching is unchanged.
  let profile = 'default';
  ipcMain.on('wolf:profile', (_e, id) => { profile = String(id || 'default'); });
  const players = new Map();
  ipcMain.handle('wolf:players:answer', (_e, id, answer) => { const r = players.get(id); if (r) { players.delete(id); r(answer); } return true; });
  function askPlayers(game) {
    const id = crypto.randomBytes(4).toString('hex');
    return new Promise((resolve) => {
      players.set(id, resolve);
      event('players', { id, game: { id: game.id, name: game.name, system: game.system, eyetoy: !!game.eyetoy } });
    });
  }
  // Pressing a game again (or many times) while it starts never starts a second copy: the
  // presses all wait for the first start. Freed when the game closes, or after 45 s.
  const inflight = new Map();   // id -> { at, p }
  const origHandle = ipcMain.handle.bind(ipcMain);
  ipcMain.handle = (channel, fn) => origHandle(channel, channel !== 'game:launch' ? fn : (e, id, ...rest) => {
    const cur = inflight.get(id);
    if (cur && Date.now() - cur.at < 45000) return cur.p;
    const p = startGame(fn, e, id, rest);
    inflight.set(id, { at: Date.now(), p });
    p.catch(() => inflight.delete(id));
    return p;
  });
  async function startGame(fn, e, id, rest) {
    const g = library.find(id);
    // Windows: an app that's already open (Discord, Spotify…) comes to the front instead.
    if (win && g && g.exe && /\.exe$/i.test(g.exe)) {
      const w = (await winSys.windows().catch(() => [])).find((x) => x.exe.toLowerCase() === path.basename(g.exe).toLowerCase());
      if (w) { winSys.focusPid(w.pid); return { tracked: false, focused: true }; }
    }
    if (wolfOs && g && g.romFile) {
      let list = null;
      if (g.system === 'wii' || g.system === 'gc') {
        const answer = await askPlayers(g);
        if (!answer || answer.cancel) throw new Error('The launch was cancelled.');
        list = answer.players;
      }
      const r = await prepareEmulator(g, list);
      if (!r.ok) throw new Error(r.message);
    }
    const result = await fn(e, id, ...rest);
    if (g && wolfOs) usage.start(g, { profile, kind: 'game' });   // (the launcher keeps its own tracking too)
    return result;
  }
  function prepareEmulator(game, list) {
    if (game.system === 'ps2') {
      roms.configurePcsx2({ eyetoy: !!game.eyetoy });
      if (!roms.pcsx2BiosReady()) return { ok: false, message: 'PS2 games need the BIOS from your own PS2: put it in PCSX2\'s "bios" folder (see install/GUIA.md).' };
    } else roms.configureDolphin(list && list.length ? list : ['wiimote']);
    return { ok: true };
  }

  /* ------------------------------------------------ hooks from main.js */
  function onSend(channel, payload) {
    if (channel === 'game:running') usage.setMonitorList(payload);
    if (channel === 'game:exited') inflight.delete(payload && (payload.id || payload));
  }

  /* ---------------------------------------------- test data (Developer Mode) */
  function demoSessions() {
    const names = [['Roblox', 'game'], ['Minecraft', 'game'], ['Wii Sports', 'game'], ['Rocket League', 'game'], ['Mario Kart Wii', 'game'], ['YouTube', 'app'], ['Discord', 'app'], ['Netflix', 'app']];
    const out = [];
    const year = new Date().getFullYear();
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let d = 0; d < 330; d += 1 + Math.floor(rnd() * 2)) {
      const day = new Date(year, 0, 1 + d);
      const n = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const pick = names[Math.min(names.length - 1, Math.floor(Math.pow(rnd(), 1.7) * names.length))];
        const hour = 15 + Math.floor(rnd() * 8);
        const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, Math.floor(rnd() * 60)).getTime();
        const len = (20 + rnd() * 160) * 60000;
        out.push({ id: pick[0], name: pick[0], kind: pick[1], profile: 'demo', start, end: start + len, controller: rnd() > 0.7 ? 'Wii Remote' : 'DualSense' });
      }
    }
    return out;
  }

  sys.log('info', 'wolf', `Wolf TV ready (${process.platform}). Phone: ${wolfOs ? phone.url('remote') : 'off'}`);
  return { onSend, presence, usage, mcp, dsu, phone };
};
