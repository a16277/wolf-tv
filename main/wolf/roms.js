// Wolf TV: Wii / GameCube (Dolphin) and PS2 (PCSX2) games as normal games.
//
// Your own disc copies go in ~/Games/Wii, ~/Games/GameCube and ~/Games/PS2 (or
// any folder added in Customize). Each one joins the library with its real
// title; starting it opens the game straight away in full screen, with no
// emulator window or menu, and closing it brings Wolf TV back.
// The emulators are set up here, once, so nothing has to be configured by hand.

const fs = require('fs');
const os = require('os');
const path = require('path');

const HOME = os.homedir();
const DOLPHIN_ID = 'org.DolphinEmu.dolphin-emu';
const PCSX2_ID = 'net.pcsx2.PCSX2';
const WIN = process.platform === 'win32';
// Windows: install/windows/setup.ps1 puts Dolphin in %LOCALAPPDATA%\WolfTV\Dolphin in portable
// mode (its settings in User\Config next to it); PCSX2 comes from winget and keeps its
// settings in Documents\PCSX2.
const LOCAL = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
const DOCS = path.join(HOME, 'Documents');
const WIN_DOLPHIN_DIR = path.join(LOCAL, 'WolfTV', 'Dolphin');
const DOLPHIN_CFG = WIN ? path.join(WIN_DOLPHIN_DIR, 'User', 'Config') : path.join(HOME, '.var/app', DOLPHIN_ID, 'config/dolphin-emu');
const PCSX2_HOME = WIN ? path.join(DOCS, 'PCSX2') : path.join(HOME, '.var/app', PCSX2_ID, 'config/PCSX2');
const PCSX2_CFG = path.join(PCSX2_HOME, 'inis');
const FLATPAK = fs.existsSync('/usr/bin/flatpak') ? '/usr/bin/flatpak' : 'flatpak';

function winDolphin() { return path.join(WIN_DOLPHIN_DIR, 'Dolphin.exe'); }
function winPcsx2() {
  const pf = [process.env.ProgramFiles || 'C:\\Program Files', LOCAL + '\\Programs'];
  for (const base of pf) for (const exe of ['PCSX2\\pcsx2-qt.exe', 'PCSX2\\pcsx2-qtx64.exe', 'PCSX2\\pcsx2.exe']) {
    const f = path.join(base, exe);
    if (fs.existsSync(f)) return f;
  }
  return path.join(process.env.ProgramFiles || 'C:\\Program Files', 'PCSX2', 'pcsx2-qt.exe');
}

const DEFAULT_FOLDERS = [
  { dir: path.join(HOME, 'Games/Wii'), system: 'wii' },
  { dir: path.join(HOME, 'Games/GameCube'), system: 'gc' },
  { dir: path.join(HOME, 'Games/PS2'), system: 'ps2' },
];
const EXT = { wii: /\.(iso|rvz|wbfs|gcz|ciso|wia)$/i, gc: /\.(iso|rvz|gcm|gcz|ciso)$/i, ps2: /\.(iso|chd|cso|zso|bin)$/i };
// PS2 games that use the EyeToy camera (the webcam is set up as one for these).
const EYETOY = /eyetoy|eye toy|sega superstars|eyetoy play|antigrav|kinetic|operation spy|monkey mania|groove|chat/i;

function readHeader(file, offset, length) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const b = Buffer.alloc(length);
    fs.readSync(fd, b, 0, length, offset);
    return b;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch {}
  }
}

/** The disc's own id and title (Wii / GameCube .iso and .wbfs keep them in plain text). */
function nintendoInfo(file) {
  let base = 0;
  if (/\.wbfs$/i.test(file)) base = 0x200;
  else if (!/\.(iso|gcm)$/i.test(file)) return null;   // (compressed formats: use the file name)
  const h = readHeader(file, base, 0x60);
  if (!h) return null;
  const wii = h.readUInt32BE(0x18) === 0x5d1c9ea3, gc = h.readUInt32BE(0x1c) === 0xc2339f3d;
  if (!wii && !gc) return null;
  const id = h.toString('latin1', 0, 6).replace(/[^A-Z0-9]/g, '');
  const title = h.toString('latin1', 0x20, 0x60).replace(/\0.*$/s, '').trim();
  return { id, title, system: wii ? 'wii' : 'gc' };
}

