// Wolf TV: the camera as a controller (for whoever has no controllers).
//
// MediaPipe Pose + Hands, running on this PC (no internet; models in wolf/vendor).
// Each person in view becomes a player whose right hand holds an invisible Wii Remote:
//   pointing  = moving the hand (sent as gyro, Dolphin turns it into the pointer)
//   tilt      = the forearm's angle (accelerometer: where gravity is)
//   shake / swing = the hand's acceleration
//   A = closing the hand (fist)     B = closing the other hand
//   Nunchuk stick = the other hand's position next to the body
// Sent to Dolphin as DSU (cemuhook) controllers by main/wolf/dsu.js.
//
// Tracking that doesn't lose people:
//   - every point goes through a Kalman filter: no shaking, and when a hand is
//     hidden (behind the back, ~1 s) its movement is predicted and kept;
//   - every player has a signature (clothes colour, size, where they were):
//     when two people cross or swap sides, each keeps their own player;
//   - gone for longer: "I can't see you" and the game is paused (HOME);
//     someone else stepping in takes over that player.

import { h, wolf, notify } from './ui.js';

const VENDOR = new URL('./vendor/mediapipe/', import.meta.url).href;
const LOST_PREDICT_MS = 1000;   // hand hidden this long: predicted
const LOST_PAUSE_MS = 2500;     // person gone this long: paused, "I can't see you"
const TAKEOVER_MS = 4000;       // then anyone stepping in takes their place

/* ------------------------------------------------------------- Kalman */
class Kalman1D {   // constant velocity: state [x, v]
  constructor(q = 0.02, r = 0.0025) { this.q = q; this.r = r; this.x = 0; this.v = 0; this.p = [[1, 0], [0, 1]]; this.init = false; }
  predict(dt) {
    if (!this.init) return this.x;
    this.x += this.v * dt;
    const [[a, b], [c, d]] = this.p, q = this.q;
    this.p = [[a + dt * (b + c) + dt * dt * d + q * dt, b + dt * d], [c + dt * d, d + q]];
    return this.x;
  }
  update(z) {
    if (!this.init) { this.x = z; this.v = 0; this.init = true; return this.x; }
    const [[a, b], [c, d]] = this.p, s = a + this.r, k0 = a / s, k1 = c / s, y = z - this.x;
    this.x += k0 * y; this.v += k1 * y;
    this.p = [[(1 - k0) * a, (1 - k0) * b], [c - k1 * a, d - k1 * b]];
    return this.x;
  }
}
class Point {
  constructor() { this.kx = new Kalman1D(); this.ky = new Kalman1D(); this.seen = 0; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; }
  step(dt, obs, now) {
    this.kx.predict(dt); this.ky.predict(dt);
    if (obs && obs.visibility !== undefined && obs.visibility < 0.5) obs = null;
    if (obs) { this.kx.update(obs.x); this.ky.update(obs.y); this.seen = now; }
    else if (now - this.seen > LOST_PREDICT_MS) { this.kx.v *= 0.8; this.ky.v *= 0.8; }   // (stop drifting)
    this.x = this.kx.x; this.y = this.ky.x; this.vx = this.kx.v; this.vy = this.ky.v;
    return this;
  }
  get lost() { return performance.now() - this.seen > LOST_PREDICT_MS; }
}

/* ------------------------------------------------------------- state */
const S = {
  running: false, stream: null, video: null, pose: null, hands: null, light: false,
  tracks: [], fps: 0, latency: 0, lastFrame: 0, frames: 0, fpsT: 0, deviceId: localStorage.getItem('wolf.cam') || '',
  diag: [], message: '', luma: 0, players: 0, listeners: new Set(), sending: false, sendTimer: 0, overlay: null,
};
export function cameraState() {
  return { running: S.running, fps: Math.round(S.fps), latency: Math.round(S.latency), players: S.tracks.filter((t) => t.present).length, light: S.light, diag: S.diag, message: S.message };
}
export function onCameraFrame(fn) { S.listeners.add(fn); return () => S.listeners.delete(fn); }

