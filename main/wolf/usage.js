// Wolf TV: what you play and use, kept only on this PC (wolf-usage.json in the
// launcher's data folder). Feeds the weekly play-time report, the Year in Review
// (Wrapped), Discord's "Playing …" and brings Wolf TV back when a game closes.
//
// A session starts when the launcher starts a game (or an app from Apps) and
// ends when its process is gone: a Flatpak (flatpak ps), a Steam game (its
// AppId in a process command line) or anything the game monitor reports.

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

class Usage {
  constructor({ file, onChange, onAlive }) {
    this.file = file;
    this.onChange = onChange || (() => {});
    this.onAlive = onAlive || (() => {});
    this.data = { sessions: [], controllers: {} };
    try { Object.assign(this.data, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch {}
    this.active = new Map();   // id -> { id, name, kind, profile, start, match, seenAt }
    this.monitorIds = new Set();
    this.timer = setInterval(() => this.poll(), process.platform === 'win32' ? 5000 : 2500);   // (Windows: tasklist costs more)
    this.saveT = null;
  }

  save() {
    clearTimeout(this.saveT);
    this.saveT = setTimeout(() => {
      try {
        fs.mkdirSync(path.dirname(this.file), { recursive: true });
        fs.writeFileSync(this.file, JSON.stringify(this.data));
      } catch (e) { console.warn('[usage] save failed', e.message); }
    }, 1000);
  }

  /** game: a library entry (or an app { id, name, flatpakId }) */
  start(game, { profile = 'default', kind = 'game', controller = null } = {}) {
    if (!game || this.active.has(game.id)) return;
    const match = {};
    if (game.flatpakId) match.flatpak = game.flatpakId;
    const fl = game.launch && /flatpak$/.test(game.launch.target || '') && /run\s+([\w.-]+)/.exec(game.launch.args || '');
    if (fl) match.flatpak = fl[1];
    if (game.source === 'steam' && game.appid) match.steam = String(game.appid);
    else if (game.launch && game.launch.appid) match.steam = String(game.launch.appid);
    if (game.launch && game.launch.type === 'exe' && !match.flatpak) match.exe = path.basename(game.launch.target || '');
    this.active.set(game.id, { id: game.id, name: game.name, kind, profile, start: Date.now(), match, seenAt: Date.now(), system: game.system || null, controller });
    if (controller) this.data.controllers[controller] = (this.data.controllers[controller] || 0) + 1;
    this.onChange(this.current());
  }

  current() {
    const list = [...this.active.values()].sort((a, b) => b.start - a.start);
    return list[0] || null;
  }

  /** The game monitor's list of running games (main.js 'game:running'). */
  setMonitorList(list) {
    this.monitorIds = new Set((list || []).map((g) => g.id || g));
  }

  async running() {
    if (process.platform === 'win32') {
      // Windows: the process names (the launcher's own game monitor covers Steam / Epic games).
      const names = await require('./win').processNames();
      return { flatpak: new Set(), cmdlines: [...names] };
    }
    const out = { flatpak: new Set(), cmdlines: [] };
    await new Promise((res) => execFile('flatpak', ['ps', '--columns=application'], (e, so) => {
      String(so || '').split('\n').forEach((l) => l.trim() && out.flatpak.add(l.trim()));
      res();
    }));
    try {
      for (const pid of fs.readdirSync('/proc')) {
        if (!/^\d+$/.test(pid)) continue;
        try { out.cmdlines.push(fs.readFileSync(`/proc/${pid}/cmdline`, 'latin1').replace(/\0/g, ' ')); } catch {}
      }
    } catch {}
    return out;
  }

  async poll() {
    if (!this.active.size) return;
    const r = await this.running();
    const now = Date.now();
    for (const s of [...this.active.values()]) {
      const m = s.match;
      const alive = this.monitorIds.has(s.id)
        || (m.flatpak && r.flatpak.has(m.flatpak))
        || (m.steam && r.cmdlines.some((c) => c.includes(`AppId=${m.steam}`) || c.includes(`steam_appid=${m.steam}`)))
        || (m.exe && r.cmdlines.some((c) => c.includes(process.platform === 'win32' ? m.exe.toLowerCase() : m.exe)));
      if (alive && s.seenAt === s.start) this.onAlive(s.id);   // its window is up: the launch screen can go
      if (alive) s.seenAt = now;
      // Give a game 40 s to show up (Steam / emulators take a while), then 10 s of grace.
      const grace = s.seenAt === s.start ? 40000 : 10000;
      if (now - s.seenAt > grace) this.end(s.id);
    }
  }

  end(id) {
    const s = this.active.get(id);
    if (!s) return;
    this.active.delete(id);
    const end = s.seenAt > s.start ? s.seenAt : Date.now();
    if (end - s.start > 20000) {   // (not a launch that failed straight away)
      this.data.sessions.push({ id: s.id, name: s.name, kind: s.kind, profile: s.profile, start: s.start, end, system: s.system, controller: s.controller });
      this.save();
    }
    this.onChange(this.current(), { ended: s });
  }

  /** How to close the current one (Quick Settings › Close game). */
  killCurrent() {
    const s = this.current();
    if (!s) return false;
    if (process.platform === 'win32') {
      if (s.match.exe) require('./win').killImage(s.match.exe);
      else if (s.match.pid) require('./win').killPid(s.match.pid);
      return !!(s.match.exe || s.match.pid);
    }
    if (s.match.flatpak) execFile('flatpak', ['kill', s.match.flatpak], () => {});
    else if (s.match.steam) execFile('pkill', ['-f', `AppId=${s.match.steam}`], () => {});
    else if (s.match.exe) execFile('pkill', ['-f', s.match.exe], () => {});
    return true;
  }

  sessions({ profile = null, from = 0, to = Infinity } = {}) {
    return this.data.sessions.filter((s) => (!profile || s.profile === profile) && s.end > from && s.start < to);
  }
}

module.exports = { Usage };
