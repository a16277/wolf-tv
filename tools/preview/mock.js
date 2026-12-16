// Fake back end for the browser UI preview (see serve.js). Every window.api call
// answers with sample data or a harmless empty value; nothing touches the computer.
// Settings are kept in this browser's localStorage. Reset: ?reset in the URL.
(() => {
  if (location.search.includes('reset')) localStorage.removeItem('wolfPreviewSettings');

  const STEAM = 'https://cdn.cloudflare.steamstatic.com/steam/apps';
  const now = Date.now();
  const sample = [
    [1245620, 'ELDEN RING', 'Rise, Tarnished, and be guided by grace to brandish the power of the Elden Ring.', 1, 142],
    [1091500, 'Cyberpunk 2077', 'An open-world, action-adventure RPG set in the megalopolis of Night City.', 3, 88],
    [1593500, 'God of War', 'Kratos lives as a man in the realm of Norse gods and monsters.', 6, 51],
    [1174180, 'Red Dead Redemption 2', 'America, 1899. Arthur Morgan and the Van der Linde gang are outlaws on the run.', 10, 203],
    [2050650, 'Resident Evil 4', 'Survival is just the beginning.', 15, 24],
    [1817070, "Marvel's Spider-Man Remastered", 'Peter Parker and Spider-Man in an original story in Marvel’s New York.', 22, 37],
    [990080, 'Hogwarts Legacy', 'An immersive, open-world action RPG set in the 1800s wizarding world.', 30, 19],
    [271590, 'Grand Theft Auto V', 'Three very different criminals plot their own chances of survival in Los Santos.', 45, 310],
    [1086940, "Baldur's Gate 3", 'Gather your party and return to the Forgotten Realms.', 60, 76],
    [1145360, 'Hades', 'Defy the god of the dead as you hack and slash out of the Underworld.', 90, 33],
  ];
  const games = sample.map(([appId, title, description, daysAgo, hours], i) => ({
    id: `steam-${appId}`,
    name: title,
    source: 'steam',
    steamAppId: String(appId),
    addedAt: now - (100 + i) * 864e5,
    lastPlayed: now - daysAgo * 864e5,
    playtime: hours * 60, // minutes
    sizeOnDisk: (20 + i * 9) * 1e9,
    launchCount: 10 + i,
    favorite: i < 3,
    hidden: false,
    installed: true,
    category: 'game',
    art: { hero: 'library_hero.jpg', logo: 'logo.png', capsule: 'library_600x900.jpg', banner: 'header.jpg' },
    artVersion: 1,
    meta: { description, source: 'steam' },
    screenshots: [],
    metaStatus: 'done',
  }));

  // What the game's Options menu changed (favourite, hidden from Home, name, Media…), kept here.
  const patches = JSON.parse(localStorage.getItem('wolfPreviewPatches') || '{}');
  const removed = new Set(JSON.parse(localStorage.getItem('wolfPreviewRemoved') || '[]'));
  for (const g of games) Object.assign(g, patches[g.id] || {});
  const savePatch = (id, p) => { patches[id] = { ...(patches[id] || {}), ...p }; localStorage.setItem('wolfPreviewPatches', JSON.stringify(patches)); };
  const stored = JSON.parse(localStorage.getItem('wolfPreviewSettings') || 'null');
  const settings = Object.assign({}, window.__PREVIEW_DEFAULTS__ || {}, { setupDone: true, language: 'en', fullscreen: false }, stored || {});
  const save = () => localStorage.setItem('wolfPreviewSettings', JSON.stringify(settings));

  const listeners = {};
  const emit = (ch, payload) => (listeners[ch] || []).forEach((cb) => { try { cb(payload); } catch (e) { console.error(e); } });

  const sys = { volume: 45, muted: false, brightness: 70, nightLight: false };
  const known = {
    getState: () => ({
      window: { fullscreen: false, focused: true },
      settings,
      games: allGames(),
      running: [],
      info: { version: '2.0.0 (preview)', electron: '-', chrome: navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1] || '-', node: '-', platform: 'preview', dataDir: '', sgdb: false, steam: { found: true }, epic: false, xbox: false, ubisoft: false, excluded: 0 },
    }),
    getInfo: () => ({ sgdb: false, steam: { found: true }, epic: false, xbox: false, ubisoft: false, excluded: 0 }),
    setSettings: (patch) => { Object.assign(settings, patch); save(); return settings; },
    scan: () => games,
    refreshAll: () => games,
    gamesRunning: () => [],
    updateGame: (id, patch = {}) => {
      const allowed = ['name', 'favorite', 'hidden', 'category', 'lastPlayed', 'launchCount', 'playtime', 'pauseMode', 'launchMode', 'controllerMode', 'padEmulation'];
      const p = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)));
      const g = allGames().find((x) => x.id === id);
      if (!g) return null;
      Object.assign(g, p);
      if (g.id.startsWith('lin-')) { const lib = libExtra().map((x) => (x.id === id ? { ...x, ...p } : x)); localStorage.setItem('wolfPreviewLibrary', JSON.stringify(lib)); }
      else savePatch(id, p);
      emit('library:changed', allGames());
      return g;
    },
    removeGame: (id) => {
      removed.add(id); localStorage.setItem('wolfPreviewRemoved', JSON.stringify([...removed]));
      localStorage.setItem('wolfPreviewLibrary', JSON.stringify(libExtra().filter((x) => x.id !== id)));
      emit('library:changed', allGames());
      return true;
    },
    restoreExcluded: () => { removed.clear(); localStorage.removeItem('wolfPreviewRemoved'); emit('library:changed', allGames()); return true; },
    launch: (id) => { console.log('[preview] launch', id); return { ok: false, error: 'Preview: games do not start here.' }; },
    sysAvailable: () => true,
    getVolume: () => ({ volume: sys.volume, muted: sys.muted }),
    setVolume: (v) => { sys.volume = v; return true; },
    setMute: (m) => { sys.muted = m; return true; },
    getBrightness: () => [{ id: 'tv', name: 'TV', value: sys.brightness }],
    setBrightness: (_id, v) => { sys.brightness = v; return true; },
    getNightLight: () => ({ supported: true, on: sys.nightLight }),
    setNightLight: (on) => { sys.nightLight = on; return true; },
    audioOutputs: () => [{ id: 'tv', name: 'TV (HDMI)', default: true }, { id: 'hp', name: 'Headphones' }],
    audioInputs: () => [],
    media: () => null,
    mediaPlaying: () => null,
    btState: () => ({ available: true, on: true, scanning: false, devices: [{ address: '00:11:22:33:44:55', name: 'DualSense Wireless Controller', paired: true, connected: true, type: 'gamepad' }] }),
    updateState: () => ({ status: 'idle' }),
    discordState: () => ({ status: 'off' }),
    downloadsState: () => ({ items: [] }),
    storageInfo: () => ({
      drives: [{ root: 'C:\\', letter: 'C:', label: 'SSD', total: 512e9, free: 190e9, count: games.length, games: games.reduce((n, g) => n + g.sizeOnDisk, 0) }],
      games: games.map((g) => ({ id: g.id, name: g.name, source: 'steam', category: 'game', root: 'C:\\Games\\' + g.name, drive: 'C:', size: g.sizeOnDisk, lastUsed: g.lastPlayed, addedAt: g.addedAt, running: false, deletable: false, reason: 'launcher', launcher: 'Steam' })),
      deleting: [],
    }),
    captureState: () => ({ enabled: false }),
    captureList: () => [],
    soundPacks: () => [],
    emulatorsInfo: () => ({}),
    achievements: () => [],
    steamFriends: () => ({ status: 'off', friends: [] }),
    passthroughStatus: () => ({ enabled: false }),
    debugState: () => ({}),
    ytdlpState: () => ({ installed: false }),
    clipboardText: () => '',
    removeProfileImage: (url) => { const m = /^app:\/\/avatar\/up-(\w+)$/.exec(String(url)); if (m) localStorage.removeItem(`wolfPreviewAvatar.${m[1]}`); return true; },
    fsPlaces: () => [],
    fsList: () => [],
    power: (a) => { console.log('[preview] power', a); return true; },
    windowAction: () => true,
    openExternal: (u) => { window.open(u, '_blank'); return true; },
  };

  const api = new Proxy({}, {
    get(_t, key) {
      if (key === 'on') return (ch, cb) => { (listeners[ch] = listeners[ch] || []).push(cb); return () => { listeners[ch] = listeners[ch].filter((f) => f !== cb); }; };
      if (key === 'pathForFile') return () => '';
      if (typeof key !== 'string') return undefined;
      return async (...args) => {
        try {
          return key in known ? known[key](...args) : null;
        } catch (e) {
          console.warn('[preview] api', key, e);
          return null;
        }
      };
    },
  });
  window.api = api;
  window.__preview = { emit, settings, games };

  // Wolf TV side (renderer/wolf/): sample answers for the screens that show data.
  // Sample networks (the password of the new ones is wolf1234).
  const wifiNets = [
    { ssid: 'Home Wi-Fi', signal: 82, secure: true, auth: 'WPA2-Personal', known: true, connected: true },
    { ssid: 'MEO-4F21A0', signal: 64, secure: true, auth: 'WPA2-Personal', known: false, connected: false },
    { ssid: 'NOS-Guest', signal: 51, secure: false, auth: 'Open', known: false, connected: false },
    { ssid: 'Vodafone-8812', signal: 33, secure: true, auth: 'WPA3-Personal', known: false, connected: false },
    { ssid: 'Neighbour 5G', signal: 12, secure: true, auth: 'WPA2-Personal', known: false, connected: false },
  ];
  const wolfKnown = {
    'wolf:status': () => ({ version: '2.0.0 (preview)', platform: 'preview', mcp: { running: false } }),
    'wolf:network': () => ({ wifi: { available: true, on: true, ssid: 'Home Wi-Fi', signal: 80 }, ethernet: false, online: true, ip: '192.168.1.40', airplane: false, hostname: 'wolf-tv' }),
    'wolf:wifi:scan': () => ({ available: true, networks: wifiNets.map((n) => ({ ...n })) }),
    'wolf:wifi:connect': async (ssid, pass) => {
      await new Promise((r) => setTimeout(r, 1200));
      const n = wifiNets.find((x) => x.ssid === ssid);
      if (!n || (n.secure && !n.known && pass !== 'wolf1234')) return { ok: false, error: 'Could not connect. Check the password.' };
      wifiNets.forEach((x) => (x.connected = false)); n.connected = true; n.known = true; return { ok: true };
    },
    'wolf:wifi:forget': (ssid) => { const n = wifiNets.find((x) => x.ssid === ssid); if (n) { n.known = false; n.connected = false; } return { ok: true }; },
    'wolf:wifi:disconnect': () => { wifiNets.forEach((x) => (x.connected = false)); return { ok: true }; },
    'wolf:batteries': () => [{ id: 'ps-controller-battery-1', name: 'DualSense', kind: 'ps', percent: 64, charging: false }],
    'wolf:apps:list': () => [
      { id: 'youtube', name: 'YouTube' }, { id: 'netflix', name: 'Netflix' }, { id: 'spotify', name: 'Spotify' },
      { id: 'twitch', name: 'Twitch' }, { id: 'discord', name: 'Discord' }, { id: 'roblox', name: 'Roblox' },
    ],
    'wolf:usage:sessions': () => {
      const out = [];
      for (let d = 0; d < 14; d++) {
        const g = games[d % games.length];
        out.push({ gameId: g.id, title: g.name, start: now - d * 864e5 - 2 * 36e5, end: now - d * 864e5 - (1 + (d % 3)) * 36e5 / 2 });
      }
      return out;
    },
    'wolf:usage:current': () => null,
    'wolf:share:targets': () => [{ id: 'copy', name: 'Copy' }, { id: 'qr', name: 'QR Code' }],
    'wolf:clip:history': () => [],
    'wolf:bg:list': () => [],
    'wolf:roms:folders': () => ({ Wii: '~/Games/Wii', GameCube: '~/Games/GameCube', PS2: '~/Games/PS2' }),
    'wolf:mcp:status': () => ({ running: false, connections: [] }),
    'wolf:presence:status': () => ({ connected: false }),
    'wolf:avatar:library': () => fetch('/__avatars/').then((r) => r.json()),
    'wolf:avatar:read': async (file) => {
      const r = await fetch(`/__avatars/${encodeURIComponent(file)}`);
      return r.ok ? { data: await r.arrayBuffer(), type: r.headers.get('content-type') } : null;
    },
    'wolf:avatar:use': (file) => `app://avatar/lib/${encodeURIComponent(file)}`,
    // Wolf Store: real Flathub data; installs are pretend (this Mac can't run Linux apps).
    'wolf:store:app': async (id) => {
      const r = await fetch(`https://flathub.org/api/v2/appstream/${encodeURIComponent(id)}`);
      if (!r.ok) return null;
      const d = await r.json();
      const shots = (d.screenshots || []).map((x) => { const z = (x.sizes || []).filter((y) => y.src).sort((a, b) => Math.abs(a.width - 1248) - Math.abs(b.width - 1248)); return z[0] && z[0].src; }).filter(Boolean).slice(0, 6);
      return {
        id, name: d.name || id, summary: d.summary || '', icon: d.icon || null, developer: d.developer_name || '', screenshots: shots,
        description: String(d.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        blocks: [...String(d.description || '').matchAll(/<(p|li)>([\s\S]*?)<\/\1>/g)].map((m) => ({ [m[1]]: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() })).filter((b) => b.p || b.li),
        version: (d.releases && d.releases[0] && d.releases[0].version) || '', updated: (d.releases && d.releases[0] && Number(d.releases[0].timestamp) * 1000) || 0, categories: d.categories || [],
      };
    },
    'wolf:store:search': async (q) => {
      const r = await fetch(`/__flathub/search?q=${encodeURIComponent(q)}`);
      return r.ok ? r.json() : [];
    },
    'wolf:store:installed': () => storeInstalled(),
    'wolf:store:jobs': () => [],
    'wolf:store:appstore': async (id) => {
      const r = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&country=us&entity=software`);
      const x = r.ok ? (await r.json()).results[0] : null;
      if (!x) return null;
      const list = x.appletvScreenshotUrls && x.appletvScreenshotUrls.length ? x.appletvScreenshotUrls : x.ipadScreenshotUrls && x.ipadScreenshotUrls.length ? x.ipadScreenshotUrls : x.screenshotUrls || [];
      return {
        screenshots: list.map((u) => u.replace(/\/\d+x\d+bb\.(png|jpg|jpeg)$/i, '/1600x0w.jpg')),
        shotSizes: list.map((u) => { const m = /\/(\d+)x(\d+)bb\./.exec(u); return m ? [+m[1], +m[2]] : [16, 9]; }),
        description: x.description || '', notes: x.releaseNotes || '', version: x.version || '', updated: Date.parse(x.currentVersionReleaseDate || '') || 0,
        rating: x.averageUserRating || 0, ratings: x.userRatingCount || 0, developer: x.sellerName || x.artistName || '', age: x.contentAdvisoryRating || '', genre: x.primaryGenreName || '',
      };
    },
    'wolf:store:autoUpdate': (on) => { if (typeof on === 'boolean') localStorage.setItem('wolfPreviewAuto', on ? '1' : '0'); return localStorage.getItem('wolfPreviewAuto') !== '0'; },
    'wolf:store:collection': async (name, page = 1) => {
      const r = await fetch(`/__flathub/collection?name=${encodeURIComponent(name)}&page=${page}`);
      return r.ok ? r.json() : { total: 0, hits: [] };
    },
    // Pretend Discord and Spotify have updates waiting, so Library shows how updating looks.
    'wolf:store:updates': () => JSON.parse(localStorage.getItem('wolfPreviewUpdates') || '["com.discordapp.Discord","com.spotify.Client"]').filter((x) => storeInstalled().includes(x)),
    'wolf:store:update': (id) => fakeJob('update', id),
    'wolf:store:install': (id, entry) => fakeJob('install', id, entry),
    'wolf:store:uninstall': (id) => fakeJob('uninstall', id),
    'wolf:store:launch': (id) => { console.log('[preview] would open', id); return true; },
    // Open apps: pretend Roblox, Discord and Spotify are running.
    'wolf:running': async () => {
      const ids = JSON.parse(localStorage.getItem('wolfPreviewRunning') || '["org.vinegarhq.Sober","com.discordapp.Discord","com.spotify.Client"]');
      const names = { 'org.vinegarhq.Sober': 'Roblox', 'com.discordapp.Discord': 'Discord', 'com.spotify.Client': 'Spotify' };
      return Promise.all(ids.map(async (id, i) => {
        const d = await wolfKnown['wolf:store:app'](id).catch(() => null);
        return { id, name: names[id] || (d && d.name) || id, icon: d && d.icon, art: d && d.screenshots && d.screenshots[0], since: Date.now() - i * 60000 };
      }));
    },
    'wolf:running:close': (id) => { const ids = JSON.parse(localStorage.getItem('wolfPreviewRunning') || '["org.vinegarhq.Sober","com.discordapp.Discord","com.spotify.Client"]').filter((x) => x !== id); localStorage.setItem('wolfPreviewRunning', JSON.stringify(ids)); return true; },
    'wolf:running:focus': (id) => { console.log('[preview] would bring to front', id); return true; },
    'wolf:phone:urls': () => fetch('/__phone').then((r) => r.json()).catch(() => null),
    'wolf:logs': () => ['[preview] no logs here'],
  };
  const wolfListeners = [];
  function allGames() { return [...games, ...libExtra()].filter((g) => !removed.has(g.id)); }
  const storeInstalled = () => JSON.parse(localStorage.getItem('wolfPreviewInstalled') || '["com.discordapp.Discord","com.spotify.Client"]');
  // What the store installs joins the library (games in Your Collection, watch/listen apps in Media).
  const libExtra = () => JSON.parse(localStorage.getItem('wolfPreviewLibrary') || '[]');
  const art = window.__previewArt = Object.fromEntries(libExtra().map((g) => [g.id, g._art]));
  const libChanged = () => emit('library:changed', allGames());
  const fakeJob = (kind, id, entry) => new Promise((resolve) => {
    let pct = 0;
    const send = (p) => wolfListeners.forEach((cb) => cb({ type: 'store-progress', id, kind, ...p }));
    const t = setInterval(() => {
      pct = Math.min(100, pct + (kind === 'install' ? 7 + Math.round(Math.random() * 9) : 50));
      if (pct < 100) return send({ pct });
      clearInterval(t);
      const list = new Set(storeInstalled());
      if (kind === 'install') list.add(id); else if (kind === 'uninstall') list.delete(id);
      localStorage.setItem('wolfPreviewInstalled', JSON.stringify([...list]));
      if (kind === 'update') localStorage.setItem('wolfPreviewUpdates', JSON.stringify(JSON.parse(localStorage.getItem('wolfPreviewUpdates') || '["com.discordapp.Discord","com.spotify.Client"]').filter((x) => x !== id)));
      const gid = `lin-${id.replace(/[^\w-]/g, '_')}`;
      let lib = libExtra().filter((g) => g.id !== gid);
      if (kind === 'install' && entry && (entry.tab === 'games' || entry.tab === 'watch' || /Spotify|VLC|Kodi|Stremio|Plex|Jellyfin/i.test(entry.name || ''))) {
        const _art = { icon: entry.icon, capsule: entry.icon, hero: entry.art || entry.icon };
        art[gid] = _art;
        lib.push({ id: gid, name: entry.name, source: 'linux', category: entry.tab === 'games' ? 'game' : 'media', addedAt: Date.now(), lastPlayed: Date.now(), playtime: 0, launchCount: 0, favorite: false, hidden: false, installed: true, art: { hero: 'hero', capsule: 'capsule', icon: 'icon' }, artVersion: 1, meta: {}, screenshots: [], metaStatus: 'done', _art });
      }
      localStorage.setItem('wolfPreviewLibrary', JSON.stringify(lib));
      libChanged();
      send({ pct: 100, done: true });
      resolve(true);
    }, 450);
  });
  window.wolf = {
    invoke: async (ch, ...args) => {
      if (ch in wolfKnown) return wolfKnown[ch](...args);
      console.log('[preview] wolf', ch, ...args);
      return null;
    },
    send: (ch, ...args) => console.log('[preview] wolf send', ch, ...args),
    on: (cb) => { wolfListeners.push(cb); return () => {}; },
    platform: 'linux',
    // Customize › Profile picture › Upload photo: the browser's own file picker; the photo is
    // kept in this browser (shrunk to 512 px) as app://avatar/up-<id>.
    previewPickImage: () => new Promise((resolve) => {
      const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
      input.onchange = () => {
        const file = input.files && input.files[0];
        if (!file) return resolve(null);
        const img = new Image();
        img.onload = () => {
          const k = Math.min(1, 512 / Math.max(img.width, img.height));
          const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const id = Date.now().toString(36);
          localStorage.setItem(`wolfPreviewAvatar.${id}`, c.toDataURL('image/jpeg', 0.9));
          URL.revokeObjectURL(img.src);
          resolve(`app://avatar/up-${id}`);
        };
        img.onerror = () => resolve(null);
        img.src = URL.createObjectURL(file);
      };
      input.click();
    }),
  };
  window.__preview.wolfEmit = (payload) => wolfListeners.forEach((cb) => cb(payload));
})();