function tidy(name) {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_.]+/g, ' ')
    .replace(/\s*[\[(][^\])]*[\])]/g, '')   // (USA) [SLUS-12345] (Disc 1)…
    .replace(/\s+/g, ' ')
    .trim();
}
function titleCase(s) {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function walk(dir, depth = 0, out = []) {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && depth < 2) walk(full, depth + 1, out);
    else if (e.isFile()) out.push(full);
  }
  return out;
}

function hashId(s) {
  return require('crypto').createHash('sha1').update(s).digest('hex').slice(0, 12);
}

function scanRoms(extraFolders = []) {
  const folders = [...DEFAULT_FOLDERS, ...extraFolders];
  const games = [];
  const seen = new Set();
  for (const { dir, system } of folders) {
    for (const file of walk(dir)) {
      if (!EXT[system] || !EXT[system].test(file) || seen.has(file)) continue;
      // A .bin that belongs to a .cue is opened through the .cue (PCSX2 takes either).
      if (/\.bin$/i.test(file) && fs.existsSync(file.replace(/\.bin$/i, '.cue'))) continue;
      seen.add(file);
      const info = system !== 'ps2' ? nintendoInfo(file) : null;
      const sys = info ? info.system : system;
      const name = titleCase(info && info.title ? info.title : tidy(path.basename(file)));
      const ps2 = sys === 'ps2';
      games.push({
        id: `linux-rom-${hashId(file)}`,
        name,
        source: 'linux',
        system: sys,
        discId: info ? info.id : null,
        romFile: file,
        eyetoy: ps2 && EYETOY.test(name),
        installDir: null,
        exe: null,
        // Straight into the game, full screen, no emulator UI; the emulator quits when the game stops.
        launch: WIN
          ? (ps2
            ? { type: 'exe', target: winPcsx2(), args: `-batch -nogui -fullscreen -- "${file}"`, cwd: HOME }
            : { type: 'exe', target: winDolphin(), args: `-b -e "${file}"`, cwd: WIN_DOLPHIN_DIR })
          : ps2
          ? { type: 'exe', target: FLATPAK, args: `run ${PCSX2_ID} -batch -nogui -fullscreen -- "${file}"`, cwd: HOME }
          : { type: 'exe', target: FLATPAK, args: `run ${DOLPHIN_ID} -b -e "${file}"`, cwd: HOME },
        flatpakId: WIN ? undefined : ps2 ? PCSX2_ID : DOLPHIN_ID,
      });
    }
  }
  return games;
}

/* ------------------------------------------------------------ ini files */

