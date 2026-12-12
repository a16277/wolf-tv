// Wolf TV: Customize — one page for the whole TV, opening with a TV switching on.
// Backgrounds (collections + your own from the phone), the phone as a TV remote or a
// PS5-style controller, the intro, Discord status, standby, camera, game folders,
// play time and Year in Review.

import { h, openScreen, icon, sfx, wolf, notify, confirmDialog } from './ui.js';
import { openCameraTest } from './camtest.js';
import { openPlaytime, openWrapped, wrappedSeason } from './playtime.js';
import { introEnabled } from './intro.js';
import { openAvatarPicker } from './avatars.js';
import { on } from '../js/state.js';
import { avatarHtml } from '../js/ui/avatar.js';

/* --------------------------------------------------------- profile picture */
function avatarSection(sec) {
  const me = h('div', { class: 'cu-av-me' });
  const draw = () => { me.innerHTML = avatarHtml('cu-av-big'); };
  draw();
  on('settings', draw);
  return sec('Profile picture', h('div', { class: 'cu-av-wrap' }, me,
    h('button', { class: 'wf wbtn', onclick: () => openAvatarPicker() }, h('span', { html: icon('image') }), 'Choose picture'),
    h('div', { class: 'cu-note' }, 'Pick one of your pictures, upload one, or send them from your phone.')));
}

/* ------------------------------------------------------------ backgrounds */
// Made here (gradients that move slowly), so they work offline and belong to Wolf TV.
export const COLLECTIONS = [
  ['Aurora', [
    ['Northern', 'linear-gradient(120deg,#031a2b,#0b4d5c 30%,#1f9e8c 50%,#5c2a86 75%,#0a0f2c)'],
    ['Polar', 'linear-gradient(160deg,#020617,#073b4c 40%,#2ec4b6 60%,#011627)'],
    ['Violet sky', 'linear-gradient(140deg,#120424,#3d1a78 40%,#27b3a3 70%,#06121f)'],
    ['Dawn veil', 'linear-gradient(110deg,#0d1b2a,#3a7d77 35%,#c4f1be 55%,#5a3b8c 80%,#0d1b2a)'],
  ]],
  ['Space', [
    ['Nebula', 'radial-gradient(circle at 30% 40%,#7b2ff7 0,transparent 35%),radial-gradient(circle at 70% 60%,#f107a3 0,transparent 30%),#05040f'],
    ['Deep field', 'radial-gradient(circle at 60% 30%,#1d4ed8 0,transparent 40%),radial-gradient(circle at 20% 80%,#0ea5e9 0,transparent 30%),#02030a'],
    ['Eclipse', 'radial-gradient(circle at 50% 50%,#000 0 18%,#ffb347 19%,#ff5e62 24%,transparent 45%),#050308'],
    ['Galaxy', 'conic-gradient(from 200deg at 60% 50%,#0b0b2b,#3a0ca3,#7209b7,#f72585,#0b0b2b)'],
  ]],
  ['Sunset', [
    ['Golden hour', 'linear-gradient(180deg,#2b1055,#7597de 30%,#ffb88c 70%,#de6262)'],
    ['Miami', 'linear-gradient(160deg,#ff6a88,#ff99ac 40%,#fcb69f 70%,#2b5876)'],
    ['Desert', 'linear-gradient(180deg,#3a1c71,#d76d77 50%,#ffaf7b)'],
    ['Ember', 'linear-gradient(135deg,#1a0000,#7a1f1f 40%,#ff7b00 75%,#ffd000)'],
  ]],
  ['Ocean', [
    ['Lagoon', 'linear-gradient(160deg,#003049,#0081a7 45%,#00afb9 70%,#fdfcdc)'],
    ['Abyss', 'linear-gradient(180deg,#000814,#001d3d 50%,#003566)'],
    ['Reef', 'linear-gradient(135deg,#0f4c75,#3282b8 50%,#bbe1fa)'],
    ['Wave', 'linear-gradient(120deg,#1e3c72,#2a5298 50%,#6dd5ed)'],
  ]],
  ['Neon', [
    ['Synthwave', 'linear-gradient(180deg,#0f0c29,#302b63 50%,#ff00cc)'],
    ['Cyber', 'linear-gradient(135deg,#000,#0ff 300%),linear-gradient(45deg,#f0f 0,transparent 60%)'],
    ['Arcade', 'linear-gradient(120deg,#12002f,#ff2a6d 45%,#05d9e8 80%)'],
    ['Laser', 'linear-gradient(150deg,#0a0a0a,#39ff14 200%)'],
  ]],
  ['Minimal', [
    ['Graphite', 'linear-gradient(160deg,#1c1c1e,#2c2c2e)'],
    ['Midnight', 'linear-gradient(160deg,#0b1020,#1a2240)'],
    ['Paper', 'linear-gradient(160deg,#d9d9d9,#f2f2f2)'],
    ['Slate', 'linear-gradient(160deg,#334155,#0f172a)'],
  ]],
  ['Nature', [
    ['Forest', 'linear-gradient(180deg,#0b3d2e,#1e6f50 50%,#9bd770)'],
    ['Meadow', 'linear-gradient(160deg,#134e5e,#71b280)'],
    ['Lavender', 'linear-gradient(160deg,#4b3f72,#c3aed6 60%,#f7e9f0)'],
    ['Autumn', 'linear-gradient(160deg,#3e1f0d,#a0522d 50%,#f4a259)'],
  ]],
];

