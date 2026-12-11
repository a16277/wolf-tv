// Wolf TV: "Connect AI" — an MCP server on the home network (like Roblox Studio's MCP).
//
// Claude Code / Claude Desktop on another computer in the house connects with your
// normal Claude account (no API key here):
//   claude mcp add --transport http wolf-tv http://<TV-PC-IP>:8770/mcp/<6-digit code>
// The code is shown on the TV. Every new connection is also confirmed on the TV.
//
// Access levels:
//   read       logs, errors, state, screenshots, files (read only)
//   full       + run commands, edit files, restart services; deleting, installing
//              and restarting are confirmed on the TV first
//   unlimited  + no confirmations (the "AI connected" pill and Disconnect stay on screen)
// Disconnect AI closes the server and stops any command half-way.
// Everything the AI does is kept in the history; file edits can be undone.

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { isLocal, lanIp } = require('./phone');

const PORT = 8770;
const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
// Commands that delete, install or restart: confirmed on the TV (unless unlimited).
const RISKY = /\b(rm|rmdir|shred|dd|mkfs|wipefs|truncate|mv|chmod|chown|kill|pkill|killall|reboot|shutdown|poweroff|halt|systemctl\s+(stop|restart|disable|mask|reboot|poweroff|suspend)|rpm-ostree|dnf|yum|apt|pip|npm\s+(i|install|uninstall|rm)|flatpak\s+(install|uninstall|remove|update)|ujust|git\s+(push|reset|clean|checkout)|adb\s+(install|uninstall|reboot|shell\s+rm))\b|>\s*\/|curl[^|]*\|\s*(ba)?sh/;
// Windows (PowerShell / cmd) has its own words for the same things.
const RISKY_WIN = /\b(remove-item|rm|ri|del|erase|rd|rmdir|format(-volume)?|clear-disk|move-item|mv|move|stop-process|taskkill|kill|stop-computer|restart-computer|shutdown|stop-service|restart-service|set-service|reg\s+(add|delete)|remove-itemproperty|set-itemproperty|new-itemproperty|winget\s+(install|uninstall|upgrade)|choco|scoop|pip|npm\s+(i|install|uninstall|rm)|git\s+(push|reset|clean|checkout)|bcdedit|diskpart|cipher|icacls|takeown|invoke-expression|iex)\b|>\s*[a-z]:\\/i;

class McpServer {
  constructor({ ctx, confirm, onState, onActivity }) {
    this.onActivity = onActivity || (() => {});
    this.ctx = ctx;              // { getWin, sys, getStatus, usage, appDir, sourceDir, dataDir, restart }
    this.confirm = confirm;      // (title, detail) => Promise<boolean>   (a dialog on the TV)
    this.onState = onState || (() => {});
    this.level = 'read';
    this.code = '';
    this.server = null;
    this.sessions = new Map();   // id -> { client, ip, since }
    this.history = [];           // { id, t, tool, args, ok, summary, undo? }
    this.children = new Set();
  }

  status() {
    return {
      on: !!this.server, level: this.level, code: this.code, ip: lanIp(), port: PORT,
      url: this.server ? `http://${lanIp()}:${PORT}/mcp/${this.code}` : '',
      clients: [...this.sessions.values()].map((s) => ({ client: s.client, ip: s.ip, since: s.since })),
      history: this.history.slice(-60),
    };
  }

