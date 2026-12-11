// Wolf TV: the phone link, on the home network only.
//   /p/<token>/remote   the phone as a TV remote or a PS5-style controller (full screen)
//   /p/<token>/upload   send a picture or video from the phone as a TV background
//   /p/<token>/avatar   send pictures from the phone for profile pictures (~/Pictures/Wolf TV Avatars)
//   /p/<token>/file/<id> download something shared with a QR code (a Wrapped card, a capture)
// The token is in the QR code shown on the TV, so only someone looking at the TV
// can connect; addresses outside the home network are refused.

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = 8765;

function lanIp() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return '127.0.0.1';
}
function isLocal(addr) {
  const a = String(addr || '').replace(/^::ffff:/, '');
  return a === '127.0.0.1' || a === '::1' || /^10\./.test(a) || /^192\.168\./.test(a) || /^172\.(1[6-9]|2\d|3[01])\./.test(a) || /^fe80:/i.test(a) || /^fd/i.test(a);
}

class PhoneLink {
  constructor({ dataDir, avatarDir, onAction, onText, onUpload, onAvatar, onVolume }) {
    this.avatarDir = avatarDir;
    this.onAvatar = onAvatar;
    this.token = crypto.randomBytes(9).toString('base64url');
    this.dataDir = dataDir;
    this.onAction = onAction;
    this.onText = onText;
    this.onUpload = onUpload;
    this.onVolume = onVolume;
    this.files = new Map();   // id -> { file, name, type }
    this.server = null;
    this.clients = 0;
  }

  url(page) { return `http://${lanIp()}:${PORT}/p/${this.token}/${page}`; }

  share(file, name, type = 'application/octet-stream') {
    const id = crypto.randomBytes(6).toString('hex');
    this.files.set(id, { file, name, type });
    return this.url(`file/${id}`);
  }

  start() {
    if (this.server) return;
    const server = http.createServer((req, res) => this.handle(req, res));
    const wss = new WebSocketServer({ noServer: true });
    server.on('upgrade', (req, sock, head) => {
      if (!isLocal(req.socket.remoteAddress) || !req.url.startsWith(`/p/${this.token}/ws`)) { sock.destroy(); return; }
      wss.handleUpgrade(req, sock, head, (ws) => {
        this.clients++;
        ws.on('message', (raw) => {
          let m; try { m = JSON.parse(raw); } catch { return; }
          if (m.t === 'btn' && typeof m.a === 'string') this.onAction(m.a, !!m.held);
          else if (m.t === 'text') this.onText(String(m.v || '').slice(0, 2000), !!m.enter);
          else if (m.t === 'vol') this.onVolume(m.d > 0 ? 1 : -1);
        });
        ws.on('close', () => { this.clients--; });
      });
    });
    server.on('error', (e) => console.warn('[phone]', e.message));
    server.listen(PORT, '0.0.0.0');
    this.server = server;
  }

  stop() { if (this.server) try { this.server.close(); } catch {} this.server = null; }

  handle(req, res) {
    if (!isLocal(req.socket.remoteAddress)) { res.writeHead(403); res.end(); return; }
    const pre = `/p/${this.token}/`;
    if (!req.url.startsWith(pre)) { res.writeHead(404); res.end('Scan the QR code on the TV.'); return; }
    const route = req.url.slice(pre.length).split('?')[0];
    if (route === 'remote') return this.html(res, REMOTE_PAGE);
    if (route === 'upload' && req.method === 'GET') return this.html(res, UPLOAD_PAGE);
    if (route === 'upload' && req.method === 'POST') return this.upload(req, res);
    if (route === 'avatar' && req.method === 'GET') return this.html(res, AVATAR_PAGE);
    if (route === 'avatar' && req.method === 'POST' && this.avatarDir) return saveAvatar(req, res, this.avatarDir, (f) => this.onAvatar && this.onAvatar(f));
    const f = /^file\/([0-9a-f]+)$/.exec(route);
    if (f && this.files.has(f[1])) {
      const it = this.files.get(f[1]);
      res.writeHead(200, { 'Content-Type': it.type, 'Content-Disposition': `attachment; filename="${it.name.replace(/"/g, '')}"` });
      fs.createReadStream(it.file).pipe(res);
      return;
    }
    res.writeHead(404); res.end();
  }

