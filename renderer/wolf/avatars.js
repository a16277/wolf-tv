// Wolf TV: Profile picture — pick from the pictures in "Wolf TV Avatars" (Pictures folder),
// send new ones from the phone with the QR code (they appear here as they arrive), upload
// one, or go back to the initial. Opened from Settings › Users and Accounts › Profile, the
// welcome screen's profile options and Customize.

import { h, openScreen, icon, sfx, wolf, notify } from './ui.js';
import { activeProfileId, profiles, updateProfile, pickProfileImage } from '../js/profiles.js';
import { avatarHtml } from '../js/ui/avatar.js';

async function setImage(id, url) {
  if (!url) return false;
  const old = profiles().find((p) => p.id === id);
  await updateProfile(id, { image: url });
  if (old && old.image && old.image !== url) window.api.removeProfileImage(old.image).catch(() => {});
  return true;
}

export async function openAvatarPicker(profileId = activeProfileId()) {
  const prof = () => profiles().find((p) => p.id === profileId) || null;
  const me = h('div', { class: 'av-me' });
  const meName = h('div', { class: 'av-me-name' });
  const drawMe = () => { const p = prof(); me.innerHTML = avatarHtml('av-big', p ? { name: p.name, avatar: p.avatar, image: p.image } : null); meName.textContent = p ? p.name : ''; };
  drawMe();

  const grid = h('div', { class: 'av-grid' });
  const note = h('div', { class: 'cu-note av-note' });
  const shown = new Set();
  const urls = new Map();
  const pick = (file, fresh) => {
    const img = h('img', { alt: '', draggable: 'false' });
    wolf.invoke('wolf:avatar:read', file).then((r) => { if (r) { const u = URL.createObjectURL(new Blob([r.data], { type: r.type })); urls.set(file, u); img.src = u; } }).catch(() => {});
    const el = h('button', { class: `wf av-pic${fresh ? ' fresh' : ''}`, onclick: async () => {
      if (await setImage(profileId, await wolf.invoke('wolf:avatar:use', file))) { drawMe(); notify('Profile picture changed', '', { icon: 'user' }); }
    } }, img);
    return el;
  };
  const upload = h('button', { class: 'wf av-pic av-act', onclick: async () => {
    // The preview in a browser has its own file picker; on the TV, the launcher's file browser.
    const url = wolf.previewPickImage ? await wolf.previewPickImage() : null;
    if (wolf.previewPickImage) { if (await setImage(profileId, url)) notify('Profile picture changed'); }
    else await pickProfileImage(profileId);
    drawMe();
  } }, h('span', { html: icon('image') }), h('span', {}, 'Upload photo'));
  const plain = h('button', { class: 'wf av-pic av-act', onclick: async () => {
    const old = prof();
    await updateProfile(profileId, { image: null });
    if (old && old.image) window.api.removeProfileImage(old.image).catch(() => {});
    drawMe();
    notify('Profile picture removed', '', { icon: 'user' });
  } }, h('span', { html: icon('user') }), h('span', {}, 'No picture'));
  grid.append(upload, plain);

  const fill = async (first) => {
    const lib = (await wolf.invoke('wolf:avatar:library').catch(() => null)) || { dir: '', files: [] };
    const added = lib.files.filter((f) => !shown.has(f));
    // Newest uploads go first (after the two buttons); on first fill keep the folder order.
    for (const f of first ? added : added.reverse()) {
      shown.add(f);
      const el = pick(f, !first);
      if (first) grid.append(el); else plain.after(el);
    }
    if (!first && added.length) { notify(added.length > 1 ? `${added.length} new pictures` : 'New picture', 'Sent from your phone', { icon: 'image' }); sfx.notify && sfx.notify(); }
    note.textContent = lib.files.length ? `Pictures in ${lib.dir}` : `No pictures yet. Send some from your phone, or save them into ${lib.dir}`;
    note.dataset.copy = lib.dir;
    scr.refocus();
  };

  const phone = await wolf.invoke('wolf:phone:urls').catch(() => null);
  const qr = phone && phone.avatarQr
    ? h('div', { class: 'wf av-qr', 'data-copy': phone.avatar }, h('div', { class: 'av-qr-img', html: phone.avatarQr }),
      h('div', { class: 'av-qr-t' }, h('b', {}, 'Send from your phone'), h('span', {}, 'Scan with the phone camera (same Wi-Fi), pick one or more pictures. They show up here.')))
    : h('div', { class: 'av-qr off' }, h('div', { class: 'av-qr-t' }, h('b', {}, 'Send from your phone'), h('span', {}, 'Available when Wolf TV runs on the TV.')));

  const root = h('div', { class: 'wolf-layer page-layer av-layer' }, h('div', { class: 'wp-page av-page' },
    h('div', { class: 'av-top' }, h('div', { class: 'av-me-wrap' }, me, meName), qr),
    h('div', { class: 'wp-title av-title' }, 'Profile picture'),
    grid, note));
  const off = wolf.on((e) => { if (e && e.type === 'avatar-added') fill(false); });
  const timer = setInterval(() => fill(false), 2500);
  const scr = openScreen(root, { onClose: () => { clearInterval(timer); if (typeof off === 'function') off(); urls.forEach((u) => URL.revokeObjectURL(u)); } });
  sfx.optionsOpen && sfx.optionsOpen();
  await fill(true);
}
