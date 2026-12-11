// Linux (Bazzite) only: games installed as apps (Flatpak, Sober for Roblox,
// Heroic/Lutris shortcuts, anything with a .desktop file in the "Game"
// category). They join the library like any other game; Windows never calls this.

const fs = require('fs');
const path = require('path');
const os = require('os');
const { hashId, tidyName } = require('./scanner');

const HOME = os.homedir();
const DIRS = [
  path.join(HOME, '.local/share/applications'),
  path.join(HOME, '.local/share/flatpak/exports/share/applications'),
  '/var/lib/flatpak/exports/share/applications',
  '/usr/share/applications',
];
// Launchers, stores and emulators themselves aren't games: their games are listed on their own.
const SKIP = /^(steam|com\.valvesoftware\.Steam|com\.heroicgameslauncher\.hgl|net\.lutris\.Lutris|org\.DolphinEmu\.dolphin-emu|net\.pcsx2\.PCSX2|org\.libretro\.RetroArch|io\.github\.ryubing\.Ryujinx|.*bottles.*|.*protonup.*|.*gamescope.*|.*steamtinkerlaunch.*)$/i;

function parseDesktop(text) {
  const out = {};
  let inMain = false;
  for (const line of text.split('\n')) {
    if (/^\[.*\]$/.test(line.trim())) { inMain = line.trim() === '[Desktop Entry]'; continue; }
    if (!inMain) continue;
    const m = /^([A-Za-z0-9-]+)=(.*)$/.exec(line);
    if (m && !(m[1] in out)) out[m[1]] = m[2].trim();
  }
  return out;
}

function iconPath(name) {
  if (!name) return null;
  if (path.isAbsolute(name) && fs.existsSync(name)) return name;
  const roots = [
    path.join(HOME, '.local/share/flatpak/exports/share/icons/hicolor'),
    '/var/lib/flatpak/exports/share/icons/hicolor',
    path.join(HOME, '.local/share/icons/hicolor'),
    '/usr/share/icons/hicolor',
  ];
  for (const r of roots) {
    for (const size of ['512x512', '256x256', '128x128', 'scalable']) {
      for (const ext of ['png', 'svg']) {
        const f = path.join(r, size, 'apps', `${name}.${ext}`);
        if (fs.existsSync(f)) return f;
      }
    }
  }
  return null;
}

/** Exec=flatpak run org.vinegarhq.Sober %u -> { target: '/usr/bin/flatpak', args: 'run org.vinegarhq.Sober' } */
function execLine(exec) {
  const clean = String(exec || '').replace(/\s%[fFuUdDnNickvm]/g, '').replace(/%%/g, '%').trim();
  const m = /^("([^"]+)"|(\S+))\s*(.*)$/.exec(clean);
  if (!m) return null;
  let target = m[2] || m[3];
  if (!path.isAbsolute(target)) {
    for (const dir of (process.env.PATH || '/usr/bin:/bin').split(':')) {
      const f = path.join(dir, target);
      if (fs.existsSync(f)) { target = f; break; }
    }
  }
  return { target, args: m[4] || '' };
}

function scanLinuxApps(settings = {}) {
  if (process.platform !== 'linux') return { found: false, games: [] };
  const seen = new Set();
  // Wii / GameCube / PS2 discs (main/wolf/roms.js): in the carousel as normal games.
  const games = require('./wolf/roms').scanRoms(settings.wolfRomFolders || []);
  for (const dir of DIRS) {
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.desktop')); } catch { continue; }
    for (const file of files) {
      const id = file.replace(/\.desktop$/, '');
      if (seen.has(id) || SKIP.test(id)) continue;
      let d;
      try { d = parseDesktop(fs.readFileSync(path.join(dir, file), 'utf8')); } catch { continue; }
      if (d.Type !== 'Application' || d.NoDisplay === 'true' || d.Hidden === 'true') continue;
      const cats = (d.Categories || '').split(';');
      // Games, and (Wolf TV) watch-and-listen apps, which go to the library's Media tab.
      const media = !cats.includes('Game') && cats.some((c) => /^(AudioVideo|Video|Audio|Player|TV|Music)$/.test(c));
      if ((!cats.includes('Game') && !media) || cats.includes('Emulator')) continue;
      const ex = execLine(d.Exec);
      if (!ex || !fs.existsSync(ex.target)) continue;
      seen.add(id);
      games.push({
        id: hashId('linux', id),
        name: tidyName(d.Name || id),
        source: 'linux',
        category: media ? 'media' : 'game',
        desktopId: id,
        icon: iconPath(d.Icon),
        installDir: null,
        exe: null,
        launch: { type: 'exe', target: ex.target, args: ex.args, cwd: HOME },
      });
    }
  }
  return { found: games.length > 0, games };
}

/** Steam on Linux: native install or the Flatpak. */
function linuxSteamPaths() {
  return [
    path.join(HOME, '.local/share/Steam'),
    path.join(HOME, '.steam/steam'),
    path.join(HOME, '.var/app/com.valvesoftware.Steam/.local/share/Steam'),
  ];
}

module.exports = { scanLinuxApps, linuxSteamPaths, parseDesktop, execLine };

/** Apps that aren't games (for Wolf TV's Apps grid): video, music, chat, browsers, stores… */
function scanApps() {
  if (process.platform !== 'linux') return [];
  const out = [];
  const seen = new Set();
  const WANT = /^(AudioVideo|Video|Audio|Player|InstantMessaging|Chat|WebBrowser|PackageManager|Photography|TV)$/;
  const SKIP_APPS = /(wolf-tv|org\.kde\.(konsole|dolphin|kinfocenter|systemsettings|plasma)|nvidia|terminal|htop|yakuake|kwalletmanager)/i;
  for (const dir of DIRS) {
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.desktop')); } catch { continue; }
    for (const file of files) {
      const id = file.replace(/\.desktop$/, '');
      if (seen.has(id) || SKIP_APPS.test(id)) continue;
      let d;
      try { d = parseDesktop(fs.readFileSync(path.join(dir, file), 'utf8')); } catch { continue; }
      if (d.Type !== 'Application' || d.NoDisplay === 'true' || d.Hidden === 'true') continue;
      const cats = (d.Categories || '').split(';');
      if (cats.includes('Game') || cats.includes('Emulator') || !cats.some((c) => WANT.test(c))) continue;
      const ex = execLine(d.Exec);
      if (!ex || !fs.existsSync(ex.target)) continue;
      seen.add(id);
      const fl = /run\s+(?:--\S+\s+)*([\w.-]+)/.exec(ex.args);
      out.push({ id: `app-${id}`, desktopId: id, name: d.Name || id, icon: iconPath(d.Icon), launch: ex, flatpakId: /flatpak$/.test(ex.target) && fl ? fl[1] : null });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

module.exports.scanApps = scanApps;
