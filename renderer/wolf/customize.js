// Wolf TV: Customize — one page for the whole TV, opening with a TV switching on.
// Backgrounds (collections + your own from the phone), the phone as a TV remote or a
// PS5-style controller, the intro, Discord status, standby, camera, game folders,
// play time and Year in Review.

import { h, openScreen, icon, sfx, wolf, notify, confirmDialog } from './ui.js';
import { openCameraTest } from './camtest.js';
import { openPlaytime, openWrapped, wrappedSeason } from './playtime.js';
import { introEnabled } from './intro.js';
import { activeProfileId, profiles, updateProfile, pickProfileImage } from '../js/profiles.js';
import { avatarHtml } from '../js/ui/avatar.js';

/* --------------------------------------------------------- profile picture */
// Pictures from the "Wolf TV Avatars" folder in Pictures (any images you saved), or one photo picked now.
async function setProfileImage(url) {
  if (!url) return;
  const id = activeProfileId();
  const old = profiles().find((p) => p.id === id);
  await updateProfile(id, { image: url });
  if (old && old.image && old.image !== url) window.api.removeProfileImage(old.image).catch(() => {});
  notify('Profile picture changed');
}
async function avatarSection(sec) {
  const me = h('div', { class: 'cu-av-me' });
  const drawMe = () => { me.innerHTML = avatarHtml('cu-av-big'); };
  drawMe();
  const lib = (await wolf.invoke('wolf:avatar:library').catch(() => null)) || { dir: '', files: [] };
  const pick = (file) => {
    const img = h('img', { alt: '', draggable: 'false' });
    wolf.invoke('wolf:avatar:read', file).then((r) => { if (r) img.src = URL.createObjectURL(new Blob([r.data], { type: r.type })); }).catch(() => {});
    return h('button', { class: 'wf cu-av', onclick: async () => { await setProfileImage(await wolf.invoke('wolf:avatar:use', file)); drawMe(); } }, img);
  };
  const upload = h('button', { class: 'wf cu-av cu-av-up', onclick: async () => {
    // The preview in a browser has its own file picker; on the TV, the launcher's file browser.
    if (wolf.previewPickImage) await setProfileImage(await wolf.previewPickImage());
    else await pickProfileImage(activeProfileId());
    drawMe();
  } }, h('span', { html: icon('image') }), h('span', {}, 'Upload photo'));
  const plain = h('button', { class: 'wf cu-av cu-av-up', onclick: async () => {
    const id = activeProfileId();
    const old = profiles().find((p) => p.id === id);
    await updateProfile(id, { image: null });
    if (old && old.image) window.api.removeProfileImage(old.image).catch(() => {});
    drawMe();
    notify('Profile picture removed');
  } }, h('span', { html: icon('user') }), h('span', {}, 'No picture'));
  return sec('Profile picture',
    h('div', { class: 'cu-av-wrap' }, me, h('div', { class: 'cu-av-grid' }, upload, ...lib.files.map(pick), plain)),
    h('div', { class: 'cu-note', 'data-copy': lib.dir }, lib.files.length
      ? `Add more by saving pictures into: ${lib.dir}`
      : `Save the pictures you like into this folder and they show up here: ${lib.dir}`));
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
function setBg(sel) { localStorage.setItem('wolf.bg', JSON.stringify(sel)); applyBackground(sel); notify('Background changed'); }

/* ----------------------------------------------------------------- page */
export async function openCustomize({ section = null } = {}) {
  const tv = h('div', { class: 'cu-tv' }, h('div', { class: 'cu-tv-screen' }, h('div', { class: 'cu-tv-glow' })), h('div', { class: 'cu-tv-stand' }));
  const body = h('div', { class: 'cu-body' });
  const root = h('div', { class: 'wolf-layer page-layer cu-layer' }, h('div', { class: 'wp-page cu-page' }, h('div', { class: 'cu-hero' }, tv, h('div', {}, h('div', { class: 'wp-title' }, 'Customize your TV'), h('div', { class: 'wp-sub' }, 'Backgrounds, your phone, the intro and more.'))), body));
  const scr = openScreen(root, { focusFirst: false });
  sfx.optionsOpen && sfx.optionsOpen();
  requestAnimationFrame(() => root.classList.add('tv-on'));

  const sec = (title, ...kids) => h('section', { class: 'cu-sec' }, h('h3', {}, title), ...kids);
  const current = JSON.parse(localStorage.getItem('wolf.bg') || 'null');

  body.append(await avatarSection(sec));

  // Backgrounds
  const uploads = await wolf.invoke('wolf:bg:list').catch(() => []);
  const phone = await wolf.invoke('wolf:phone:urls').catch(() => null);
  const swatch = (name, sel, style) => h('button', { class: `wf cu-sw${current && JSON.stringify(current) === JSON.stringify(sel) ? ' on' : ''}`, onclick: (e) => { body.querySelectorAll('.cu-sw.on').forEach((x) => x.classList.remove('on')); e.currentTarget.classList.add('on'); setBg(sel); } },
    h('span', { class: 'cu-sw-img', style }), h('span', { class: 'cu-sw-n' }, name));
  body.append(sec('Background',
    h('div', { class: 'cu-row' }, h('button', { class: `wf cu-sw${!current ? ' on' : ''}`, onclick: () => { localStorage.removeItem('wolf.bg'); applyBackground(null); notify('Back to the theme background'); } }, h('span', { class: 'cu-sw-img theme', html: icon('sparkle') }), h('span', { class: 'cu-sw-n' }, 'Theme (default)'))),
    ...COLLECTIONS.map(([name, list]) => h('div', { class: 'cu-coll' }, h('div', { class: 'cu-coll-n' }, name), h('div', { class: 'cu-row' }, ...list.map(([n, css]) => swatch(n, { css }, { background: css }))))),
    h('div', { class: 'cu-coll' }, h('div', { class: 'cu-coll-n' }, 'Yours'), h('div', { class: 'cu-row' },
      ...uploads.map((u) => swatch(u.name, { file: u.file }, { background: u.video ? '#222' : '#333' })),
      phone ? h('div', { class: 'wf cu-qr', 'data-copy': phone.upload }, h('div', { class: 'cu-qr-img', html: phone.uploadQr }), h('div', {}, h('b', {}, 'Send from your phone'), h('span', {}, 'Scan with the phone camera (same Wi-Fi) and pick a photo or video'))) : h('div', { class: 'cu-note' }, 'Your phone can send backgrounds once Wolf TV runs on the PC.')))));
  // fill upload previews
  for (const [k, u] of uploads.entries()) {
    if (u.video) continue;
    wolf.invoke('wolf:bg:read', u.file).then((r) => { if (!r) return; const el = body.querySelectorAll('.cu-coll:last-of-type .cu-sw .cu-sw-img')[k]; if (el) el.style.background = `center/cover url(${URL.createObjectURL(new Blob([r.data], { type: r.type }))})`; }).catch(() => {});
  }

  // Phone as a controller
  body.append(sec('Your phone as a controller',
    phone ? h('div', { class: 'cu-row' }, h('div', { class: 'wf cu-qr big', 'data-copy': phone.remote }, h('div', { class: 'cu-qr-img', html: phone.remoteQr }),
      h('div', {}, h('b', {}, 'Scan to control Wolf TV'), h('span', {}, 'Choose "TV remote" or "Controller" (PS5 style). It goes full screen; turn the phone sideways for the controller. Same Wi-Fi as the TV.')))) : h('div', { class: 'cu-note' }, 'Available on the TV PC.')));

  // Options
  const toggle = (label, desc, get, set) => {
    const el = h('button', { class: 'wf cu-opt', onclick: () => { set(!get()); el.classList.toggle('on', get()); el.querySelector('.cu-opt-v').textContent = get() ? 'On' : 'Off'; sfx[get() ? 'toggleOn' : 'toggleOff']?.call(sfx); } },
      h('span', { class: 'cu-opt-t' }, h('b', {}, label), h('span', {}, desc)), h('span', { class: 'cu-opt-v' }, get() ? 'On' : 'Off'));
    el.classList.toggle('on', get());
    return el;
  };
  const choice = (label, desc, options, get, set) => {
    const el = h('button', { class: 'wf cu-opt', onclick: () => { const i = options.findIndex(([v]) => v === get()); const n = options[(i + 1) % options.length]; set(n[0]); el.querySelector('.cu-opt-v').textContent = n[1]; } },
      h('span', { class: 'cu-opt-t' }, h('b', {}, label), h('span', {}, desc)), h('span', { class: 'cu-opt-v' }, (options.find(([v]) => v === get()) || options[0])[1]));
    return el;
  };
  const presence = await wolf.invoke('wolf:presence:status').catch(() => ({}));
  const idBox = h('input', { class: 'cu-input', placeholder: 'Discord Application ID', value: localStorage.getItem('wolf.discordId') || '' });
  body.append(sec('Start-up and power',
    toggle('Intro', 'The wolf and the controller when Wolf TV starts', () => introEnabled(), (v) => localStorage.setItem('wolf.intro', v ? '1' : '0')),
    choice('Standby', 'Sleep when nothing is used (not during games, calls or videos)', [['0', 'Never'], ['15', '15 min'], ['30', '30 min'], ['60', '1 hour'], ['120', '2 hours']],
      () => localStorage.getItem('wolf.standby') || '30', (v) => { localStorage.setItem('wolf.standby', v); wolf.invoke('wolf:standby', +v); })));
  body.append(sec('Discord status',
    h('div', { class: 'cu-note' }, presence.configured ? (presence.connected ? 'Discord shows "Using Wolf TV" and what you play.' : 'Set up: it shows while the Discord app is open.') : 'Shows "Using Wolf TV · Playing Roblox" on your Discord profile, only while Discord is open. Create an app called "Wolf TV" at discord.com/developers, copy its Application ID and paste it here (or type it from your phone).'),
    h('div', { class: 'cu-row' }, h('label', { class: 'wf cu-field', onclick: () => idBox.focus() }, idBox), h('button', { class: 'wf wbtn', onclick: async () => { localStorage.setItem('wolf.discordId', idBox.value.trim()); const st = await wolf.invoke('wolf:presence:set', idBox.value.trim()); notify(st.configured ? 'Discord status saved' : 'Discord status off'); } }, 'Save'))));
  const folders = await wolf.invoke('wolf:roms:folders').catch(() => null);
  const status = await wolf.invoke('wolf:status').catch(() => ({}));
  body.append(sec('Wii and PS2 games',
    h('div', { class: 'cu-note', 'data-copy': folders ? folders.defaults.map((f) => f.dir).join('\n') : '' }, 'Put copies of your own discs in these folders; they show up in Games with their cover, like any game:'),
    h('div', { class: 'cu-folders' }, ...(folders ? folders.defaults : []).map((f) => h('div', { class: 'wf cu-folder', 'data-copy': f.dir }, h('span', { html: icon('folder') }), h('b', {}, { wii: 'Wii', gc: 'GameCube', ps2: 'PS2' }[f.system]), h('code', {}, f.dir)))),
    h('div', { class: `cu-note ${status.pcsx2Bios ? '' : 'warn'}` }, status.pcsx2Bios ? 'PS2 BIOS found.' : 'PS2 games also need the BIOS from your own PS2 console (PCSX2\'s "bios" folder). Wii and GameCube games need nothing else.')));
  body.append(sec('Camera',
    h('div', { class: 'cu-row' }, h('button', { class: 'wf wbtn', onclick: () => openCameraTest() }, h('span', { html: icon('camera') }), 'Test camera'))));
  body.append(sec('Your activity',
    h('div', { class: 'cu-row' }, h('button', { class: 'wf wbtn', onclick: () => openPlaytime() }, h('span', { html: icon('clock') }), 'Play time this week'),
      wrappedSeason() ? h('button', { class: 'wf wbtn primary', onclick: () => openWrapped() }, h('span', { html: icon('sparkle') }), `See your ${wrappedSeason()}`) : null)));
  scr.refocus();
  if (section) { const el = [...body.querySelectorAll('h3')].find((x) => x.textContent === section); if (el) el.scrollIntoView(); }
}
