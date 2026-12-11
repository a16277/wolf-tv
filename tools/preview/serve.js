// UI preview in a normal browser (Mac/any PC): serves renderer/ as it is and puts a
// fake `window.api` / `window.wolf` in front of it (tools/preview/mock.js), so the
// screens can be looked at without Electron, games, Steam or any system access.
// Nothing in renderer/ or main/ is changed.
//
//   node tools/preview/serve.js          -> http://localhost:5178
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const RENDERER = path.join(ROOT, 'renderer');
const PORT = Number(process.env.PORT) || 5178;
// The phone (same Wi-Fi) can send profile pictures: only /p/<token>/... answers to other devices.
const TOKEN = require('crypto').randomBytes(9).toString('base64url');
const { isLocal, lanIp, AVATAR_PAGE, saveAvatar } = require('../../main/wolf/phone.js');
const phoneUrl = () => `http://${lanIp()}:${PORT}/p/${TOKEN}/avatar`;
// The same avatars folder the TV uses (Customize › Profile picture).
const AVATARS = path.join(require('os').homedir(), 'Pictures', 'Wolf TV Avatars');
const AV_IMG = /\.(png|jpe?g|webp|gif|svg)$/i;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.task': 'application/octet-stream',
};

// The launcher's own default settings, read from main/main.js so they never drift.
function defaultSettings() {
  const src = fs.readFileSync(path.join(ROOT, 'main', 'main.js'), 'utf8');
  const start = src.indexOf('const DEFAULT_SETTINGS = {');
  const end = src.indexOf('\n};', start);
  const literal = src.slice(start + 'const DEFAULT_SETTINGS = '.length, end + 2);
  // eslint-disable-next-line no-new-func
  return new Function(`return (${literal});`)();
}

function page() {
  let html = fs.readFileSync(path.join(RENDERER, 'index.html'), 'utf8');
  // The page's CSP only allows the app's own origins; the preview is on localhost.
  html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
  html = html.replace('<title>PS5 Game Launcher</title>', '<title>Wolf TV</title>').replace('<div id="drag-strip">PS5 Game Launcher</div>', '<div id="drag-strip">Wolf TV</div>');
  const inject = `<script>window.__PREVIEW_DEFAULTS__ = ${JSON.stringify(defaultSettings())};</script>\n  <script src="/__preview/mock.js"></script>\n  `;
  return html
    .replace('<script src="js/bridge.js">', `${inject}<script src="js/bridge.js">`)
    .replace('<script src="js/bridge.js"></script>', '<script src="js/bridge.js"></script>\n  <script src="/__preview/after-bridge.js"></script>');
}

http
  .createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const remote = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    const fromHere = remote === '127.0.0.1' || remote === '::1';
    if (url === `/p/${TOKEN}/avatar`) {
      if (!isLocal(remote)) { res.writeHead(403); return res.end(); }
      if (req.method === 'POST') return saveAvatar(req, res, AVATARS, (f) => console.log('Picture from the phone:', f.file));
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
      return res.end(AVATAR_PAGE);
    }
    if (!fromHere) { res.writeHead(404); return res.end('Scan the QR code on the TV.'); }
    if (url === '/__phone') {
      const u = phoneUrl();
      return require('qrcode').toString(u, { type: 'svg', margin: 1 }).then((qr) => {
        res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ avatar: u, avatarQr: qr }));
      });
    }
    let file;
    if (url === '/' || url === '/index.html') {
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
      return res.end(page());
    }
    if (url === '/__flathub/collection') {
      const sp = new URL(req.url, 'http://x').searchParams;
      const name = sp.get('name') || '';
      if (!/^(popular|trending|recently-updated|recently-added|category\/[A-Za-z]+)$/.test(name)) { res.writeHead(400); return res.end(); }
      return fetch(`https://flathub.org/api/v2/collection/${name}?page=${Number(sp.get('page')) || 1}&per_page=30`)
        .then((r) => r.json())
        .then((d) => ({ total: d.totalHits || 0, hits: (d.hits || []).map((x) => ({ id: x.app_id, name: x.name, summary: x.summary || '', icon: x.icon || null, developer: x.developer_name || '', main: [].concat(x.main_categories || []), sub: [].concat(x.sub_categories || []) })) }))
        .catch(() => ({ total: 0, hits: [] }))
        .then((out) => { res.writeHead(200, { 'Content-Type': MIME['.json'] }); res.end(JSON.stringify(out)); });
    }
    if (url === '/__flathub/search') {
      // Flathub's search only takes POST from servers, so the preview asks it from here.
      const q = new URL(req.url, 'http://x').searchParams.get('q') || '';
      return fetch('https://flathub.org/api/v2/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q }) })
        .then((r) => r.json())
        .then((d) => (d.hits || []).filter((x) => x.type === 'desktop-application' || !x.type).slice(0, 30).map((x) => ({ id: x.app_id, name: x.name, summary: x.summary || '', icon: x.icon || null, developer: x.developer_name || '', main: [].concat(x.main_categories || []), sub: [].concat(x.sub_categories || []) })))
        .catch(() => [])
        .then((list) => { res.writeHead(200, { 'Content-Type': MIME['.json'] }); res.end(JSON.stringify(list)); });
    }
    if (url === '/__avatars/') {
      try { fs.mkdirSync(AVATARS, { recursive: true }); } catch {}
      let files = [];
      try { files = fs.readdirSync(AVATARS).filter((n) => AV_IMG.test(n) && !n.startsWith('.')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); } catch {}
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ dir: AVATARS, files }));
    }
    if (url.startsWith('/__avatars/')) {
      const f = path.resolve(AVATARS, url.slice('/__avatars/'.length));
      if (!f.startsWith(AVATARS + path.sep) || !AV_IMG.test(f)) { res.writeHead(403); return res.end(); }
      return fs.readFile(f, (err, data) => {
        if (err) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(data);
      });
    }
    if (url.startsWith('/__preview/')) file = path.join(__dirname, url.slice('/__preview/'.length));
    else file = path.join(RENDERER, url);
    const base = url.startsWith('/__preview/') ? __dirname : RENDERER;
    if (!path.resolve(file).startsWith(base)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  })
  .listen(PORT, '0.0.0.0', () => console.log(`Wolf TV UI preview: http://localhost:${PORT}\nPhone (profile pictures): ${phoneUrl()}`));
