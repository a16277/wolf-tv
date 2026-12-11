// Wolf TV: Apps, with Apple TV-style icons: wide rounded tiles whose colour comes from
// the app's own icon; the focused one lifts, tilts towards where you move and a light
// sweeps across it. Wolf TV's own apps (Settings, Customize, Play time, Camera, Store)
// have icons made the same way.

import { h, openScreen, icon, sfx, wolf, notify } from './ui.js';
import { openCustomize } from './customize.js';
import { openPlaytime } from './playtime.js';
import { openCameraTest } from './camtest.js';
import { openQuickSettings } from './quicksettings.js';
import { openWolfStore, STORE_SVG } from './store.js';


const OWN = [
  { id: 'wolf-settings', name: 'Settings', glyph: 'settings', bg: ['#8e8e93', '#48484a'], open: () => openQuickSettings() },
  { id: 'wolf-customize', name: 'Customize', glyph: 'palette', bg: ['#ff6b6b', '#845ef7'], open: () => openCustomize() },
  { id: 'wolf-store', name: 'Wolf Store', svg: STORE_SVG, bg: ['#5aa9ff', '#2a5fc0'], open: () => openWolfStore() },
  { id: 'wolf-playtime', name: 'Play time', glyph: 'clock', bg: ['#30d158', '#0a7d3b'], open: () => openPlaytime() },
  { id: 'wolf-camera', name: 'Camera', glyph: 'camera', bg: ['#3a3a3c', '#1c1c1e'], open: () => openCameraTest() },
];

async function tint(src) {
  // The icon's average colour (ignoring transparent and near-white pixels), for the tile.
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 24;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
      const d = x.getImageData(0, 0, 24, 24).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] + d[i + 1] + d[i + 2] < 700) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      resolve(n ? [r / n, g / n, b / n] : [90, 90, 100]);
    };
    img.onerror = () => resolve([90, 90, 100]);
    img.src = src;
  });
}

function tile(app) {
  const inner = h('div', { class: 'at-face' });
  if (app.svg) inner.innerHTML = app.svg;
  else if (app.glyph) inner.innerHTML = icon(app.glyph);
  else if (app.icon) inner.append(h('img', { src: app.icon }));
  else inner.append(h('span', { class: 'at-letter' }, app.name[0]));
  const el = h('button', { class: 'wf at-tile', onclick: () => app.open() }, h('div', { class: 'at-card', style: { '--a': app.bg ? app.bg[0] : '#555', '--b': app.bg ? app.bg[1] : '#222' } }, inner, h('div', { class: 'at-glare' })), h('div', { class: 'at-name' }, app.name));
  if (app.icon && !app.bg) tint(app.icon).then(([r, g, b]) => {
    const card = el.querySelector('.at-card');
    card.style.setProperty('--a', `rgb(${Math.min(255, r * 1.25)},${Math.min(255, g * 1.25)},${Math.min(255, b * 1.25)})`);
    card.style.setProperty('--b', `rgb(${r * 0.55},${g * 0.55},${b * 0.55})`);
  });
  // Parallax: the card tilts towards the pointer (mouse) or the last move (controller).
  el.addEventListener('mousemove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -10}deg`);
    el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
  });
  el.addEventListener('mouseleave', () => { el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); });
  return el;
}

export async function openApps() {
  const grid = h('div', { class: 'at-grid' }, ...OWN.map(tile));
  const root = h('div', { class: 'wolf-layer page-layer' }, h('div', { class: 'wp-page at-page' }, h('div', { class: 'wp-title' }, 'Apps'), grid));
  const scr = openScreen(root, {
    onAction: (a, f) => {
      if (f && ['up', 'down', 'left', 'right'].includes(a)) {
        const tilt = { up: ['6deg', '0deg'], down: ['-6deg', '0deg'], left: ['0deg', '-8deg'], right: ['0deg', '8deg'] }[a];
        f.style.setProperty('--rx', tilt[0]); f.style.setProperty('--ry', tilt[1]);
        setTimeout(() => { f.style.removeProperty('--rx'); f.style.removeProperty('--ry'); }, 260);
      }
      return false;
    },
  });
  sfx.optionsOpen && sfx.optionsOpen();
  const apps = await wolf.invoke('wolf:apps:list').catch(() => []);
  for (const a of apps || []) grid.append(tile({ ...a, open: async () => { if (await wolf.invoke('wolf:apps:open', a.id)) notify(`Opening ${a.name}`); } }));
  scr.refocus();
}