  html(res, body) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
  }

  upload(req, res) {
    const name = String(req.headers['x-name'] || 'background').replace(/[^\w.\- ]/g, '_').slice(0, 80);
    const type = String(req.headers['content-type'] || '');
    if (!/^(image|video)\//.test(type)) { res.writeHead(415); res.end('Only pictures and videos'); return; }
    const dir = path.join(this.dataDir, 'wolf', 'backgrounds');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${Date.now()}-${name}`);
    const out = fs.createWriteStream(file);
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 300 * 1024 * 1024) { req.destroy(); out.destroy(); fs.rm(file, () => {}); } });
    req.pipe(out);
    out.on('finish', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
      this.onUpload({ file, name, type });
    });
  }
}

/** A profile picture from the phone: pictures only, up to 25 MB, into the avatars folder. */
function saveAvatar(req, res, dir, done) {
  const type = String(req.headers['content-type'] || '');
  const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }[type];
  if (!ext) { res.writeHead(415); res.end('Only PNG, JPEG, WebP or GIF pictures'); return; }
  let base = '';
  try { base = decodeURIComponent(String(req.headers['x-name'] || '')); } catch {}
  base = base.replace(/\.[^.]*$/, '').replace(/[^\w\- ]/g, '_').trim().slice(0, 60) || 'avatar';
  fs.mkdirSync(dir, { recursive: true });
  const name = `${base}-${Date.now().toString(36)}${ext}`;
  const file = path.join(dir, name);
  const out = fs.createWriteStream(file);
  let size = 0, bad = false;
  req.on('data', (c) => { size += c.length; if (size > 25 * 1024 * 1024 && !bad) { bad = true; req.destroy(); out.destroy(); fs.rm(file, () => {}); } });
  req.pipe(out);
  out.on('finish', () => {
    if (bad) return;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"ok":true}');
    done({ file: name });
  });
}

/* ------------------------------------------------------------ the pages */

const PAGE_HEAD = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><meta name="theme-color" content="#0b0d12"><title>Wolf TV</title>
<style>*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}html,body{margin:0;height:100%;background:#0b0d12;color:#fff;font-family:-apple-system,system-ui,"Segoe UI",Roboto,sans-serif;overscroll-behavior:none;touch-action:manipulation}
button{font:inherit;color:inherit;border:0;background:none}</style>`;

const REMOTE_PAGE = `${PAGE_HEAD}
<style>
.top{display:flex;gap:8px;padding:12px;justify-content:center}
.seg{display:flex;background:#1a1d25;border-radius:12px;padding:4px}.seg button{padding:9px 16px;border-radius:9px;font-weight:600;font-size:14px;color:#aab}.seg button.on{background:#fff;color:#000}
.fs{position:fixed;right:12px;top:12px;background:#1a1d25;border-radius:10px;padding:9px 12px;font-size:13px}
#status{position:fixed;left:12px;top:16px;font-size:12px;color:#7a8}
.view{display:none;height:calc(100% - 70px)}.view.on{display:flex}
/* TV remote */
#tv{flex-direction:column;align-items:center;justify-content:center;gap:28px}
.ring{position:relative;width:min(78vw,300px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 50% 40%,#2a2e39,#16181f);box-shadow:inset 0 2px 0 rgba(255,255,255,.08),0 20px 40px rgba(0,0,0,.5)}
.ring button{position:absolute;width:33%;height:33%;display:flex;align-items:center;justify-content:center;font-size:26px;color:#cfd6e4}
.ring .u{left:33.5%;top:2%}.ring .d{left:33.5%;bottom:2%}.ring .l{left:2%;top:33.5%}.ring .r{right:2%;top:33.5%}
.ring .ok{left:31%;top:31%;width:38%;height:38%;border-radius:50%;background:#2f3442;font-size:17px;font-weight:700;box-shadow:0 4px 12px rgba(0,0,0,.4)}
.row{display:flex;gap:18px}.pill{width:76px;height:56px;border-radius:18px;background:#1d2029;display:flex;align-items:center;justify-content:center;font-size:20px}
.vol{display:flex;flex-direction:column;border-radius:20px;background:#1d2029}.vol button{width:76px;height:56px;font-size:24px}
button:active,.pressed{filter:brightness(1.6);transform:scale(.96)}
/* PS5 controller */
#pad{align-items:center;justify-content:space-between;padding:0 4vw}
.cluster{position:relative;width:min(40vh,170px);aspect-ratio:1}
.cluster button{position:absolute;width:36%;height:36%;border-radius:50%;background:#1d2029;font-size:20px;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 0 #0a0b0f}
.cluster .n{left:32%;top:0}.cluster .s{left:32%;bottom:0}.cluster .w{left:0;top:32%}.cluster .e{right:0;top:32%}
.dpad button{border-radius:10px}
.tri{color:#40e2a0}.cir{color:#ff6666}.crs{color:#7cb2e8}.sqr{color:#ff69f8}
.mid{display:flex;flex-direction:column;align-items:center;gap:14px}
.touch{width:min(34vw,220px);height:min(22vh,110px);border-radius:14px;background:linear-gradient(#1f232d,#171a21);display:flex;align-items:center;justify-content:center;color:#556;font-size:12px}
.small{display:flex;gap:14px}.small button{background:#1d2029;border-radius:10px;padding:8px 12px;font-size:12px}
.ps{width:52px;height:52px;border-radius:50%;background:#1d2029;font-weight:800}
.sh{position:fixed;top:64px;display:flex;gap:10px}.sh.l{left:4vw}.sh.r{right:4vw}.sh button{background:#1d2029;border-radius:12px;width:64px;height:40px;font-weight:700}
.kb{display:flex;gap:8px;padding:0 12px 12px}.kb input{flex:1;background:#1a1d25;border:1px solid #2a2e39;border-radius:12px;color:#fff;padding:12px;font-size:16px;user-select:text;-webkit-user-select:text}.kb button{background:#2f7cf6;border-radius:12px;padding:0 16px;font-weight:600}
@media (orientation:portrait){#pad .rotate{display:flex}}#pad .rotate{display:none;position:fixed;inset:0;background:#0b0d12;align-items:center;justify-content:center;text-align:center;padding:30px;color:#aab;z-index:5}
</style></head><body>
<div id="status">Connecting…</div><button class="fs" id="fs">Full screen</button>
<div class="top"><div class="seg"><button data-v="tv" class="on">TV remote</button><button data-v="pad">Controller</button></div></div>
<div class="view on" id="tv">
  <div class="ring"><button class="u" data-a="up">▲</button><button class="d" data-a="down">▼</button><button class="l" data-a="left">◀</button><button class="r" data-a="right">▶</button><button class="ok" data-a="confirm">OK</button></div>
  <div class="row"><button class="pill" data-a="back">↩</button><button class="pill" data-a="guide">⌂</button><button class="pill" data-a="options">≡</button>
    <div class="vol"><button data-vol="1">+</button><button data-vol="-1">−</button></div></div>
</div>
<div class="view" id="pad">
  <div class="rotate">Turn your phone sideways to use it as a controller.</div>
  <div class="sh l"><button data-a="l2">L2</button><button data-a="l1">L1</button></div>
  <div class="sh r"><button data-a="r1">R1</button><button data-a="r2">R2</button></div>
  <div class="cluster dpad"><button class="n" data-a="up">▲</button><button class="s" data-a="down">▼</button><button class="w" data-a="left">◀</button><button class="e" data-a="right">▶</button></div>
  <div class="mid"><div class="small"><button data-a="select">Create</button><button data-a="options">Options</button></div><div class="touch" id="touch">Swipe to move</div><button class="ps" data-a="guide">PS</button></div>
  <div class="cluster"><button class="n tri" data-a="y">△</button><button class="s crs" data-a="confirm">✕</button><button class="w sqr" data-a="x">□</button><button class="e cir" data-a="back">○</button></div>
</div>
<div class="kb"><input id="txt" placeholder="Type here to write on the TV" autocomplete="off"><button id="send">Send</button></div>
<script>
let ws, retry=0;const st=document.getElementById('status');
function connect(){ws=new WebSocket(location.href.replace(/^http/,'ws').replace(/\\/remote.*$/,'/ws'));
ws.onopen=()=>{st.textContent='Connected';st.style.color='#5d8';retry=0};ws.onclose=()=>{st.textContent='Reconnecting…';st.style.color='#d85';setTimeout(connect,Math.min(4000,500*++retry))}}
connect();const send=o=>ws&&ws.readyState===1&&ws.send(JSON.stringify(o));
const buzz=()=>navigator.vibrate&&navigator.vibrate(12);
const rep=new Map();
document.querySelectorAll('[data-a]').forEach(b=>{const a=b.dataset.a;
 b.addEventListener('pointerdown',e=>{e.preventDefault();buzz();send({t:'btn',a});b.classList.add('pressed');
  if(/up|down|left|right/.test(a)){rep.set(b,setTimeout(function r(){send({t:'btn',a,held:true});rep.set(b,setTimeout(r,90))},380))}});
 const up=()=>{b.classList.remove('pressed');clearTimeout(rep.get(b));rep.delete(b)};b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('pointerleave',up)});
document.querySelectorAll('[data-vol]').forEach(b=>b.addEventListener('pointerdown',e=>{e.preventDefault();buzz();send({t:'vol',d:+b.dataset.vol})}));
document.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.seg button').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id===b.dataset.v));if(b.dataset.v==='pad')goFull(true)});
function goFull(land){const d=document.documentElement;(d.requestFullscreen||d.webkitRequestFullscreen||function(){}).call(d);if(land&&screen.orientation&&screen.orientation.lock)screen.orientation.lock('landscape').catch(()=>{})}
document.getElementById('fs').onclick=()=>goFull(false);
const t=document.getElementById('touch');let sx=0,sy=0;t.addEventListener('pointerdown',e=>{sx=e.clientX;sy=e.clientY});
t.addEventListener('pointermove',e=>{if(!e.buttons)return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.hypot(dx,dy)>34){send({t:'btn',a:Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up')});buzz();sx=e.clientX;sy=e.clientY}});
const txt=document.getElementById('txt');document.getElementById('send').onclick=()=>{send({t:'text',v:txt.value,enter:true});txt.value=''};
txt.addEventListener('input',()=>send({t:'text',v:txt.value}));
</script></body></html>`;

const UPLOAD_PAGE = `${PAGE_HEAD}
<style>main{max-width:520px;margin:0 auto;padding:28px 20px;text-align:center}h1{font-size:24px;margin:10px 0 6px}p{color:#9aa3b5;margin:0 0 22px}
label{display:block;border:2px dashed #2f3644;border-radius:22px;padding:46px 16px;background:#12151c;font-weight:600}input{display:none}
#prev{margin-top:18px;max-width:100%;border-radius:16px;display:none}
.bar{height:8px;border-radius:8px;background:#1d2029;margin-top:18px;overflow:hidden;display:none}.bar i{display:block;height:100%;width:0;background:#2f7cf6;transition:width .2s}
#msg{margin-top:14px;font-weight:600}</style></head><body><main>
<h1>Send a background</h1><p>Choose a picture or video from your phone. It shows on the TV straight away.</p>
<label>Choose from your phone<input type="file" id="f" accept="image/*,video/*"></label>
<img id="prev"><div class="bar"><i></i></div><div id="msg"></div></main>
<script>
const f=document.getElementById('f'),bar=document.querySelector('.bar'),fill=bar.firstChild,msg=document.getElementById('msg'),prev=document.getElementById('prev');
f.onchange=()=>{const file=f.files[0];if(!file)return;if(file.type.startsWith('image/')){prev.src=URL.createObjectURL(file);prev.style.display='block'}
bar.style.display='block';msg.textContent='Sending…';const x=new XMLHttpRequest();x.open('POST',location.pathname);x.setRequestHeader('Content-Type',file.type);x.setRequestHeader('X-Name',encodeURIComponent(file.name).slice(0,80));
x.upload.onprogress=e=>{if(e.lengthComputable)fill.style.width=(100*e.loaded/e.total)+'%'};x.onload=()=>{msg.textContent=x.status===200?'Done! Look at the TV.':'That file could not be sent.'};x.onerror=()=>{msg.textContent='Connection lost. Try again.'};x.send(file)};
</script></body></html>`;

const AVATAR_PAGE = `${PAGE_HEAD}
<style>main{max-width:520px;margin:0 auto;padding:28px 20px;text-align:center}h1{font-size:24px;margin:10px 0 6px}p{color:#9aa3b5;margin:0 0 22px}
label{display:block;border:2px dashed #2f3644;border-radius:14px;padding:46px 16px;background:#12151c;font-weight:600}input{display:none}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:20px}.grid div{position:relative;aspect-ratio:1;border-radius:50%;background:#1d2029 center/cover}
.grid div.ok::after{content:'';position:absolute;right:4px;bottom:4px;width:18px;height:18px;border-radius:50%;background:#30d158}.grid div.err{outline:3px solid #ff453a}
#msg{margin-top:16px;font-weight:600}</style></head><body><main>
<h1>Send profile pictures</h1><p>Pick one or more pictures. They show up on the TV in Profile Picture, ready to choose.</p>
<label>Choose pictures<input type="file" id="f" accept="image/png,image/jpeg,image/webp,image/gif" multiple></label>
<div class="grid" id="g"></div><div id="msg"></div></main>
<script>
const f=document.getElementById('f'),g=document.getElementById('g'),msg=document.getElementById('msg');
const send=(file,el)=>new Promise(r=>{const x=new XMLHttpRequest();x.open('POST',location.pathname);x.setRequestHeader('Content-Type',file.type);x.setRequestHeader('X-Name',encodeURIComponent(file.name).slice(0,80));x.onload=()=>{el.classList.add(x.status===200?'ok':'err');r(x.status===200)};x.onerror=()=>{el.classList.add('err');r(false)};x.send(file)});
f.onchange=async()=>{const files=[...f.files];if(!files.length)return;msg.textContent='Sending '+files.length+'…';let ok=0;
for(const file of files){const el=document.createElement('div');el.style.backgroundImage='url('+URL.createObjectURL(file)+')';g.prepend(el);if(await send(file,el))ok++}
msg.textContent=ok===files.length?'Done! Look at the TV.':ok+' of '+files.length+' sent.';f.value=''};
</script></body></html>`;

module.exports = { PhoneLink, lanIp, isLocal, PORT, AVATAR_PAGE, saveAvatar };