let bgEl = null, bgUrl = null;
export async function applyBackground(sel = JSON.parse(localStorage.getItem('wolf.bg') || 'null')) {
  if (!bgEl) { bgEl = h('div', { id: 'wolf-bg' }); const app = document.getElementById('app'); (app || document.body).prepend(bgEl); }
  if (bgUrl) { URL.revokeObjectURL(bgUrl); bgUrl = null; }
  bgEl.innerHTML = '';
  bgEl.style.background = '';
  document.body.classList.toggle('wolf-has-bg', !!sel);
  if (!sel) return;
  if (sel.css) { bgEl.style.background = sel.css; bgEl.style.backgroundSize = '200% 200%'; bgEl.classList.add('drift'); return; }
  if (sel.file) {
    const r = await wolf.invoke('wolf:bg:read', sel.file).catch(() => null);
    if (!r) { localStorage.removeItem('wolf.bg'); document.body.classList.remove('wolf-has-bg'); return; }
    bgUrl = URL.createObjectURL(new Blob([r.data], { type: r.type }));
    bgEl.classList.remove('drift');
    bgEl.append(r.type.startsWith('video/') ? h('video', { src: bgUrl, autoplay: true, muted: true, loop: true, playsinline: true }) : h('img', { src: bgUrl }));
  }
}
function setBg(sel) { localStorage.setItem('wolf.bg', JSON.stringify(sel)); applyBackground(sel); notify('Background changed', '', { icon: 'image' }); }

/* ----------------------------------------------------------------- page */
// Personalize is a category of the launcher's own Settings (same look as the PS5's Settings: tabs on the
// left, rows on the right). settingsSchema.js adds it on Wolf TV and asks here for its tabs.
let router = null;
let cache = { uploads: [], phone: null, presence: {}, folders: null, status: {} };
const view = () => router && router.views && router.views.settings;
function redraw() { const v = view(); if (v && v.active && v.cat && v.cat.id === 'personalize' && v.mode === 'page') v.renderList(true); }
async function loadCu() {
  const [uploads, phone, presence, folders, status] = await Promise.all([
    wolf.invoke('wolf:bg:list').catch(() => []), wolf.invoke('wolf:phone:urls').catch(() => null), wolf.invoke('wolf:presence:status').catch(() => ({})),
    wolf.invoke('wolf:roms:folders').catch(() => null), wolf.invoke('wolf:status').catch(() => ({})),
  ]);
  cache = { uploads: uploads || [], phone, presence: presence || {}, folders, status: status || {} };
  redraw();
}
const curBg = () => JSON.parse(localStorage.getItem('wolf.bg') || 'null');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const qr = (svg, title, text) => ({ type: 'block', cls: 'wd-block', html: () => `<div class="cu-qr-row"><div class="cu-qr-img">${svg || ''}</div><div><b>${title}</b><span>${text}</span></div></div>` });

