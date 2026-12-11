// Wolf TV: the players screen before a Wii / GameCube game (console style).
//   Wii Remotes: "Press 1 + 2" — Dolphin connects them itself when the game opens.
//   Joy-Cons / Pro / any pad: press a button to join (its drawing draws itself and
//   the player lights show the number, like on the Wii / Switch).
//   No controllers: "Play with the camera" (renderer/wolf/camera.js, 1 or 2 people).
// Answers main/wolf with the list of players, e.g. ['wiimote', 'camera'].

import { h, openScreen, sfx, wolf, icon } from './ui.js';
import { controllerSvg, detectController } from './controllers.js';
import { startCameraPlayers, cameraState } from './camera.js';

const MAX = 4;

export function initPlayers() {
  wolf.on((ev) => { if (ev.type === 'players') showPlayers(ev); });
}

function lights(n) {
  return h('div', { class: 'pl-lights' }, ...[1, 2, 3, 4].map((i) => h('i', { class: i === n ? 'on' : '' })));
}

export function showPlayers({ id, game }) {
  const slots = [];      // { kind, label, padIndex? }
  const grid = h('div', { class: 'pl-grid' });
  const hint = h('div', { class: 'pl-hint' });
  let answered = false;
  const answer = (a) => { if (answered) return; answered = true; wolf.invoke('wolf:players:answer', id, a); };

  const btnStart = h('button', { class: 'wf wbtn primary big', onclick: () => start() }, h('span', { html: icon('playSolid') }), 'Start game');
  const btnWii = h('button', { class: 'wf wbtn', onclick: () => addWiimote() }, 'Add a Wii Remote');
  const btnCam = h('button', { class: 'wf wbtn', onclick: () => useCamera() }, h('span', { html: icon('camera') }), 'Play with the camera');
  const btnClear = h('button', { class: 'wf wbtn', onclick: () => { slots.length = 0; draw(); } }, 'Clear');

  const root = h('div', { class: 'wolf-layer pl-layer' },
    h('div', { class: 'pl-head' }, h('div', { class: 'pl-game' }, game.name), h('div', { class: 'pl-title' }, 'Who\'s playing?')),
    grid, hint,
    h('div', { class: 'pl-actions' }, btnStart, btnWii, btnCam, btnClear));

  const scr = openScreen(root, {
    onClose: () => { stopPoll(); answer({ cancel: true }); },
    onAction: (action) => {
      // Any controller's ✕ / A joins it, unless it's already in (then it's a normal press).
      return false;
    },
  });
  sfx.optionsOpen && sfx.optionsOpen();

  function draw() {
    grid.innerHTML = '';
    for (let i = 0; i < MAX; i++) {
      const s = slots[i];
      grid.append(s
        ? h('div', { class: `pl-slot in ${s.kind}` }, h('div', { class: 'pl-art', html: controllerSvg(s.art, 'draw') }), h('div', { class: 'pl-name' }, `Player ${i + 1}`), h('div', { class: 'pl-sub' }, s.label), lights(i + 1))
        : h('div', { class: 'pl-slot empty' }, h('div', { class: 'pl-plus', html: icon('plus') }), h('div', { class: 'pl-name' }, `Player ${i + 1}`),
          h('div', { class: 'pl-sub' }, i === slots.length ? 'Press 1 + 2 on a Wii Remote, the side buttons on Joy-Cons, or A on a controller' : ''), lights(0)));
    }
    hint.textContent = slots.some((s) => s.kind === 'wiimote')
      ? 'Wii Remotes connect when the game opens: press 1 + 2 on each one then. Put the sensor bar on top of or under the TV.'
      : slots.some((s) => s.kind === 'camera') ? 'Stand 2 to 3 metres from the camera, with your whole body in view.' : '';
    btnStart.classList.toggle('disabled', !slots.length);
    scr.refocus();
  }

  function join(kind, art, label, padIndex) {
    if (slots.length >= MAX) return;
    slots.push({ kind, art, label, padIndex });
    sfx.partyJoin ? sfx.partyJoin() : sfx.select && sfx.select();
    draw();
  }
  function addWiimote() { join('wiimote', 'wiimote', 'Wii Remote'); }
  async function useCamera() {
    btnCam.classList.add('busy');
    const n = await startCameraPlayers({ max: Math.max(1, Math.min(2, MAX - slots.length)) });
    btnCam.classList.remove('busy');
    for (let i = 0; i < n; i++) join('camera', 'generic', `Camera · person ${i + 1}`);
    if (!n) hint.textContent = cameraState().message || 'The camera can\'t see anyone yet. Check Settings › Camera › Test camera.';
  }

  // Controllers join with a button press (Gamepad API: every pad the PC sees).
  const joined = new Set();
  let raf = 0;
  const poll = () => {
    for (const g of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!g || joined.has(g.index)) continue;
      const pressed = g.buttons.some((b, i) => b.pressed && i !== 16);
      if (pressed) {
        joined.add(g.index);
        const art = detectController(g.id);
        const kind = art === 'joycons' ? 'joycon' : art === 'switchpro' ? 'pro' : 'pad';
        join(kind === 'pad' ? 'joycon' : kind, art, { joycons: 'Joy-Con', switchpro: 'Pro Controller', dualsense: 'DualSense', dualshock4: 'DualShock 4', xbox: 'Xbox Controller' }[art] || 'Controller', g.index);
      }
    }
    raf = requestAnimationFrame(poll);
  };
  const stopPoll = () => cancelAnimationFrame(raf);
  setTimeout(() => { raf = requestAnimationFrame(poll); }, 600);   // (the press that opened this doesn't count)

  function start() {
    if (!slots.length) { sfx.bump && sfx.bump(); return; }
    stopPoll();
    answer({ players: slots.map((s) => s.kind) });
    scr.close();
  }
  draw();
}