  start(level = 'read') {
    this.level = ['read', 'full', 'unlimited'].includes(level) ? level : 'read';
    if (this.server) { this.onState(this.status()); return this.status(); }
    this.code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    const srv = http.createServer((req, res) => this.handle(req, res).catch((e) => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: e.message } }));
    }));
    srv.on('error', (e) => console.warn('[mcp]', e.message));
    srv.listen(PORT, '0.0.0.0');
    this.server = srv;
    this.onState(this.status());
    return this.status();
  }

  setLevel(level) { this.level = level; this.onState(this.status()); }

  /** Disconnect AI: everything stops now. */
  stop() {
    for (const c of this.children) try { process.kill(-c.pid, 'SIGKILL'); } catch { try { c.kill('SIGKILL'); } catch {} }
    this.children.clear();
    this.sessions.clear();
    if (this.server) { try { this.server.close(); this.server.closeAllConnections && this.server.closeAllConnections(); } catch {} }
    this.server = null;
    this.code = '';
    this.onState(this.status());
  }

  async handle(req, res) {
    const ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    if (!isLocal(ip)) { res.writeHead(403); res.end(); return; }
    const m = /^\/mcp\/(\d{6})\/?$/.exec(req.url.split('?')[0]);
    if (!m || m[1] !== this.code) { res.writeHead(401); res.end('Wrong code: use the one on the TV.'); return; }
    if (req.method === 'DELETE') { this.sessions.delete(req.headers['mcp-session-id']); res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405, { Allow: 'POST, DELETE' }); res.end(); return; }
    const body = await new Promise((r) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 8e6) req.destroy(); }); req.on('end', () => r(b)); });
    let msg;
    try { msg = JSON.parse(body); } catch { res.writeHead(400); res.end(); return; }
    const batch = Array.isArray(msg) ? msg : [msg];
    let sid = req.headers['mcp-session-id'];
    const out = [];
    for (const m1 of batch) {
      if (m1.method === 'initialize') {
        const client = (m1.params && m1.params.clientInfo && m1.params.clientInfo.name) || 'An AI app';
        const ok = await this.confirm('Allow AI to connect?', `${client} on ${ip} wants to control Wolf TV (${this.levelName()}).`);
        if (!ok) { out.push(rpcError(m1.id, -32001, 'Refused on the TV')); continue; }
        sid = crypto.randomUUID();
        this.sessions.set(sid, { client, ip, since: Date.now() });
        this.onState(this.status());
        const want = m1.params && m1.params.protocolVersion;
        out.push({ jsonrpc: '2.0', id: m1.id, result: {
          protocolVersion: VERSIONS.includes(want) ? want : VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'wolf-tv', version: '1.0.0' },
          instructions: 'Wolf TV is a PS5-style console launcher on a Bazzite Linux PC connected to a TV. Use the tools to read logs and errors, check the system, take screenshots and fix problems. Source code: the git checkout in the source folder (see system_status).',
        } });
        continue;
      }
      if (!sid || !this.sessions.has(sid)) { out.push(rpcError(m1.id, -32002, 'Not connected: initialize first')); continue; }
      if (m1.id === undefined) continue;   // notifications
      if (m1.method === 'ping') out.push({ jsonrpc: '2.0', id: m1.id, result: {} });
      else if (m1.method === 'tools/list') out.push({ jsonrpc: '2.0', id: m1.id, result: { tools: this.tools().map(({ run, write, ...t }) => t) } });
      else if (m1.method === 'tools/call') out.push({ jsonrpc: '2.0', id: m1.id, result: await this.call(m1.params || {}, this.sessions.get(sid)) });
      else out.push(rpcError(m1.id, -32601, 'Method not found'));
    }
    const headers = { 'Content-Type': 'application/json' };
    if (sid) headers['Mcp-Session-Id'] = sid;
    if (!out.length) { res.writeHead(202, headers); res.end(); return; }
    res.writeHead(200, headers);
    res.end(JSON.stringify(Array.isArray(msg) ? out : out[0]));
  }

  levelName() { return { read: 'read only', full: 'full access', unlimited: 'unlimited access' }[this.level]; }

  async call({ name, arguments: args = {} }, session = null) {
    const ai = aiKind(session && session.client);
    this.onActivity({ phase: 'start', ai, client: session ? session.client : 'AI', tool: name, label: LABELS[name] || 'Working' });
    try { return await this._call({ name, arguments: args }); }
    finally { this.onActivity({ phase: 'end', ai, client: session ? session.client : 'AI', tool: name }); }
  }

  async _call({ name, arguments: args = {} }) {
    const tool = this.tools().find((t) => t.name === name);
    if (!tool) return textResult(`Unknown tool ${name}`, true);
    if (tool.write && this.level === 'read') return textResult('Wolf TV is in "Read only": change the access level on the TV to allow this.', true);
    const entry = { id: crypto.randomBytes(4).toString('hex'), t: Date.now(), tool: name, args: shorten(args), ok: false, summary: '' };
    this.history.push(entry);
    if (this.history.length > 300) this.history.shift();
    try {
      const r = await tool.run(args, entry);
      entry.ok = !r.isError;
      entry.summary = (r.content && r.content[0] && r.content[0].text || '').slice(0, 200);
      return r;
    } catch (e) {
      entry.summary = e.message;
      return textResult(e.message, true);
    } finally {
      this.onState(this.status());
    }
  }

  async gate(title, detail, risky) {
    if (!risky || this.level === 'unlimited') return true;
    return this.confirm(title, detail);
  }

  allowedPath(p, write) {
    const full = path.resolve(String(p || '').replace(/^~(?=$|\/)/, os.homedir()));
    if (this.level === 'unlimited' || !write) return full;
    const roots = [this.ctx.sourceDir, this.ctx.dataDir].filter(Boolean).map((r) => path.resolve(r));
    if (!roots.some((r) => full === r || full.startsWith(r + path.sep))) throw new Error(`With "Full access" the AI can only change files in ${roots.join(' or ')}`);
    return full;
  }

  exec(command, timeoutS = 60) {
    return new Promise((resolve) => {
      const c = process.platform === 'win32'
        ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(`[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${command}`, 'utf16le').toString('base64')], { windowsHide: true, env: process.env })
        : spawn('bash', ['-lc', command], { detached: true, env: process.env });
      this.children.add(c);
      let out = '';
      const add = (d) => { out += d; if (out.length > 200000) out = out.slice(-200000); };
      c.stdout.on('data', add); c.stderr.on('data', add);
      const timer = setTimeout(() => {
        if (process.platform === 'win32') execFile('taskkill.exe', ['/PID', String(c.pid), '/T', '/F'], () => {});
        else try { process.kill(-c.pid, 'SIGKILL'); } catch {}
      }, Math.min(600, timeoutS) * 1000);
      c.on('close', (code) => { clearTimeout(timer); this.children.delete(c); resolve({ code, out }); });
      c.on('error', (e) => { clearTimeout(timer); this.children.delete(c); resolve({ code: -1, out: e.message }); });
    });
  }

  tools() {
    const ctx = this.ctx;
    const S = (props = {}, required = []) => ({ type: 'object', properties: props, required });
    return [
      { name: 'system_status', description: 'Wolf TV and PC state: CPU, RAM, network, controllers and batteries, camera, the game running, versions and folders.', inputSchema: S(),
        run: async () => textResult(JSON.stringify(await ctx.getStatus(), null, 2)) },
      { name: 'get_logs', description: 'Recent log lines from Wolf TV (launcher, system helper, interface).', inputSchema: S({ lines: { type: 'number' }, level: { type: 'string', enum: ['all', 'warn', 'error'] } }),
        run: async ({ lines = 150, level = 'all' }) => textResult(ctx.sys.logs.filter((l) => level === 'all' || l.level === level || (level === 'warn' && l.level === 'error')).slice(-lines).map(fmtLog).join('\n') || '(no logs)') },
      { name: 'get_errors', description: 'Recent errors only.', inputSchema: S(),
        run: async () => textResult(ctx.sys.errors.slice(-60).map(fmtLog).join('\n') || 'No errors.') },
      { name: 'screenshot', description: 'A picture of what the TV shows now (the whole screen if the desktop allows it, otherwise the Wolf TV window).', inputSchema: S(),
        run: async () => {
          const shot = await screenshot(ctx.getWin());
          return shot ? { content: [{ type: 'image', data: shot.toString('base64'), mimeType: 'image/png' }] } : textResult('Could not take a screenshot.', true);
        } },
      { name: 'list_files', description: 'List a folder.', inputSchema: S({ path: { type: 'string' } }, ['path']),
        run: async ({ path: p }) => {
          const full = this.allowedPath(p, false);
          return textResult(fs.readdirSync(full, { withFileTypes: true }).map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).join('\n'));
        } },
      { name: 'read_file', description: 'Read a text file (up to 400 KB).', inputSchema: S({ path: { type: 'string' } }, ['path']),
        run: async ({ path: p }) => {
          const full = this.allowedPath(p, false);
          const st = fs.statSync(full);
          if (st.size > 400 * 1024) return textResult('File too big to read whole: use run_command with head/tail.', true);
          return textResult(fs.readFileSync(full, 'utf8'));
        } },
      { name: 'write_file', write: true, description: 'Write a text file (the old content is kept, so it can be undone from the TV).', inputSchema: S({ path: { type: 'string' }, content: { type: 'string' } }, ['path', 'content']),
        run: async ({ path: p, content }, entry) => {
          const full = this.allowedPath(p, true);
          const existed = fs.existsSync(full);
          const before = existed ? fs.readFileSync(full, 'utf8') : null;
          fs.mkdirSync(path.dirname(full), { recursive: true });
          fs.writeFileSync(full, String(content));
          entry.undo = { type: 'file', path: full, before };
          return textResult(`Wrote ${full} (${Buffer.byteLength(String(content))} bytes).`);
        } },
      { name: 'run_command', write: true, description: `Run a shell command on the PC (${process.platform === 'win32' ? 'Windows PowerShell' : 'bash'}). Deleting, installing and restarting are confirmed on the TV first, unless the access level is Unlimited.`, inputSchema: S({ command: { type: 'string' }, timeout_seconds: { type: 'number' } }, ['command']),
        run: async ({ command, timeout_seconds = 60 }) => {
          const risky = (process.platform === 'win32' ? RISKY_WIN : RISKY).test(command);
          if (!(await this.gate('AI wants to run a command', command, risky))) return textResult('Refused on the TV.', true);
          const r = await this.exec(command, timeout_seconds);
          return textResult(`exit ${r.code}\n${r.out}`, r.code !== 0);
        } },
      { name: 'restart_service', write: true, description: 'Restart part of Wolf TV: "launcher" (the whole app), "helper" (system helper), "sound" (PipeWire), "presence" (Discord status).', inputSchema: S({ name: { type: 'string', enum: ['launcher', 'helper', 'sound', 'presence'] } }, ['name']),
        run: async ({ name }) => {
          if (!(await this.gate('AI wants to restart', name, true))) return textResult('Refused on the TV.', true);
          await ctx.restart(name);
          return textResult(`Restarted ${name}.`);
        } },
      { name: 'tv_command', write: true, description: 'Run an adb command against the Google TV (e.g. "connect 192.168.1.50:5555", "shell dumpsys activity top", "shell screencap -p /sdcard/s.png", "install app.apk"). Needs adb and the TV\'s network debugging on.', inputSchema: S({ args: { type: 'string' } }, ['args']),
        run: async ({ args: a }) => {
          const risky = /\b(install|uninstall|reboot|rm)\b/.test(a);
          if (!(await this.gate('AI wants to control the Google TV', `adb ${a}`, risky))) return textResult('Refused on the TV.', true);
          const r = await this.exec(`adb ${a}`, 60);
          return textResult(`exit ${r.code}\n${r.out}`, r.code !== 0);
        } },
      { name: 'tv_screenshot', description: 'A picture of what the Google TV shows (adb).', inputSchema: S(),
        run: async () => {
          const r = await new Promise((res) => execFile('adb', ['exec-out', 'screencap', '-p'], { encoding: 'buffer', maxBuffer: 30e6, timeout: 20000 }, (e, so) => res(e ? null : so)));
          return r && r.length ? { content: [{ type: 'image', data: r.toString('base64'), mimeType: 'image/png' }] } : textResult('No Google TV connected (adb connect <ip>:5555 first).', true);
        } },
      { name: 'get_history', description: 'What the AI has done this session.', inputSchema: S(),
        run: async () => textResult(this.history.map((h) => `${new Date(h.t).toLocaleTimeString()} ${h.ok ? 'ok ' : 'ERR'} ${h.tool} ${JSON.stringify(h.args)}${h.undo ? ' [can undo]' : ''}`).join('\n') || '(nothing yet)') },
    ];
  }

  /** From the TV: undo a file change. */
  undo(id) {
    const h = this.history.find((x) => x.id === id);
    if (!h || !h.undo) return false;
    const u = h.undo;
    if (u.before === null) fs.rmSync(u.path, { force: true });
    else fs.writeFileSync(u.path, u.before);
    h.undo = null;
    h.summary += ' (undone)';
    this.onState(this.status());
    return true;
  }
}

