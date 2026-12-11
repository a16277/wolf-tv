// Wolf TV: shared pieces for the new screens. Every screen is an overlay on the
// launcher's own overlay stack (renderer/js/ui/overlay.js), so the controller,
// keyboard and the phone drive it exactly like the launcher's own dialogs.

import { mountOverlay, topOverlay } from '../js/ui/overlay.js';
import { sfx } from '../js/sound.js';
import { icon } from '../js/icons.js';
import { toast } from '../js/ui/toast.js';

export { icon, sfx, toast, topOverlay };
export const wolf = window.wolf || { invoke: async () => null, send() {}, on() { return () => {}; }, platform: 'web' };

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

/** Arrow-key / D-pad moves between the focusable things (.wf) by where they are on screen. */
export function spatial(items, cur, dir) {
  if (!cur) return items[0] || null;
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestScore = Infinity;
  for (const el of items) {
    if (el === cur || el.offsetParent === null) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    let along, across;
    if (dir === 'up') { if (b.bottom > a.top + 4 && by >= ay - 2) continue; along = -dy; across = Math.abs(dx); }
    else if (dir === 'down') { if (b.top < a.bottom - 4 && by <= ay + 2) continue; along = dy; across = Math.abs(dx); }
    else if (dir === 'left') { if (b.right > a.left + 4 && bx >= ax - 2) continue; along = -dx; across = Math.abs(dy); }
    else { if (b.left < a.right - 4 && bx <= ax + 2) continue; along = dx; across = Math.abs(dy); }
    if (along <= 0) continue;
    const score = along + across * 2.2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  return best;
}

/**
 * A screen: root element + controller handling.
 *  opts.onAction(action, focused) -> true when handled
 *  opts.onClose()
 */
export function openScreen(root, { onAction = null, onClose = null, dim = true, closeDelay = 420, focusFirst = true } = {}) {
  let focused = null;
  const items = () => [...root.querySelectorAll('.wf:not(.disabled)')].filter((e) => e.offsetParent !== null);
  const focus = (el, { quiet = false } = {}) => {
    if (!el || el === focused) return;
    if (focused) focused.classList.remove('focused');
    focused = el;
    el.classList.add('focused');
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: quiet ? 'auto' : 'smooth' });
    if (!quiet) sfx.move && sfx.move();
    root.dispatchEvent(new CustomEvent('wf-focus', { detail: el }));
  };
  const screen = {
    root,
    get focused() { return focused; },
    focus,
    refocus() { const list = items(); if (!focused || !list.includes(focused)) focus(list[0], { quiet: true }); },
    close() { o.close(); },
  };
  const o = mountOverlay(root, (action, meta) => {
    if (onAction && onAction(action, focused, meta)) return;
    if (['up', 'down', 'left', 'right'].includes(action)) {
      if (focused && focused.classList.contains('wslider') && (action === 'left' || action === 'right')) {
        stepSlider(focused, action === 'right' ? 1 : -1);
        return;
      }
      const next = spatial(items(), focused, action);
      if (next) focus(next);
      else sfx.bump && sfx.bump();
      return;
    }
    if (action === 'confirm' && focused) {
      sfx.select && sfx.select();
      focused.click();
      return;
    }
    if (action === 'back') { sfx.back && sfx.back(); o.close(); }
  }, { onClose, closeDelay, dimApp: dim });
  root.addEventListener('mouseover', (e) => { const t = e.target.closest('.wf'); if (t && root.contains(t)) focus(t, { quiet: true }); });
  if (focusFirst) requestAnimationFrame(() => screen.refocus());
  return screen;
}

/** A slider row: <div class="wf wslider" data-min data-max data-step data-value> ; fires 'change' */
export function slider({ label, iconName, min = 0, max = 100, step = 5, value = 50, onInput }) {
  const fill = h('i');
  const val = h('span', { class: 'wsl-val' });
  const el = h('div', { class: 'wf wslider', 'data-min': min, 'data-max': max, 'data-step': step },
    iconName ? h('span', { class: 'wsl-ic', html: icon(iconName) }) : null,
    h('div', { class: 'wsl-body' }, h('div', { class: 'wsl-top' }, h('span', {}, label), val), h('div', { class: 'wsl-track' }, fill)));
  el.setValue = (v, fire = false) => {
    v = Math.max(min, Math.min(max, Math.round(v / step) * step));
    el.dataset.value = v;
    fill.style.width = `${((v - min) / (max - min)) * 100}%`;
    val.textContent = `${v}%`;
    if (fire && onInput) onInput(v);
  };
  el.setValue(value);
  el.addEventListener('click', (e) => {
    const r = el.querySelector('.wsl-track').getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right) el.setValue(min + ((e.clientX - r.left) / r.width) * (max - min), true);
  });
  return el;
}
export function stepSlider(el, dir) {
  const step = +el.dataset.step || 5;
  const before = +el.dataset.value;
  el.setValue(before + dir * step, true);
  if (+el.dataset.value !== before) (dir > 0 ? sfx.sliderUp : sfx.sliderDown)?.call(sfx);
}

/** A yes/no question on the TV (AI connections, risky commands, power off). */
export function confirmDialog({ title, detail = '', yes = 'Allow', no = 'Don\'t allow', danger = false, timeout = 0 }) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; resolve(v); scr.close(); };
    const root = h('div', { class: 'wolf-layer wolf-confirm' },
      h('div', { class: 'wc-card' },
        h('div', { class: 'wc-title' }, title),
        detail ? h('div', { class: 'wc-detail' }, detail) : null,
        h('div', { class: 'wc-buttons' },
          h('button', { class: `wf wbtn ${danger ? 'danger' : 'primary'}`, onclick: () => finish(true) }, yes),
          h('button', { class: 'wf wbtn', onclick: () => finish(false) }, no))));
    const scr = openScreen(root, { onClose: () => finish(false) });
    sfx.optionsOpen && sfx.optionsOpen();
    if (timeout) setTimeout(() => finish(false), timeout);
  });
}

export function notify(title, body = '', opts = {}) {
  try { toast({ title, body, icon: opts.icon || 'bell', image: opts.image || null, kind: opts.kind || 'system', error: !!opts.error, duration: opts.duration }); } catch { console.log(title, body); }
}

export function fmtMinutes(min) {
  min = Math.round(min);
  if (min < 60) return `${min} min`;
  const hrs = Math.floor(min / 60), m = min % 60;
  return m ? `${hrs} h ${m} min` : `${hrs} h`;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