/* --------------------------------------------------------------- setup */
async function loadModels(cpu = false) {
  if (S.pose && !cpu) return;
  const vision = await import(`${VENDOR}vision_bundle.mjs`);
  const files = await vision.FilesetResolver.forVisionTasks(VENDOR.replace(/\/$/, ''));
  const make = async (Cls, file, opts) => {
    const base = (delegate) => ({ baseOptions: { modelAssetPath: `${VENDOR}${file}`, delegate }, runningMode: 'VIDEO', ...opts });
    if (!cpu) { try { return await Cls.createFromOptions(files, base('GPU')); } catch {} }
    return Cls.createFromOptions(files, base('CPU'));
  };
  try { S.pose && S.pose.close(); S.hands && S.hands.close(); } catch {}
  S.pose = await make(vision.PoseLandmarker, 'pose_landmarker_lite.task', { numPoses: 2, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  S.hands = await make(vision.HandLandmarker, 'hand_landmarker.task', { numHands: 4, minHandDetectionConfidence: 0.5 });
  S.cpu = cpu;
}

export async function listCameras() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch { return []; }
}

export async function startCamera({ deviceId = S.deviceId } = {}) {
  if (S.running && (!deviceId || deviceId === S.deviceId)) return true;
  stopCamera();
  S.message = '';
  try {
    S.stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: deviceId ? { exact: deviceId } : undefined, width: { ideal: S.light ? 320 : 640 }, height: { ideal: S.light ? 240 : 480 }, frameRate: { ideal: 30 } }, audio: false });
  } catch (e) {
    S.message = /NotFound|DevicesNotFound|Overconstrained/.test(e.name) ? 'No camera found. Plug in a webcam (or the TV\'s / monitor\'s camera), or play with a controller.' : `The camera can't be opened (${e.name}). Another app may be using it.`;
    S.diag = [{ level: 'error', text: S.message }];
    return false;
  }
  S.deviceId = deviceId || (S.stream.getVideoTracks()[0].getSettings().deviceId || '');
  if (deviceId) localStorage.setItem('wolf.cam', deviceId);
  S.video = S.video || Object.assign(document.createElement('video'), { muted: true, playsInline: true });
  S.video.srcObject = S.stream;
  await S.video.play().catch(() => {});
  try { await loadModels(); } catch (e) { S.message = `Body tracking couldn't start (${e.message}).`; S.diag = [{ level: 'error', text: S.message }]; return false; }
  S.running = true;
  wolf.send('wolf:camera', true);   // (keeps it running while a game is in front)
  loop();
  return true;
}

export function stopCamera() {
  S.running = false;
  if (S.stream) S.stream.getTracks().forEach((t) => t.stop());
  S.stream = null;
  stopSending();
  wolf.send('wolf:camera', false);
}

/* ---------------------------------------------------------------- loop */
const lumaCanvas = document.createElement('canvas');
lumaCanvas.width = 32; lumaCanvas.height = 24;
const lumaCtx = lumaCanvas.getContext('2d', { willReadFrequently: true });

function loop() {
  if (!S.running) return;
  const v = S.video;
  const tick = () => {
    if (!S.running) return;
    if (v.readyState >= 2 && v.currentTime !== S.lastVideoTime) {
      S.lastVideoTime = v.currentTime;
      const t0 = performance.now();
      let pose = null, hands = null;
      if (S.switching) { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else setTimeout(tick, 16); return; }
      try {
        pose = S.pose.detectForVideo(v, t0);
        if (!S.light) hands = S.hands.detectForVideo(v, t0);
      } catch (e) {
        S.lastError = e.message;
        // The graphics chip can't run it (no WebGL): the processor takes over.
        if (!S.cpu && !S.switching) { S.switching = true; loadModels(true).then(() => { S.switching = false; S.lastError = ''; }, () => { S.switching = false; }); }
        else if (!S.warned) { S.warned = true; console.warn('[camera]', e); }
      }
      S.latency = S.latency * 0.8 + (performance.now() - t0) * 0.2;
      track(pose, hands, t0);
      measureLight(v);
      S.frames++;
      if (t0 - S.fpsT > 1000) {
        S.fps = (S.frames * 1000) / (t0 - S.fpsT || 1000);
        S.frames = 0; S.fpsT = t0;
        diagnose();
        // A slow PC: lighter mode (body only, smaller picture).
        if (!S.light && S.fps < 12 && t0 - (S.startT || (S.startT = t0)) > 6000) { S.light = true; notify('Camera: light mode', 'This PC is a bit slow, so hands are followed from the body only.'); }
      }
      for (const fn of S.listeners) try { fn({ pose, hands, tracks: S.tracks, video: v }); } catch {}
    }
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else setTimeout(tick, 16);
  };
  tick();
}