let sections = null;
export function customizeSections(r) {
  router = r || router;
  if (sections) return sections;
  sections = [
    { label: 'Profile Picture', onEnter: loadCu, items: () => [
      { type: 'block', cls: 'wd-block', html: () => `<div class="cu-av-row">${avatarHtml('cu-av-big')}</div>` },
      { type: 'action', label: 'Choose Picture', desc: 'Pick one of your pictures, upload one, or send it from your phone.', run: () => openAvatarPicker() },
    ] },
    { label: 'Background', onEnter: loadCu, items: () => {
      const cur = curBg();
      const items = [{ type: 'radio', label: 'Theme (Default)', get: () => !curBg(), set: () => { localStorage.removeItem('wolf.bg'); applyBackground(null); redraw(); } }];
      for (const [name, list] of COLLECTIONS) {
        items.push({ type: 'header', label: name });
        for (const [n, css] of list) items.push({ type: 'radio', label: n, get: () => same(curBg(), { css }), set: () => { setBg({ css }); redraw(); } });
      }
      items.push({ type: 'header', label: 'Yours' });
      for (const u of cache.uploads) items.push({ type: 'radio', label: u.name, get: () => same(curBg(), { file: u.file }), set: () => { setBg({ file: u.file }); redraw(); } });
      if (cache.phone) items.push(qr(cache.phone.uploadQr, 'Send from Your Phone', 'Scan with the phone’s camera (same Wi-Fi) and pick a photo or video.'));
      else items.push({ type: 'note', label: 'Your phone can send backgrounds once Wolf TV runs on the PC.' });
      void cur;
      return items;
    } },
    { label: 'Phone as Controller', onEnter: loadCu, items: () => (cache.phone
      ? [qr(cache.phone.remoteQr, 'Scan to Control Wolf TV', 'Choose “TV remote” or “Controller” (PS5 style). Turn the phone sideways for the controller. Same Wi-Fi as the TV.')]
      : [{ type: 'note', label: 'Available on the TV PC.' }]) },
    { label: 'Start-Up and Power', items: () => [
      { type: 'toggle', label: 'Intro', desc: 'The wolf and the controller when Wolf TV starts.', get: () => introEnabled(), set: (v) => localStorage.setItem('wolf.intro', v ? '1' : '0') },
      { type: 'choice', label: 'Standby', desc: 'Sleeps when nothing is used (never during games, calls or videos).', options: [{ value: '0', label: 'Never' }, { value: '15', label: '15 Minutes' }, { value: '30', label: '30 Minutes' }, { value: '60', label: '1 Hour' }, { value: '120', label: '2 Hours' }],
        get: () => localStorage.getItem('wolf.standby') || '30', set: (v) => { localStorage.setItem('wolf.standby', v); wolf.invoke('wolf:standby', +v); } },
    ] },
    { label: 'Discord Status', onEnter: loadCu, items: () => [
      { type: 'note', label: cache.presence.configured ? (cache.presence.connected ? 'Discord shows “Using Wolf TV” and what you play.' : 'Set up: it shows while the Discord app is open.') : 'Shows “Using Wolf TV · Playing Roblox” on your Discord profile while Discord is open. Create an app called “Wolf TV” at discord.com/developers and paste its Application ID here.' },
      { type: 'text', label: 'Application ID', placeholder: true, get: () => localStorage.getItem('wolf.discordId') || '', set: async (v) => { localStorage.setItem('wolf.discordId', String(v || '').trim()); const st = await wolf.invoke('wolf:presence:set', String(v || '').trim()); notify(st && st.configured ? 'Discord status saved' : 'Discord status off', '', { icon: 'discord' }); loadCu(); } },
    ] },
    { label: 'Wii and PS2 Games', onEnter: loadCu, items: () => [
      { type: 'note', label: 'Put copies of your own discs in these folders; they show up in Games with their cover.' },
      ...((cache.folders && cache.folders.defaults) || []).map((f) => ({ type: 'info', label: { wii: 'Wii', gc: 'GameCube', ps2: 'PS2' }[f.system] || f.system, value: f.dir })),
      { type: 'info', label: 'PS2 BIOS', value: cache.status.pcsx2Bios ? 'Found' : 'Missing', desc: cache.status.pcsx2Bios ? '' : 'PS2 games need the BIOS from your own PS2 (PCSX2’s “bios” folder).' },
    ] },
    { label: 'Camera and Activity', items: () => [
      { type: 'action', label: 'Test Camera', run: () => openCameraTest() },
      { type: 'action', label: 'Play Time This Week', run: () => openPlaytime() },
      ...(wrappedSeason() ? [{ type: 'action', label: `Your ${wrappedSeason()} in Review`, run: () => openWrapped() }] : []),
    ] },
  ];
  on('settings', redraw);
  return sections;
}

/** Open Personalize (Settings › Personalize). */
export function openCustomize({ section = null } = {}) {
  const r = router || (window.wolfTV && window.wolfTV.router);
  if (!r) return;
  router = r;
  r.open('settings', { category: 'personalize', ...(section ? { section } : {}) });
}
