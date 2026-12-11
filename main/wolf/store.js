// Wolf TV: Wolf Store, main side. Apps and games come from Flathub (the app store Bazzite
// uses); they are installed for this user only (`flatpak --user`), so no password prompt
// ever shows up on the TV. App details are read from Flathub's public API and cached.

const { spawn, execFile } = require('child_process');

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
    id: x.app_id, name: x.name, summary: x.summary || '', icon: x.icon || null, developer: x.developer_name || '',
  }));
}

const run = (args) => new Promise((resolve) => execFile('flatpak', args, { timeout: 60000 }, (e, out) => resolve(e ? null : String(out))));

/** Ids of the apps installed (for this user or for the whole system). */
async function installed() {
  const out = await run(['list', '--app', '--columns=application']);
  return out ? out.split('\n').map((s) => s.trim()).filter(Boolean) : [];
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
      : ['uninstall', '--user', '-y', '--noninteractive', id];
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

function launch(id) {
  if (!ID.test(String(id))) return false;
  spawn('flatpak', ['run', id], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  return true;
}

module.exports = { app, search, installed, job, launch, jobs };