function readIni(file) {
  const out = {};
  let sec = '';
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch {}
  for (const line of text.split(/\r?\n/)) {
    const s = /^\s*\[(.+)\]\s*$/.exec(line);
    if (s) { sec = s[1]; out[sec] = out[sec] || {}; continue; }
    const kv = /^\s*([^=;#]+?)\s*=\s*(.*)$/.exec(line);
    if (kv && sec) out[sec][kv[1]] = kv[2];
  }
  return out;
}
function writeIni(file, data) {
  const lines = [];
  for (const [sec, kv] of Object.entries(data)) {
    lines.push(`[${sec}]`);
    for (const [k, v] of Object.entries(kv)) lines.push(`${k} = ${v}`);
    lines.push('');
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n'));
}
/** Set only the keys given; everything else in the file stays as it was. */
function patchIni(file, patch) {
  const data = readIni(file);
  for (const [sec, kv] of Object.entries(patch)) data[sec] = { ...(data[sec] || {}), ...kv };
  writeIni(file, data);
}

/* --------------------------------------------------------- Dolphin setup */

const DSU_CAMERA_PORT = 26761;   // Wolf TV's camera controllers
const DSU_JOYCON_PORT = 26760;   // joycond-cemuhook (Joy-Cons / Pro Controller motion)

/**
 * players: up to 4 of 'wiimote' (a real Wii Remote, with the sensor bar),
 * 'joycon' / 'pro' (motion from joycond-cemuhook), 'camera' (Wolf TV's camera), or null.
 */
function configureDolphin(players = ['wiimote']) {
  if (WIN) try { fs.mkdirSync(WIN_DOLPHIN_DIR, { recursive: true }); fs.writeFileSync(path.join(WIN_DOLPHIN_DIR, 'portable.txt'), ''); } catch {}
  patchIni(path.join(DOLPHIN_CFG, 'Dolphin.ini'), {
    Display: { Fullscreen: 'True', RenderToMain: 'False' },
    Interface: { ConfirmStop: 'False', UsePanicHandlers: 'False', ShowActiveTitle: 'False', OnScreenDisplayMessages: 'False' },
    Core: { WiimoteContinuousScanning: 'True', WiimoteEnableSpeaker: 'True', WiiKeyboard: 'False' },
    Analytics: { PermissionAsked: 'True', Enabled: 'False' },
    General: { ShowFrameCount: 'False' },
  });
  // DSU servers Dolphin listens to (Settings › Controllers › Alternate Input Sources).
  patchIni(path.join(DOLPHIN_CFG, 'DSUClient.ini'), {
    Server: { Enabled: 'True', Entries: `Wolf Camera:127.0.0.1:${DSU_CAMERA_PORT};Joy-Con:127.0.0.1:${DSU_JOYCON_PORT};` },
  });
  const wii = {};
  let cam = 0, motion = 0;
  for (let i = 0; i < 4; i++) {
    const kind = players[i] || null;
    const sec = `Wiimote${i + 1}`;
    if (kind === 'wiimote') wii[sec] = { Source: '2' };   // Real Wii Remote: Dolphin talks to it itself
    else if (kind === 'camera' || kind === 'joycon' || kind === 'pro') {
      const dev = kind === 'camera' ? `DSUClient/${cam++}/Wolf Camera` : `DSUClient/${motion++}/Joy-Con`;
      wii[sec] = {
        Source: '1',
        Device: dev,
        'Buttons/A': '`Cross`', 'Buttons/B': '`R2`', 'Buttons/1': '`Square`', 'Buttons/2': '`Triangle`',
        'Buttons/-': '`Share`', 'Buttons/+': '`Options`', 'Buttons/Home': '`PS`',
        'D-Pad/Up': '`Pad N`', 'D-Pad/Down': '`Pad S`', 'D-Pad/Left': '`Pad W`', 'D-Pad/Right': '`Pad E`',
        'IMUAccelerometer/Up': '`Accel Up`', 'IMUAccelerometer/Down': '`Accel Down`',
        'IMUAccelerometer/Left': '`Accel Left`', 'IMUAccelerometer/Right': '`Accel Right`',
        'IMUAccelerometer/Forward': '`Accel Forward`', 'IMUAccelerometer/Backward': '`Accel Backward`',
        'IMUGyroscope/Pitch Up': '`Gyro Pitch Up`', 'IMUGyroscope/Pitch Down': '`Gyro Pitch Down`',
        'IMUGyroscope/Roll Left': '`Gyro Roll Left`', 'IMUGyroscope/Roll Right': '`Gyro Roll Right`',
        'IMUGyroscope/Yaw Left': '`Gyro Yaw Left`', 'IMUGyroscope/Yaw Right': '`Gyro Yaw Right`',
        'IMUIR/Enabled': 'True', 'IMUIR/Total Yaw': '25.0', 'IMUIR/Total Pitch': '20.0',
        Extension: 'Nunchuk',
        'Nunchuk/Stick/Up': '`Left Y+`', 'Nunchuk/Stick/Down': '`Left Y-`',
        'Nunchuk/Stick/Left': '`Left X-`', 'Nunchuk/Stick/Right': '`Left X+`',
        'Nunchuk/Buttons/C': '`L1`', 'Nunchuk/Buttons/Z': '`L2`',
      };
    } else wii[sec] = { Source: '0' };
  }
  wii.BalanceBoard = { Source: '0' };
  patchIni(path.join(DOLPHIN_CFG, 'WiimoteNew.ini'), wii);
  return true;
}

/* ----------------------------------------------------------- PCSX2 setup */

const SDL_PAD = (n) => ({
  Type: 'DualShock2',
  Up: `SDL-${n}/DPadUp`, Right: `SDL-${n}/DPadRight`, Down: `SDL-${n}/DPadDown`, Left: `SDL-${n}/DPadLeft`,
  Triangle: `SDL-${n}/Y`, Circle: `SDL-${n}/B`, Cross: `SDL-${n}/A`, Square: `SDL-${n}/X`,
  Select: `SDL-${n}/Back`, Start: `SDL-${n}/Start`,
  L1: `SDL-${n}/LeftShoulder`, L2: `SDL-${n}/+LeftTrigger`, R1: `SDL-${n}/RightShoulder`, R2: `SDL-${n}/+RightTrigger`,
  L3: `SDL-${n}/LeftStick`, R3: `SDL-${n}/RightStick`,
  LUp: `SDL-${n}/-LeftY`, LRight: `SDL-${n}/+LeftX`, LDown: `SDL-${n}/+LeftY`, LLeft: `SDL-${n}/-LeftX`,
  RUp: `SDL-${n}/-RightY`, RRight: `SDL-${n}/+RightX`, RDown: `SDL-${n}/+RightY`, RLeft: `SDL-${n}/-RightX`,
  Analog: `SDL-${n}/Guide`, LargeMotor: `SDL-${n}/LargeMotor`, SmallMotor: `SDL-${n}/SmallMotor`,
});

function configurePcsx2({ eyetoy = false } = {}) {
  patchIni(path.join(PCSX2_CFG, 'PCSX2.ini'), {
    UI: { ConfirmShutdown: 'false', StartFullscreen: 'true', HideMouseCursor: 'true', SetupWizardIncomplete: 'false', RenderToSeparateWindow: 'false', PauseOnFocusLoss: 'false' },
    InputSources: { SDL: 'true', SDLControllerEnhancedMode: 'true', SDLPS5PlayerLED: 'true' },
    Pad1: SDL_PAD(0),
    Pad2: SDL_PAD(1),
    // Guide button: back to Wolf TV (PCSX2 shuts the game down and quits, as -nogui does).
    Hotkeys: { ShutdownVM: 'SDL-0/Back & SDL-0/Start' },
    // EyeToy games: the webcam plugged in as the EyeToy (USB port 1).
    USB1: eyetoy ? { Type: 'webcam', webcam_subtype: '0', webcam_device_name: 'default' } : { Type: 'None' },
  });
  return true;
}

/** BIOS check: PCSX2 can't start a game without the console's BIOS (dumped from your own PS2). */
function pcsx2BiosReady() {
  const dir = path.join(PCSX2_HOME, 'bios');
  try { return fs.readdirSync(dir).some((f) => /\.(bin|rom0|rom)$/i.test(f)); } catch { return false; }
}

/** Wii / GameCube box art from GameTDB, by the disc's id (RSPE01 = Wii Sports, USA). No key needed. */
function discArt(id) {
  const region = { E: 'US', P: 'EN', J: 'JA', K: 'KO', D: 'DE', F: 'FR', S: 'ES', I: 'IT', H: 'NL' }[id[3]] || 'US';
  const regions = [...new Set([region, 'US', 'EN'])];
  const url = (kind) => regions.map((r) => `https://art.gametdb.com/wii/${kind}/${r}/${id}.png`);
  return { grid: url('cover'), capsule: url('cover'), hero: [], banner: [], logo: [] };
}

module.exports = { winDolphin, winPcsx2, PCSX2_HOME, discArt, scanRoms, configureDolphin, configurePcsx2, pcsx2BiosReady, DSU_CAMERA_PORT, DEFAULT_FOLDERS, readIni, patchIni };