function measureLight(v) {
  if (S.frames % 10) return;
  lumaCtx.drawImage(v, 0, 0, 32, 24);
  const d = lumaCtx.getImageData(0, 0, 32, 24).data;
  let all = 0, centre = 0, edge = 0, nc = 0, ne = 0;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) {
    const i = (y * 32 + x) * 4, l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    all += l;
    if (x > 9 && x < 22 && y > 6 && y < 20) { centre += l; nc++; } else { edge += l; ne++; }
  }
  S.luma = all / 768; S.centreLuma = centre / nc; S.edgeLuma = edge / ne;
}

function diagnose() {
  const out = [];
  if (S.luma < 45) out.push({ level: 'warn', text: 'Too dark: turn on a light in front of you.' });
  else if (S.edgeLuma - S.centreLuma > 55) out.push({ level: 'warn', text: 'Bright light behind you (a window?): close the curtains or turn the camera.' });
  const present = S.tracks.filter((t) => t.present);
  for (const t of present) {
    if (t.size < 0.11) out.push({ level: 'warn', text: `Player ${t.slot + 1}: come a bit closer.` });
    else if (t.size > 0.42 || !t.hipsVisible) out.push({ level: 'warn', text: `Player ${t.slot + 1}: step back so your body fits.` });
  }
  if (S.fps && S.fps < 15) out.push({ level: 'warn', text: `Only ${Math.round(S.fps)} pictures a second: close other apps${S.light ? '' : ' (light mode turns on by itself if it stays slow)'}.` });
  if (!present.length) out.push({ level: 'info', text: 'Stand in front of the camera, 2 to 3 metres away.' });
  S.diag = out;
}

/* ------------------------------------------------------------ tracking */
// A player: Kalman-filtered points, a signature to recognise them, and their controller.
function newTrack(slot) {
  return { slot, present: false, lostAt: 0, seenAt: 0, color: null, size: 0, cx: 0.5, pts: {}, hipsVisible: true, ctl: { roll: 0, accel: [0, 1, 0], gyro: [0, 0, 0], buttons: {}, lx: 0, ly: 0 }, pausedSent: false };
}
const KEYS = { ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16, lh: 23, rh: 24, nose: 0 };

function torsoColor(lm) {
  // Average colour between the shoulders and hips (the clothes), from a small copy of the frame.
  const v = S.video;
  if (!v || !v.videoWidth) return null;
  const xs = [lm[11].x, lm[12].x, lm[23].x, lm[24].x], ys = [lm[11].y, lm[12].y, lm[23].y, lm[24].y];
  const x0 = Math.max(0, Math.min(...xs)), x1 = Math.min(1, Math.max(...xs)), y0 = Math.max(0, Math.min(...ys)), y1 = Math.min(1, Math.max(...ys));
  if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return null;
  lumaCtx.drawImage(v, x0 * v.videoWidth, y0 * v.videoHeight, (x1 - x0) * v.videoWidth, (y1 - y0) * v.videoHeight, 0, 0, 8, 8);
  const d = lumaCtx.getImageData(0, 0, 8, 8).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  return [r / 64, g / 64, b / 64];
}
const colorDist = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 441 : 0.3);

