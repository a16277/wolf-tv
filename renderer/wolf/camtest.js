// Wolf TV: Settings › Camera › Test camera.
// How the camera sees you, with the skeleton and hands drawn over, FPS and delay,
// and plain advice when something's wrong (dark, light behind you, too far / close…).

import { h, openScreen, icon, sfx } from './ui.js';
import { startCamera, stopCamera, cameraState, onCameraFrame, listCameras, _test } from './camera.js';

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const HAND = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const COLORS = ['#5ec8ff', '#ff8a5e'];

export async function openCameraTest() {
  const canvas = h('canvas', { class: 'ct-canvas', width: 960, height: 540 });
  const stats = h('div', { class: 'ct-stats' });
  const diag = h('div', { class: 'ct-diag' });
  const camBtn = h('button', { class: 'wf wbtn', onclick: () => nextCamera() }, h('span', { html: icon('camera') }), 'Switch camera');
  const lightBtn = h('button', { class: 'wf wbtn', onclick: () => { _test.S.light = !_test.S.light; lightBtn.lastChild.textContent = `Light mode: ${_test.S.light ? 'On' : 'Off'}`; } }, h('span', { html: icon('sliders') }), `Light mode: ${_test.S.light ? 'On' : 'Off'}`);
  const root = h('div', { class: 'wolf-layer page-layer' },
    h('div', { class: 'wp-page ct-page' },
      h('div', { class: 'wp-title' }, 'Test camera'),
      h('div', { class: 'ct-body' }, h('div', { class: 'ct-view' }, canvas, stats), h('div', { class: 'ct-side' }, h('div', { class: 'wp-sub' }, 'What I see'), diag, camBtn, lightBtn,
        h('div', { class: 'ct-tip' }, 'Best results: light in front of you, 2–3 m from the camera, your whole body in the picture.')))));
  const ctx = canvas.getContext('2d');
  let off = null;
  const scr = openScreen(root, { onClose: () => { off && off(); if (!keepRunning) stopCamera(); } });
  const keepRunning = cameraState().running;
  sfx.optionsOpen && sfx.optionsOpen();

  async function nextCamera() {
    const cams = await listCameras();
    if (cams.length < 2) { diag.prepend(h('div', { class: 'ct-d info' }, h('span', { html: icon('info') }), 'Only one camera found. Plug in another (a webcam, or the TV\'s / monitor\'s own camera over USB).')); return; }
    const cur = _test.S.deviceId;
    const i = cams.findIndex((c) => c.deviceId === cur);
    await startCamera({ deviceId: cams[(i + 1) % cams.length].deviceId });
  }

  const ok = await startCamera();
  const draw = ({ pose, hands, video }) => {
    const W = canvas.width, H = canvas.height;
    ctx.save();
    ctx.translate(W, 0); ctx.scale(-1, 1);   // mirrored, like a mirror
    ctx.drawImage(video, 0, 0, W, H);
    ctx.fillStyle = 'rgba(8,12,20,.25)'; ctx.fillRect(0, 0, W, H);
    (pose && pose.landmarks || []).forEach((lm, pi) => {
      ctx.strokeStyle = COLORS[pi % 2]; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (const [a, b] of BONES) if ((lm[a].visibility ?? 1) > 0.4 && (lm[b].visibility ?? 1) > 0.4) { ctx.beginPath(); ctx.moveTo(lm[a].x * W, lm[a].y * H); ctx.lineTo(lm[b].x * W, lm[b].y * H); ctx.stroke(); }
      ctx.fillStyle = '#fff';
      for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24]) if ((lm[i].visibility ?? 1) > 0.4) { ctx.beginPath(); ctx.arc(lm[i].x * W, lm[i].y * H, 6, 0, 7); ctx.fill(); }
    });
    for (const hl of (hands && hands.landmarks) || []) {
      ctx.strokeStyle = '#a7ffb0'; ctx.lineWidth = 3;
      for (const [a, b] of HAND) { ctx.beginPath(); ctx.moveTo(hl[a].x * W, hl[a].y * H); ctx.lineTo(hl[b].x * W, hl[b].y * H); ctx.stroke(); }
    }
    ctx.restore();
    // Player labels (not mirrored text).
    for (const t of _test.S.tracks) {
      if (!t.present || !t.pts.nose) continue;
      const x = (1 - t.pts.nose.x) * W, y = Math.max(30, t.pts.nose.y * H - 50);
      ctx.font = '600 22px system-ui'; ctx.textAlign = 'center';
      ctx.fillStyle = COLORS[t.slot % 2]; ctx.fillText(`Player ${t.slot + 1}`, x, y);
    }
  };
  if (ok) off = onCameraFrame(draw);
  const refresh = () => {
    if (!root.isConnected) return;
    const st = cameraState();
    stats.innerHTML = '';
    stats.append(...[h('span', {}, `${st.fps} FPS`), h('span', {}, `${st.latency} ms`), h('span', {}, `${st.players} ${st.players === 1 ? 'person' : 'people'}`), st.light ? h('span', {}, 'Light mode') : null].filter(Boolean));
    diag.innerHTML = '';
    const list = st.diag.length ? st.diag : [{ level: 'ok', text: 'Everything looks good.' }];
    for (const d of list) diag.append(h('div', { class: `ct-d ${d.level}` }, h('span', { html: icon(d.level === 'ok' ? 'check' : 'info') }), h('span', {}, d.text)));
    if (!ok && st.message) { ctx.fillStyle = '#10141c'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    setTimeout(refresh, 500);
  };
  refresh();
  return scr;
}
