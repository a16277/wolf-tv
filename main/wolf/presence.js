// Wolf TV: Discord Rich Presence ("Using Wolf TV · Playing Roblox").
//
// Uses Discord's own local IPC socket, the official way games show what you're
// playing. It only shows while the Discord app is open on this PC; nothing is
// sent anywhere else. It needs the Application ID of a Discord app called
// "Wolf TV" (discord.com/developers › New Application › copy the Application ID),
// pasted in Wolf TV › Customize › Discord.

const net = require('net');
const path = require('path');
const fs = require('fs');

function socketPaths() {
  // Windows: a named pipe (it can't be checked beforehand: connecting fails while Discord is closed).
  if (process.platform === 'win32') return ['\\\\?\\pipe\\discord-ipc-0'];
  const base = process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid ? process.getuid() : 1000}`;
  const dirs = [base, path.join(base, 'app/com.discordapp.Discord'), path.join(base, 'app/dev.vencord.Vesktop'), path.join(base, 'snap.discord'), '/tmp'];
  const out = [];
  for (const d of dirs) for (let i = 0; i < 10; i++) out.push(path.join(d, `discord-ipc-${i}`));
  return out.filter((p) => { try { return fs.statSync(p).isSocket(); } catch { return false; } });
}

function frame(op, obj) {
  const json = Buffer.from(JSON.stringify(obj));
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(json.length, 4);
  return Buffer.concat([head, json]);
}

class Presence {
  constructor() {
    this.clientId = '';
    this.sock = null;
    this.ready = false;
    this.activity = null;
    this.timer = setInterval(() => this.ensure(), 15000);
  }

  setClientId(id) {
    id = String(id || '').trim();
    if (id === this.clientId) return;
    this.clientId = id;
    this.close();
    this.ensure();
  }

  status() {
    return { configured: !!this.clientId, connected: this.ready, activity: this.activity };
  }

  close() {
    this.ready = false;
    if (this.sock) try { this.sock.destroy(); } catch {}
    this.sock = null;
  }

  ensure() {
    if (!this.clientId || this.sock) return;
    const paths = socketPaths();
    if (!paths.length) return;   // Discord isn't open: show nothing
    const s = net.createConnection(paths[0]);
    this.sock = s;
    let buf = Buffer.alloc(0);
    s.on('connect', () => s.write(frame(0, { v: 1, client_id: this.clientId })));
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 8) {
        const len = buf.readInt32LE(4);
        if (buf.length < 8 + len) break;
        let msg = null;
        try { msg = JSON.parse(buf.toString('utf8', 8, 8 + len)); } catch {}
        buf = buf.subarray(8 + len);
        if (msg && msg.evt === 'READY') { this.ready = true; this.push(); }
      }
    });
    const drop = () => { if (this.sock === s) { this.sock = null; this.ready = false; } };
    s.on('error', drop);
    s.on('close', drop);
  }

  /** what: null (home screen) or { name, kind: 'game'|'app', since } */
  set(what) {
    this.activity = what || null;
    this.push();
  }

  push() {
    if (!this.ready || !this.sock) return;
    const a = this.activity;
    const activity = a
      ? { details: a.kind === 'app' ? `Using ${a.name}` : `Playing ${a.name}`, state: 'on Wolf TV', timestamps: { start: Math.floor((a.since || Date.now()) / 1000) }, assets: { large_image: 'wolf', large_text: 'Wolf TV' } }
      : { details: 'On the home screen', state: 'Using Wolf TV', assets: { large_image: 'wolf', large_text: 'Wolf TV' } };
    try {
      this.sock.write(frame(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce: String(Date.now()) }));
    } catch {}
  }
}

module.exports = { Presence, socketPaths };