function track(pose, hands, now) {
  const people = (pose && pose.landmarks ? pose.landmarks : []).map((lm) => ({
    lm, cx: (lm[11].x + lm[12].x + lm[23].x + lm[24].x) / 4,
    size: Math.hypot(lm[11].x - lm[12].x, lm[11].y - lm[12].y), color: lm.__color || torsoColor(lm),
  }));
  while (S.tracks.length < 2) S.tracks.push(newTrack(S.tracks.length));
  // Best assignment of people to the 2 players (all pairings, lowest cost).
  const cost = (t, p) => {
    if (!t.color) return 0.5 + Math.abs(p.cx - (t.slot ? 0.35 : 0.65)) * 0.2;   // empty player: whoever (player 1 on the right of the picture = your left)
    const gone = now - t.seenAt;
    const posW = gone > 1500 ? 0.2 : 1;   // after a while, where they were matters less than who they are
    return Math.abs(p.cx - t.cx) * posW * 2 + colorDist(p.color, t.color) * 3 + Math.abs(p.size - t.size) * 2;
  };
  let best = null, bestC = Infinity;
  const tryAssign = (map) => {
    let c = 0;
    map.forEach((ti, pi) => { if (ti >= 0) c += cost(S.tracks[ti], people[pi]); });
    if (c < bestC) { bestC = c; best = map.slice(); }
  };
  if (people.length === 0) best = [];
  else if (people.length === 1) { tryAssign([0]); tryAssign([1]); }
  else { tryAssign([0, 1]); tryAssign([1, 0]); }
  // Someone new where a player has been gone a while, with clothes that don't match: they take over.
  const dt = Math.min(0.1, (now - (S.lastT || now)) / 1000) || 1 / 30;
  S.lastT = now;
  const assigned = new Set();
  (best || []).forEach((ti, pi) => {
    const t = S.tracks[ti], p = people[pi];
    if (t.color && colorDist(p.color, t.color) > 0.25 && now - t.seenAt < TAKEOVER_MS && t.present) return;   // (not them)
    if (t.color && colorDist(p.color, t.color) > 0.25 && now - t.seenAt >= TAKEOVER_MS) { Object.assign(t, newTrack(t.slot)); notify(`Player ${t.slot + 1}`, 'Someone new took over this controller'); }
    assigned.add(ti);
    t.present = true;
    if (t.pausedSent) { t.pausedSent = false; hideCantSee(); }
    t.seenAt = now;
    t.cx = t.cx ? t.cx * 0.7 + p.cx * 0.3 : p.cx;
    t.size = t.size ? t.size * 0.9 + p.size * 0.1 : p.size;
    if (p.color) t.color = t.color ? t.color.map((c, k) => c * 0.95 + p.color[k] * 0.05) : p.color;
    t.hipsVisible = (p.lm[23].visibility ?? 1) > 0.5 && (p.lm[24].visibility ?? 1) > 0.5;
    for (const [k, idx] of Object.entries(KEYS)) (t.pts[k] = t.pts[k] || new Point()).step(dt, p.lm[idx], now);
    t.handsLm = matchHands(hands, p.lm);
  });
  for (const t of S.tracks) {
    if (assigned.has(t.slot)) continue;
    for (const pt of Object.values(t.pts)) pt.step(dt, null, now);
    if (t.present && now - t.seenAt > LOST_PAUSE_MS) { t.present = false; if (S.sending && !t.pausedSent) { t.pausedSent = true; pressHome(t); showCantSee(t.slot); } }
  }
  for (const t of S.tracks) if (t.present) controllerFrom(t, dt);
}

// Which detected hands belong to this person: the ones nearest their wrists.
function matchHands(hands, lm) {
  const out = { r: null, l: null };
  if (!hands || !hands.landmarks) return out;
  for (const hl of hands.landmarks) {
    const w = hl[0];
    const dr = Math.hypot(w.x - lm[16].x, w.y - lm[16].y), dl = Math.hypot(w.x - lm[15].x, w.y - lm[15].y);
    if (Math.min(dr, dl) > 0.12) continue;
    if (dr < dl) out.r = hl; else out.l = hl;
  }
  return out;
}
function isFist(hl) {
  if (!hl) return false;
  const palm = Math.hypot(hl[0].x - hl[9].x, hl[0].y - hl[9].y) || 0.01;
  const tips = [8, 12, 16, 20].map((i) => Math.hypot(hl[i].x - hl[0].x, hl[i].y - hl[0].y) / palm);
  return tips.filter((r) => r < 1.15).length >= 3;
}

