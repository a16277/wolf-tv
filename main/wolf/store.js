// Wolf TV: Wolf Store, main side. Apps and games come from Flathub (the app store Bazzite
// uses); they are installed for this user only (`flatpak --user`), so no password prompt
// ever shows up on the TV. App details are read from Flathub's public API and cached.

const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const API = 'https://flathub.org/api/v2';
const REPO = 'https://dl.flathub.org/repo/flathub.flatpakrepo';
const ID = /^[A-Za-z0-9_.-]+$/;

const cache = new Map(); // app id -> { at, data }
const DAY = 24 * 3600 * 1000;

async function getJson(url, opts) {
  const r = await fetch(url, { ...opts, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(opts && opts.headers) } });
  if (!r.ok) throw new Error(`Flathub answered ${r.status}`);
  return r.json();
}

/** One app's page: name, summary, description, icon, screenshots, developer. */
async function app(id) {
  if (!ID.test(String(id))) return null;
  const c = cache.get(id);
  if (c && Date.now() - c.at < DAY) return c.data;
  const d = await getJson(`${API}/appstream/${id}`);
  const shots = (d.screenshots || []).map((s) => {
    const sizes = (s.sizes || []).filter((x) => x.src).sort((a, b) => Math.abs(a.width - 1248) - Math.abs(b.width - 1248));
    return sizes[0] ? sizes[0].src : null;
  }).filter(Boolean).slice(0, 6);
  const data = {
    id,
    name: d.name || id,
    summary: d.summary || '',
    description: String(d.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    // The description as blocks: { p: text } or { li: text }, for a page that reads well.
    blocks: [...String(d.description || '').matchAll(/<(p|li)>([\s\S]*?)<\/\1>/g)].map((m) => ({ [m[1]]: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() })).filter((b) => (b.p || b.li)),
    version: (d.releases && d.releases[0] && d.releases[0].version) || '',
    updated: (d.releases && d.releases[0] && Number(d.releases[0].timestamp) * 1000) || 0,
    categories: d.categories || [],
    icon: d.icon || null,
    developer: d.developer_name || (d.developer && d.developer.name) || '',
    screenshots: shots,
  };
  cache.set(id, { at: Date.now(), data });
  return data;
}

async function search(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const d = await getJson(`${API}/search`, { method: 'POST', body: JSON.stringify({ query: q }) });
  return (d.hits || []).filter((x) => x.type === 'desktop-application' || !x.type).slice(0, 30).map((x) => ({
    id: x.app_id, name: x.name, summary: x.summary || '', icon: x.icon || null, developer: x.developer_name || '', main: [].concat(x.main_categories || []), sub: [].concat(x.sub_categories || []),
  }));
}

/** An app's App Store page (live): tablet pictures, description, version, rating, what's new. */
const appCache = new Map();
async function appstore(id) {
  if (!/^\d{5,12}$/.test(String(id))) return null;
  const c = appCache.get(id);
  if (c && Date.now() - c.at < 6 * 3600 * 1000) return c.data;
  const d = await getJson(`https://itunes.apple.com/lookup?id=${id}&country=us&entity=software`);
  const r = d && d.results && d.results[0];
  if (!r) return null;
  const big = (u) => String(u).replace(/\/\d+x\d+bb\.(png|jpg|jpeg)$/i, '/1600x0w.jpg');
  const data = {
    screenshots: (r.appletvScreenshotUrls && r.appletvScreenshotUrls.length ? r.appletvScreenshotUrls : r.ipadScreenshotUrls && r.ipadScreenshotUrls.length ? r.ipadScreenshotUrls : r.screenshotUrls || []).map(big),
    shotSizes: (r.appletvScreenshotUrls && r.appletvScreenshotUrls.length ? r.appletvScreenshotUrls : r.ipadScreenshotUrls && r.ipadScreenshotUrls.length ? r.ipadScreenshotUrls : r.screenshotUrls || []).map((u) => { const m = /\/(\d+)x(\d+)bb\./.exec(u); return m ? [+m[1], +m[2]] : [16, 9]; }),
    description: String(r.description || ''),
    notes: String(r.releaseNotes || ''),
    version: r.version || '',
    updated: Date.parse(r.currentVersionReleaseDate || '') || 0,
    rating: r.averageUserRating || 0,
    ratings: r.userRatingCount || 0,
    developer: r.sellerName || r.artistName || '',
    age: r.contentAdvisoryRating || '',
    genre: r.primaryGenreName || '',
    icon: r.artworkUrl512 || r.artworkUrl100 || '',
  };
  appCache.set(id, { at: Date.now(), data });
  return data;
}

/** A Flathub list: popular | trending | recently-updated | category/<Name>, 30 a page. */
async function collection(name, page = 1) {
  if (!/^(popular|trending|recently-updated|recently-added|category\/[A-Za-z]+)$/.test(String(name))) return { hits: [], total: 0 };
  const d = await getJson(`${API}/collection/${name}?page=${Math.max(1, page | 0)}&per_page=30`);
  return {
    total: d.totalHits || 0,
    hits: (d.hits || []).map((x) => ({ id: x.app_id, name: x.name, summary: x.summary || '', icon: x.icon || null, developer: x.developer_name || '', main: [].concat(x.main_categories || []), sub: [].concat(x.sub_categories || []) })),
  };
}

const run = (args) => new Promise((resolve) => execFile('flatpak', args, { timeout: 60000 }, (e, out) => resolve(e ? null : String(out))));

/** Ids of the apps installed (for this user or for the whole system). */
async function installed() {
  const out = await run(['list', '--app', '--columns=application']);
  return [...(out ? out.split('\n').map((s) => s.trim()).filter(Boolean) : []), ...webInstalled()];
}

const jobs = new Map(); // id -> { kind, pct }

/** Install or remove, with progress sent through onProgress({ id, kind, pct, done, error }). */
function job(kind, id, onProgress) {
  if (!ID.test(String(id))) return Promise.resolve(false);
  if (jobs.has(id)) return Promise.resolve(false);
  jobs.set(id, { kind, pct: 0 });
  const tell = (p) => { const j = jobs.get(id); if (j && typeof p.pct === 'number') j.pct = p.pct; onProgress({ id, kind, ...p }); };
  return new Promise(async (resolve) => {
    if (kind === 'install') await new Promise((r) => execFile('flatpak', ['remote-add', '--user', '--if-not-exists', 'flathub', REPO], () => r()));
    const args = kind === 'install'
      ? ['install', '--user', '-y', '--noninteractive', 'flathub', id]
      : kind === 'update'
        ? ['update', '-y', '--noninteractive', id]
        : ['uninstall', '-y', '--noninteractive', id];
    tell({ pct: 0 });
    const p = spawn('flatpak', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let last = 0, err = '';
    const read = (buf) => {
      const text = String(buf);
      const all = [...text.matchAll(/(\d{1,3})%/g)];
      if (all.length) {
        const pct = Math.min(99, Number(all[all.length - 1][1]));
        if (pct !== last) { last = pct; tell({ pct }); }
      }
    };
    p.stdout.on('data', read);
    p.stderr.on('data', (b) => { err += String(b); read(b); });
    p.on('error', (e) => { jobs.delete(id); tell({ done: true, error: e.message }); resolve(false); });
    p.on('close', (code) => {
      jobs.delete(id);
      if (code === 0) { tell({ pct: 100, done: true }); resolve(true); }
      else { tell({ done: true, error: (err.trim().split('\n').pop() || `flatpak exited with ${code}`).slice(0, 200) }); resolve(false); }
    });
  });
}

/* ------------------------------------------------------------- web apps */
// Netflix, YouTube, Fortnite on Xbox Cloud Gaming…: a launcher entry that opens Chrome (or
// Firefox) full screen on that site, so they show in Apps and the library like any app.
const APPS_DIR = path.join(os.homedir(), '.local', 'share', 'applications');
const ICONS_DIR = path.join(os.homedir(), '.local', 'share', 'wolf-tv', 'webapp-icons');
const webFile = (name) => path.join(APPS_DIR, `wolf-web-${name}.desktop`);
const TV_AGENT = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.5 TV Safari/537.36';

async function browser(onProgress) {
  const have = await installed();
  if (have.includes('com.google.Chrome')) return 'com.google.Chrome';
  if (have.includes('org.mozilla.firefox')) return 'org.mozilla.firefox';
  // None yet: Chrome first (it does full-screen web apps best).
  const ok = await job('install', 'com.google.Chrome', (p) => onProgress({ ...p, done: false }));
  return ok ? 'com.google.Chrome' : null;
}

async function installWeb(entry, onProgress) {
  const name = String(entry.id || '').replace(/^web:/, '');
  if (!/^[a-z0-9-]+$/.test(name) || !/^https:\/\//.test(String(entry.url))) return false;
  onProgress({ id: entry.id, kind: 'install', pct: 5 });
  const b = await browser((p) => onProgress({ id: entry.id, kind: 'install', pct: Math.min(90, Math.round((p.pct || 0) * 0.9)) }));
  if (!b) { onProgress({ id: entry.id, kind: 'install', done: true, error: 'Couldn’t install a browser for it.' }); return false; }
  fs.mkdirSync(APPS_DIR, { recursive: true });
  fs.mkdirSync(ICONS_DIR, { recursive: true });
  let iconFile = '';
  if (entry.icon && /^https:\/\//.test(entry.icon)) {
    try {
      const r = await fetch(entry.icon);
      if (r.ok) { iconFile = path.join(ICONS_DIR, `${name}${/svg/.test(r.headers.get('content-type') || '') ? '.svg' : '.png'}`); fs.writeFileSync(iconFile, Buffer.from(await r.arrayBuffer())); }
    } catch {}
  }
  const args = b === 'com.google.Chrome'
    ? `run com.google.Chrome --app=${entry.url} --start-fullscreen --class=wolf-web-${name}${entry.tvAgent ? ` "--user-agent=${TV_AGENT}"` : ''}`
    : `run org.mozilla.firefox --kiosk ${entry.url}`;
  const cats = entry.tab === 'games' ? 'Game;' : entry.tab === 'watch' ? 'AudioVideo;Video;' : 'Network;Chat;';
  fs.writeFileSync(webFile(name), `[Desktop Entry]\nType=Application\nName=${String(entry.name).replace(/\n/g, ' ')}\nExec=/usr/bin/flatpak ${args}\nIcon=${iconFile}\nCategories=${cats}\nX-Wolf-Web=${entry.id}\n`);
  onProgress({ id: entry.id, kind: 'install', pct: 100, done: true });
  return true;
}

function removeWeb(id, onProgress) {
  const name = String(id).replace(/^web:/, '');
  try { fs.rmSync(webFile(name), { force: true }); } catch {}
  onProgress({ id, kind: 'uninstall', pct: 100, done: true });
  return true;
}

function webInstalled() {
  try { return fs.readdirSync(APPS_DIR).filter((f) => /^wolf-web-[a-z0-9-]+\.desktop$/.test(f)).map((f) => `web:${f.slice(9, -8)}`); } catch { return []; }
}

function launchWeb(id) {
  const file = webFile(String(id).replace(/^web:/, ''));
  if (!fs.existsSync(file)) return false;
  const ex = /^Exec=\/usr\/bin\/flatpak (.*)$/m.exec(fs.readFileSync(file, 'utf8'));
  if (!ex) return false;
  const args = ex[1].match(/"[^"]*"|\S+/g).map((a) => a.replace(/^"|"$/g, ''));
  spawn('flatpak', args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  return true;
}

/** Apps with an update waiting (this user's and the system's). */
async function updates() {
  const out = new Set();
  for (const scope of ['--user', '--system']) {
    const o = await run(['remote-ls', scope, '--updates', '--app', '--columns=application']);
    if (o) o.split('\n').map((x) => x.trim()).filter(Boolean).forEach((x) => out.add(x));
  }
  return [...out];
}

function launch(id) {
  if (String(id).startsWith('web:')) return launchWeb(id);
  if (!ID.test(String(id))) return false;
  spawn('flatpak', ['run', id], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  return true;
}

const exported = { app, appstore, search, collection, installed, updates, job, launch, installWeb, removeWeb, jobs, installedSync: () => [] };

// Windows 11: the same store, installed with winget (main/wolf/store-win.js). Pictures and
// texts still come from Flathub and the App Store; search and Flathub's lists only show
// what has a Windows version.
if (process.platform === 'win32') {
  const w = require('./store-win');
  Object.assign(exported, {
    installed: w.installed, installedSync: w.installedSync, updates: w.updates, launch: w.launch,
    job: (kind, id, tell, entry) => w.job(kind, id, tell, entry), installWeb: w.installWeb, removeWeb: w.removeWeb, jobs: w.jobs,
    search: async () => [], collection: async () => ({ hits: [], total: 0 }),
    supported: () => Object.keys(w.WIN), libraryEntries: w.libraryEntries, setOnChange: w.setOnChange, steamCatalog: w.steamCatalog, steamSearch: w.steamSearch,
  });
}
module.exports = exported;
