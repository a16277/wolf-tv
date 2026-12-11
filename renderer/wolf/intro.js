// Wolf TV: the start-up intro (after the PS5's, as in the CodePen you sent):
//   black → the wolf → "Press the PS button to enable your controller" with the
//   controller revealed in a growing circle and its PS button pulsing → press:
//   it grows and fades out, and Wolf TV's own boot carries on.
// Turn it off in Customize › Intro.

import { h, sfx } from './ui.js';
import { mountOverlay } from '../js/ui/overlay.js';
import { externalAction } from '../js/input.js';
import { controllerSvg } from './controllers.js';

export const WOLF_HEAD = `<svg viewBox="-110 -125 220 250" aria-hidden="true"><path fill="currentColor" d="M-72 -112L-38 -58Q0 -70 38 -58L72 -112L82 -40Q90 -14 78 8L96 14Q80 34 58 36L70 46Q46 56 28 52Q18 96 0 116Q-18 96 -28 52Q-46 56 -70 46L-58 36Q-80 34 -96 14L-78 8Q-90 -14 -82 -40Z"/><g fill="#000"><path d="M-62 -90L-44 -58L-66 -48Z"/><path d="M62 -90L44 -58L66 -48Z"/><path d="M-54 -18L-16 -4L-22 8Q-44 6 -54 -18Z"/><path d="M54 -18L16 -4L22 8Q44 6 54 -18Z"/><path d="M-4 4L4 4L4 72L-4 72Z"/><path d="M-15 72Q0 64 15 72Q8 88 0 90Q-8 88 -15 72Z"/></g></svg>`;

export function introEnabled() { return localStorage.getItem('wolf.intro') !== '0'; }

export function playIntro() {
  return new Promise((resolve) => {
    const logo = h('div', { class: 'in-logo', html: WOLF_HEAD });
    const word = h('div', { class: 'in-word' }, 'WOLF TV');
    const toast = h('div', { class: 'in-info' }, h('span', { class: 'in-toast', html: 'Press the&nbsp;<b>PS</b>&nbsp;button to enable your controller' }));
    const ctl = h('div', { class: 'in-ctl' }, h('div', { class: 'in-ctl-art', html: controllerSvg('dualsense') }), h('div', { class: 'in-pulse' }), h('div', { class: 'in-ps' }, 'PS'));
    const root = h('div', { class: 'wolf-layer in-layer' }, h('div', { class: 'in-stage' }, logo, word), toast, ctl);
    let step = 0, done = false;
    const o = mountOverlay(root, (action) => {
      if (step < 2) { if (action === 'confirm' || action === 'guide' || action === 'back') skipToPrompt(); return; }
      if (['guide', 'confirm', 'options'].includes(action)) finish();
    }, { closeDelay: 900, dimApp: false });
    root.addEventListener('click', () => (step < 2 ? skipToPrompt() : finish()));
    try { sfx.initialBoot ? sfx.initialBoot() : sfx.boot && sfx.boot(); } catch {}
    const t1 = setTimeout(() => { root.classList.add('s-logo'); step = 1; }, 350);
    const t2 = setTimeout(() => skipToPrompt(), 3200);
    function skipToPrompt() {
      if (step >= 2) return;
      clearTimeout(t1); clearTimeout(t2);
      step = 2;
      root.classList.add('s-logo', 's-prompt');
    }
    function finish() {
      if (done) return;
      done = true;
      root.classList.add('s-go');
      try { sfx.home ? sfx.home() : sfx.select && sfx.select(); } catch {}
      setTimeout(() => {
        o.close();
        // The launcher's own boot also asks for the PS button: it was just pressed.
        setTimeout(() => { try { if (document.body.classList.contains('booting')) externalAction('guide'); } catch {} resolve(); }, 120);
      }, 900);
    }
  });
}