function controllerFrom(t, dt) {
  const P = t.pts, c = t.ctl;
  const sw = Math.max(0.05, Math.hypot(P.ls.x - P.rs.x, P.ls.y - P.rs.y));
  // Tilt: the right forearm's angle from vertical (camera not mirrored: x is flipped).
  const fx = -(P.rw.x - P.re.x), fy = -(P.rw.y - P.re.y);
  const roll = Math.atan2(fx, Math.max(0.001, fy)) * 0.6;
  const pitch = Math.max(-1.2, Math.min(1.2, (P.rs.y - P.rw.y) / sw));   // hand above the shoulder: pointing up
  const droll = (roll - c.roll) / (dt || 1 / 30);
  c.roll = roll;
  // Hand speed in shoulder-widths per second: the swing (accelerometer) and the pointer (gyro).
  const vx = -P.rw.vx / sw, vy = -P.rw.vy / sw;
  const ax = ((vx - (c.vx || 0)) / (dt || 1 / 30)) / 25, ay = ((vy - (c.vy || 0)) / (dt || 1 / 30)) / 25;
  c.vx = vx; c.vy = vy;
  const clamp = (x, m) => Math.max(-m, Math.min(m, x));
  c.accel = [clamp(Math.sin(roll) + ax, 4), clamp(Math.cos(roll) * Math.cos(pitch) + ay, 4), clamp(Math.sin(pitch), 4)];
  c.gyro = [clamp(vy * 45, 600), clamp(-vx * 45, 600), clamp(droll * 57.3, 600)];
  const hl = t.handsLm || {};
  // Nunchuk stick: the left hand next to the body (only when it's raised a little).
  const lx = (-(P.lw.x - P.lh.x)) / sw, ly = (P.lh.y - P.lw.y) / sw - 0.9;
  const up = P.lw.y < P.lh.y - sw * 0.4;
  c.lx = up ? clamp(lx * 1.4 - 0.5, 1) : 0;
  c.ly = up ? clamp(ly * 1.2, 1) : 0;
  c.buttons = { cross: isFist(hl.r), r2: isFist(hl.l), ps: false };
}

function pressHome(t) {
  // The Wii's HOME menu pauses the game.
  t.ctl.buttons = { ...t.ctl.buttons, ps: true };
  setTimeout(() => { t.ctl.buttons = { ...t.ctl.buttons, ps: false }; }, 160);
}

/* ------------------------------------------------- sending to the games */
function startSending() {
  if (S.sending) return;
  S.sending = true;
  const send = () => {
    for (const t of S.tracks.slice(0, 2)) {
      if (!t.color) continue;
      wolf.send('wolf:dsu', t.slot, { connected: true, buttons: t.ctl.buttons, lx: t.ctl.lx, ly: t.ctl.ly, accel: t.ctl.accel, gyro: t.ctl.gyro });
    }
  };
  S.sendTimer = setInterval(send, 1000 / 60);
}
function stopSending() {
  S.sending = false;
  clearInterval(S.sendTimer);
  for (let i = 0; i < 4; i++) wolf.send('wolf:dsu', i, { connected: false });
}

/** Players screen: start the camera, wait up to ~6 s for people, return how many. */
export async function startCameraPlayers({ max = 2 } = {}) {
  const ok = await startCamera();
  if (!ok) return 0;
  const t0 = performance.now();
  while (performance.now() - t0 < 6000) {
    const n = S.tracks.filter((t) => t.present).length;
    if (n >= max || (n > 0 && performance.now() - t0 > 2500)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const n = Math.min(max, S.tracks.filter((t) => t.present).length);
  if (n) startSending();
  return n;
}

/* ------------------------------------------------------ "I can't see you" */
function showCantSee(slot) {
  hideCantSee();
  S.overlay = h('div', { class: 'cam-lost' }, h('div', { class: 'cam-lost-ring' }), h('div', { class: 'cam-lost-t' }, 'I can\'t see you'), h('div', { class: 'cam-lost-s' }, `Player ${slot + 1}: step back in front of the camera. The game is paused.`));
  document.body.append(S.overlay);
  requestAnimationFrame(() => S.overlay && S.overlay.classList.add('on'));
}
function hideCantSee() {
  const o = S.overlay;
  S.overlay = null;
  if (!o) return;
  o.classList.remove('on');
  setTimeout(() => o.remove(), 500);
}

// For tests and Developer Mode: the tracker on its own, fed with landmarks.
export const _test = { S, track, Kalman1D, newTrack, colorDist, get lastError() { return S.lastError; } };