async function screenshot(win) {
  // Whole screen: KDE's Spectacle in the background; otherwise the Wolf TV window.
  const tmp = path.join(os.tmpdir(), `wolf-shot-${Date.now()}.png`);
  if (process.platform === 'win32') {
    // Windows: the whole screen (games included) through Electron's screen capture.
    try {
      const { desktopCapturer, screen } = require('electron');
      const size = screen.getPrimaryDisplay().size;
      const src = (await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: size.width, height: size.height } }))[0];
      if (src && !src.thumbnail.isEmpty()) return src.thumbnail.toPNG();
    } catch {}
    if (win && !win.isDestroyed()) return (await win.webContents.capturePage()).toPNG();
    return null;
  }
  const ok = await new Promise((r) => execFile('spectacle', ['-b', '-n', '-f', '-o', tmp], { timeout: 15000 }, (e) => r(!e && fs.existsSync(tmp))));
  if (ok) { const b = fs.readFileSync(tmp); fs.rm(tmp, () => {}); return b; }
  if (win && !win.isDestroyed()) return (await win.webContents.capturePage()).toPNG();
  return null;
}

/** Which AI it is, from the app's name (for its colour and icon on the TV). */
function aiKind(client = '') {
  const c = String(client).toLowerCase();
  if (/claude|anthropic/.test(c)) return 'claude';
  if (/openai|chatgpt|codex|gpt/.test(c)) return 'openai';
  if (/gemini|google/.test(c)) return 'gemini';
  if (/copilot|github/.test(c)) return 'copilot';
  if (/cursor/.test(c)) return 'cursor';
  return 'other';
}
const LABELS = {
  system_status: 'Checking the system', get_logs: 'Reading the logs', get_errors: 'Looking at the errors', screenshot: 'Looking at the screen',
  list_files: 'Looking through files', read_file: 'Reading a file', write_file: 'Editing a file', run_command: 'Running a command',
  restart_service: 'Restarting a service', tv_command: 'Working on the Google TV', tv_screenshot: 'Looking at the Google TV', get_history: 'Checking its history',
};

function rpcError(id, code, message) { return { jsonrpc: '2.0', id, error: { code, message } }; }
function textResult(text, isError = false) { return { content: [{ type: 'text', text: String(text) }], isError }; }
function fmtLog(l) { return `${new Date(l.t).toISOString().slice(11, 19)} ${l.level.toUpperCase().padEnd(5)} [${l.source}] ${l.text}`; }
function shorten(a) { const s = JSON.stringify(a); return s.length > 300 ? JSON.parse(JSON.stringify(a, (k, v) => (typeof v === 'string' && v.length > 120 ? `${v.slice(0, 120)}…` : v))) : a; }

module.exports = { McpServer, PORT, RISKY, aiKind };
