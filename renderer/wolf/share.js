// Wolf TV: Share (a sheet that slides up, like a phone's) and copy / paste with the controller.
//   openShare({ url, title, image, file }): only the apps that are installed, plus your
//   phone (KDE Connect), Gallery, Copy link and a QR code. Links are shared as links,
//   pictures and clips as files.
//   Hold ✕ / A on some text: Copy, Select all, Share, Search Google / YouTube.
//   Hold ✕ / A in a text box: Paste, Select all, Clear.

import { h, openScreen, icon, sfx, wolf, notify } from './ui.js';
import { externalAction } from '../js/input.js';

const ICONS = { whatsapp: 'chat', discord: 'discord', telegram: 'messages', gallery: 'gallery', copy: 'link', qr: 'grid', phone: 'phone' };
const TINTS = { whatsapp: '#25d366', discord: '#5865f2', telegram: '#2aabee', gallery: '#ff9f0a', copy: '#8e8e93', qr: '#ffffff', phone: '#0a84ff' };

export async function openShare(item = {}) {
  const preview = h('div', { class: 'sh-prev' },
    item.image ? h('img', { src: item.image }) : h('div', { class: 'sh-prev-ic', html: icon(item.file ? 'image' : 'link') }),
    h('div', { class: 'sh-prev-t' }, h('b', {}, item.title || (item.file ? 'Picture' : 'Link')), h('span', {}, item.url || (item.file ? item.file.split('/').pop() : ''))));
  const grid = h('div', { class: 'sh-grid' }, h('div', { class: 'sh-loading' }, 'Looking for apps…'));
  const extra = h('div', { class: 'sh-extra' });
  const sheet = h('div', { class: 'sh-sheet' }, h('div', { class: 'sh-grab' }), preview, grid, extra);
  const root = h('div', { class: 'wolf-layer sh-layer' }, sheet);
  root.addEventListener('click', (e) => { if (e.target === root) scr.close(); });
  const scr = openScreen(root, { focusFirst: false });
  sfx.optionsOpen && sfx.optionsOpen();

  const list = await wolf.invoke('wolf:share:targets').catch(() => [{ id: 'copy', name: 'Copy link' }, { id: 'qr', name: 'QR code' }]);
  grid.innerHTML = '';
  for (const t of list) {
    if (t.id === 'gallery' && !item.file) continue;
    const base = t.id.split(':')[0];
    grid.append(h('button', { class: 'wf sh-target', onclick: () => go(t) },
      h('span', { class: 'sh-ic', style: { '--tint': TINTS[base] || '#888' }, html: icon(ICONS[base] || 'external') }), h('span', { class: 'sh-n' }, t.name)));
  }
  scr.refocus();

  async function go(t) {
    if (t.id === 'qr') {
      extra.innerHTML = '';
      let qr = '';
      if (item.file) { const r = await wolf.invoke('wolf:phone:shareFile', item.file, item.file.split('/').pop(), item.type || 'image/png'); qr = r.qr; }
      else qr = await wolf.invoke('wolf:qr', item.url || item.text || '');
      extra.append(h('div', { class: 'sh-qr' }, h('div', { class: 'sh-qr-img', html: qr }), h('div', {}, item.file ? 'Scan with your phone to download it (same Wi-Fi).' : 'Scan with your phone to open the link.')));
      return;
    }
    const r = await wolf.invoke('wolf:share:to', t.id, item).catch((e) => ({ ok: false, message: e.message }));
    notify(r.message || (r.ok ? 'Shared' : 'Could not share'), '', { error: !r.ok });
    if (r.ok) scr.close();
  }
  return scr;
}

/* ------------------------------------------------ copy / paste with a controller */
const HOLD_MS = 650;

export function initCopyPaste() {
  let downAt = 0, fired = false;
  const poll = () => {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const a = pads.some((p) => p.buttons[0] && p.buttons[0].pressed);
    if (a && !downAt) { downAt = performance.now(); fired = false; }
    if (!a) downAt = 0;
    if (a && !fired && performance.now() - downAt > HOLD_MS) { fired = true; openTextMenu(); }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
  // Keyboard too: hold Enter.
  let kT = 0;
  addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.repeat && !kT) kT = setTimeout(openTextMenu, 300); });
  addEventListener('keyup', (e) => { if (e.key === 'Enter') { clearTimeout(kT); kT = 0; } });
}

function focusedText() {
  const a = document.activeElement;
  if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return { box: a };
  // Only text that is there to be copied (a pressed ✕ on a game would also start it).
  const f = document.querySelector('.focused[data-copy], .focused [data-copy], [data-copy].focused');
  if (!f) return null;
  const text = f.dataset.copy && f.dataset.copy !== 'true' && f.dataset.copy !== '' ? f.dataset.copy : (window.getSelection && String(window.getSelection())) || f.innerText || '';
  return text.trim() ? { text: text.trim().slice(0, 2000), el: f } : null;
}

async function openTextMenu() {
  const ctx = focusedText();
  if (!ctx) return;
  const items = ctx.box
    ? [['Paste', 'edit', async () => { const t = await wolf.invoke('wolf:clip:read'); insert(ctx.box, t); }],
       ['Select all', 'check', () => ctx.box.select()],
       ['Clear', 'backspace', () => { ctx.box.value = ''; ctx.box.dispatchEvent(new Event('input', { bubbles: true })); }]]
    : [['Copy', 'link', async () => { await wolf.invoke('wolf:clip:write', ctx.text); notify('Copied', ctx.text.slice(0, 80)); }],
       ['Select all', 'check', () => { const r = document.createRange(); r.selectNodeContents(ctx.el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }],
       ['Share', 'external', () => openShare({ text: ctx.text, url: /^https?:\/\//.test(ctx.text) ? ctx.text : '', title: ctx.text.slice(0, 60) })],
       ['Search Google', 'search', () => wolf.invoke('wolf:share:to', 'copy', { text: ctx.text }).then(() => window.api && window.api.openExternal && window.api.openExternal(`https://www.google.com/search?q=${encodeURIComponent(ctx.text)}`))],
       ['Search YouTube', 'play', () => window.api && window.api.openExternal && window.api.openExternal(`https://www.youtube.com/results?search_query=${encodeURIComponent(ctx.text)}`)]];
  const anchor = (ctx.box || ctx.el).getBoundingClientRect();
  const menu = h('div', { class: 'tm-menu', style: { left: `${Math.min(innerWidth - 300, Math.max(16, anchor.left))}px`, top: `${Math.min(innerHeight - 260, anchor.bottom + 10)}px` } },
    ...items.map(([label, ic, fn]) => h('button', { class: 'wf tm-item', onclick: () => { scr.close(); fn(); } }, h('span', { html: icon(ic) }), label)));
  const root = h('div', { class: 'wolf-layer tm-layer' }, menu);
  root.addEventListener('click', (e) => { if (e.target === root) scr.close(); });
  const scr = openScreen(root, { dim: false });
  sfx.optionsOpen && sfx.optionsOpen();
}

function insert(box, text) {
  if (!text) return;
  const s = box.selectionStart ?? box.value.length, e = box.selectionEnd ?? box.value.length;
  box.value = box.value.slice(0, s) + text + box.value.slice(e);
  box.selectionStart = box.selectionEnd = s + text.length;
  box.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Typing from the phone: into the text box that has focus (or as keys). */
export function typeFromPhone(text, enter) {
  const a = document.activeElement;
  if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) {
    a.value = text;
    a.dispatchEvent(new Event('input', { bubbles: true }));
    if (enter) { a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); try { externalAction('confirm'); } catch {} }
  }
}
