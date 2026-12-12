// Wolf TV: Wolf Store — apps and games for the TV, with the controller.
//   Discover   a rotating featured banner and shelves (popular, cloud, free games, retro…)
//   Games / Apps / Watch & Listen   our picks, then everything Flathub has (paged)
//   Library    what's installed: update, open, remove; "Update all"
//   Search     anything on Flathub
// An app's page has its trailer, big screenshots, what's new and Install / Open / Update / Remove.
// Flathub apps are installed with `flatpak --user` (no password); web apps (Netflix, Fortnite on
// Xbox Cloud Gaming…) become launcher entries that open the browser full screen.

import { h, openScreen, icon, sfx, wolf, notify } from './ui.js';
import { storeBag } from './logo.js';
import { CATALOG, BY_ID, FEATURED, DISCOVER, BUILT_IN, useWindowsCatalog, useLinuxCatalog, addSteamCharts, steamEntry } from './catalog.js';
import { playVideo as play } from './player.js';

const playVideo = (id, vid) => play(vid, { title: nameOf(id), subtitle: 'Trailer', image: (BY_ID.get(id) || {}).icon || null });

export const STORE_SVG = storeBag();

/* ------------------------------------------------------------------ data */
const info = new Map(); // id -> Promise<details>
function details(id) {
  if (!info.has(id)) {
    const e = BY_ID.get(id);
    info.set(id, /^(web|win|steam|epic):/.test(id)
      ? Promise.resolve({ id, name: e.name, summary: e.blurb, icon: e.icon, developer: '', screenshots: [], blocks: [] })
      : wolf.invoke('wolf:store:app', id).catch(() => null));
  }
  return info.get(id);
}
const names = new Map();
const nameOf = (id) => (BY_ID.get(id) && BY_ID.get(id).name) || names.get(id) || id.split('.').pop();

let installed = new Set();
let updates = new Set();
const jobs = new Map(); // id -> { kind, pct }
const watchers = new Set();
const changed = (id) => watchers.forEach((fn) => { try { fn(id); } catch {} });

async function iconOf(id) { const e = BY_ID.get(id); if (e && e.icon) return e.icon; const d = await details(id); return d && d.icon; }

wolf.on(async (e) => {
  if (e && e.type === 'store-changed') { await refresh(); changed('*'); return; }
  if (!e || e.type !== 'store-progress') return;
  if (e.done) {
    jobs.delete(e.id);
    const image = await iconOf(e.id).catch(() => null);
    if (e.error) notify(e.kind === 'install' ? 'Couldn’t install' : e.kind === 'update' ? 'Couldn’t update' : 'Couldn’t remove', `${nameOf(e.id)}: ${e.error}`, { icon: 'close', image, error: true });
    else if (e.kind === 'install') { installed.add(e.id); notify('Installed', `${nameOf(e.id)} is ready.`, { icon: 'check', image }); }
    else if (e.kind === 'update') { updates.delete(e.id); notify('Updated', nameOf(e.id), { icon: 'check', image }); }
    else { installed.delete(e.id); updates.delete(e.id); notify('Removed', nameOf(e.id), { icon: 'trash', image }); }
  } else jobs.set(e.id, { kind: e.kind, pct: e.pct || 0 });
  changed(e.id);
});

async function refresh() {
  const [list, ups] = await Promise.all([wolf.invoke('wolf:store:installed').catch(() => null), wolf.invoke('wolf:store:updates').catch(() => null)]);
  if (Array.isArray(list)) installed = new Set(list);
  if (Array.isArray(ups)) updates = new Set(ups);
  for (const j of (await wolf.invoke('wolf:store:jobs').catch(() => null)) || []) jobs.set(j.id, j);
}

function state(id) {
  const j = jobs.get(id);
  if (j) return { busy: true, label: j.kind === 'install' ? `Installing ${j.pct || 0}%` : j.kind === 'update' ? `Updating ${j.pct || 0}%` : 'Removing…', pct: j.pct || 0 };
  if (updates.has(id)) return { label: 'Update available', update: true, has: true };
  if (BUILT_IN.has(id)) return { label: 'Comes with Wolf TV', has: true, builtIn: true };
  if (installed.has(id)) return { label: 'Installed', has: true };
  return { label: '' };
}

/* ------------------------------------------------------------- actions */
async function install(id) {
  if (jobs.has(id)) return;
  const e = BY_ID.get(id) || {};
  jobs.set(id, { kind: 'install', pct: 0 }); changed(id);
  notify(e.steam ? 'Steam' : 'Downloading', e.steam ? (e.paid ? `Steam opens ${nameOf(id)}'s page to buy it.` : `Steam opens to install ${nameOf(id)}.`) : `${nameOf(id)} is installing. You can keep using Wolf TV.`, { icon: 'download', image: await iconOf(id).catch(() => null) });
  const d = await details(id).catch(() => null);
  wolf.invoke('wolf:store:install', id, { name: nameOf(id), url: e.url || null, tab: e.tab || (d && (d.categories || []).includes('Game') ? 'games' : null), icon: e.icon || (d && d.icon) || null, tvAgent: !!e.tvAgent, paid: !!e.paid, art: e.video ? `https://i.ytimg.com/vi/${e.video}/maxresdefault.jpg` : d && d.screenshots && d.screenshots[0] });
}
function update(id) {
  if (jobs.has(id)) return;
  jobs.set(id, { kind: 'update', pct: 0 }); changed(id);
  wolf.invoke('wolf:store:update', id);
}
function remove(id) {
  if (jobs.has(id)) return;
  jobs.set(id, { kind: 'uninstall', pct: 0 }); changed(id);
  wolf.invoke('wolf:store:uninstall', id);
}
async function open(id) {
  if (await wolf.invoke('wolf:store:launch', id)) notify(`Opening ${nameOf(id)}`, '', { icon: 'play', image: await iconOf(id).catch(() => null) });
}

/* -------------------------------------------------------------- pictures */
// A picture from the internet: straight, and if the screen can't load it, through Wolf TV's
// main side instead (which also writes down why it failed, for Developer Mode).
const picCache = new Map();
export function loadPic(url) {
  if (!url) return Promise.resolve(null);
  if (picCache.has(url)) return picCache.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ src: url, w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = async () => {
      const data = await wolf.invoke('wolf:img', url).catch(() => null);
      if (!data) { resolve(null); return; }
      const again = new Image();
      again.onload = () => resolve({ src: data, w: again.naturalWidth, h: again.naturalHeight });
      again.onerror = () => resolve(null);
      again.src = data;
    };
    img.src = url;
  });
  picCache.set(url, p);
  p.then((r) => {
    if (r) { picStats.ok++; return; }
    setTimeout(() => picCache.delete(url), 60000);
    // Nothing loads at all: say why it usually is (no internet, or the PC's clock is wrong,
    // which makes every secure site fail).
    if (++picStats.bad >= 6 && !picStats.ok && !picStats.told) {
      picStats.told = true;
      notify('Pictures can’t load', 'Check the internet connection and the PC’s date and time (Quick Settings).', { icon: 'close', error: true });
    }
  });
  return p;
}
const picStats = { ok: 0, bad: 0, told: false };
function setBg(el, url) {
  if (!url) return Promise.resolve(false);
  return loadPic(url).then((r) => { if (r) el.style.backgroundImage = `url("${r.src}")`; return !!r; });
}

/* ----------------------------------------------------------------- tiles */
function face(id, big = false) {
  const e = BY_ID.get(id);
  const el = h('div', { class: `ws-face${big ? ' big' : ''}` });
  el.append(h('span', { class: 'ws-letter' }, nameOf(id)[0]));
  const show = (url, own) => loadPic(url).then((r) => {
    if (!r) return false;
    if (own) el.classList.add('appicon');
    el.innerHTML = '';
    el.append(h('img', { src: r.src, alt: '', draggable: 'false' }));
    return true;
  });
  (e && e.icon ? show(e.icon, true) : Promise.resolve(false))
    .then((ok) => ok || details(id).then((d) => d && d.icon && show(d.icon, false)))
    // (No icon of its own and none on Flathub: its App Store icon)
    .then((ok) => ok || (e && e.appstore ? wolf.invoke('wolf:store:appstore', e.appstore).then((a) => a && a.icon && show(a.icon, true)) : false))
    .catch(() => {});
  if (e && e.cover) el.classList.add('cover');
  return el;
}

function tile(id, { sub = null } = {}) {
  const e = BY_ID.get(id);
  const st = h('div', { class: 'ws-st' });
  const bar = h('div', { class: 'ws-bar' }, h('i'));
  const el = h('button', { class: 'wf ws-tile', 'data-id': id, onclick: () => openApp(id) },
    h('div', { class: 'ws-card' }, face(id), bar, e && e.cloud ? h('span', { class: 'ws-tag' }, 'Cloud') : null, h('span', { class: 'ws-check', html: icon('check') })),
    h('div', { class: 'ws-n' }, nameOf(id)), st);
  let summary = sub || (e && e.blurb) || '';
  const draw = () => {
    const s = state(id);
    st.textContent = s.label || summary;
    st.classList.toggle('on', !!s.label);
    el.classList.toggle('busy', !!s.busy);
    el.classList.toggle('has', !!s.has && !s.busy);
    bar.firstChild.style.width = s.busy ? `${Math.max(4, s.pct)}%` : '0';
  };
  if (!summary) details(id).then((d) => { summary = (d && d.summary) || ''; draw(); });
  draw();
  el._draw = draw;
  return el;
}

const shelf = (title, ids, opts) => h('section', { class: 'ws-sec' }, h('h3', {}, title), h('div', { class: 'ws-row-list' }, ...ids.map((id) => tile(id, opts))));
const pickIds = (sel) => (typeof sel === 'function' ? CATALOG.filter(sel).map((e) => e.id) : sel.filter((id) => BY_ID.has(id) || BUILT_IN.has(id)));

/** A shelf that pages through a Flathub list ("Load more" at its end). */
function flathubShelf(title, list, onLoad) {
  const row = h('div', { class: 'ws-row-list' });
  const more = h('button', { class: 'wf ws-more', onclick: () => load() }, h('span', { html: icon('plus') }), h('span', {}, 'Load more'));
  let page = 0, total = Infinity, busy = false;
  const load = async () => {
    if (busy || page * 30 >= total) return;
    busy = true; more.classList.add('disabled');
    const r = await wolf.invoke('wolf:store:collection', list, ++page).catch(() => null);
    busy = false; more.classList.remove('disabled');
    if (!r) return;
    total = r.total || 0;
    for (const a of r.hits) {
      if (BY_ID.has(a.id) || BUILT_IN.has(a.id) || (a.sub || []).includes('Emulator')) continue;
      names.set(a.id, a.name);
      if (!info.has(a.id)) info.set(a.id, wolf.invoke('wolf:store:app', a.id).catch(() => ({ ...a, screenshots: [], blocks: [] })));
      more.before(tile(a.id, { sub: a.summary }));
    }
    if (page * 30 >= total) more.remove();
    onLoad && onLoad();
  };
  row.append(more);
  load();
  return h('section', { class: 'ws-sec' }, h('h3', {}, title), row);
}

/* ----------------------------------------------------------- the store */
const TABS = [['discover', 'Discover'], ['games', 'Games'], ['watch', 'Watch & Listen'], ['apps', 'Social'], ['library', 'Library']];

const WINDOWS = wolf.platform === 'win32';
let winReady = null;
let storeOpen = null;
export async function openWolfStore(opts = {}) {
  // Only one store at a time (pressing it again while it opens does nothing).
  if (storeOpen) return;
  storeOpen = true;
  try { await openStore(opts); } catch (err) { storeOpen = null; console.error('[wolf store]', err); }
}
async function openStore({ tab = 'discover' } = {}) {
  // (Windows: Steam's charts too; the first time they take a few seconds, then they're kept)
  if (WINDOWS) await (winReady = winReady || wolf.invoke('wolf:store:supported').then(useWindowsCatalog)
    .then(() => Promise.race([wolf.invoke('wolf:store:steamCatalog').then(addSteamCharts), new Promise((r) => setTimeout(r, 4000))])).catch(() => {}));
  else if (!winReady) { winReady = true; useLinuxCatalog(); }
  // The store opens straight away; what's installed / has updates fills in when it's known.
  refresh().then(() => changed('*'));
  const body = h('div', { class: 'ws-body' });
  const tabsEl = h('div', { class: 'ws-tabs' });
  const searchBox = h('input', { class: 'ws-search-in', placeholder: 'Search', spellcheck: 'false' });
  const search = h('label', { class: 'wf ws-search', onclick: () => searchBox.focus() }, h('span', { html: icon('search') }), searchBox);
  let current = null, rotate = null, scr = null;

  const show = (name) => {
    if (current === name) return;
    current = name;
    clearInterval(rotate);
    tabsEl.querySelectorAll('.ws-tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
    body.innerHTML = '';
    ({ discover, games, apps, watch, library, results })[name]();
    if (scr) scr.refocus();
  };
  for (const [k, label] of TABS) tabsEl.append(h('button', { class: 'wf ws-tab', 'data-tab': k, onclick: () => { sfx.select && sfx.select(); show(k); } }, label));

  /* Discover */
  function discover() {
    const slides = FEATURED.map((id) => BY_ID.get(id)).filter(Boolean);
    let i = 0;
    const bg = h('div', { class: 'ws-hero-bg' });
    const logo = h('div', { class: 'ws-hero-icon' });
    const nm = h('div', { class: 'ws-hero-n' });
    const tx = h('div', { class: 'ws-hero-s' });
    const cta = h('span', { class: 'ws-hero-cta' });
    const dots = h('div', { class: 'ws-dots' }, ...slides.map(() => h('i')));
    const hero = h('button', { class: 'wf ws-hero', onclick: () => openApp(slides[i].id) }, bg,
      h('div', { class: 'ws-hero-text' }, h('div', { class: 'ws-hero-k' }, 'Featured'), logo, nm, tx, cta), dots);
    const paint = async () => {
      const e = slides[i];
      hero.classList.remove('in'); void hero.offsetWidth; hero.classList.add('in');
      nm.textContent = e.name;
      tx.textContent = e.blurb;
      cta.textContent = installed.has(e.id) ? 'Open' : e.cloud ? 'Play now' : 'Get it';
      logo.innerHTML = ''; logo.append(face(e.id, true));
      [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
      const d = await details(e.id);
      const pic = e.video ? `https://i.ytimg.com/vi/${e.video}/maxresdefault.jpg` : (d && d.screenshots && d.screenshots[0]) || '';
      if (slides[i] !== e) return;
      bg.style.backgroundImage = '';
      if (pic) loadPic(pic).then((r) => { if (r && slides[i] === e) bg.style.backgroundImage = `url("${r.src}")`; });
    };
    hero._step = (d) => { i = (i + d + slides.length) % slides.length; paint(); };
    paint();
    rotate = setInterval(() => { if (!hero.classList.contains('focused')) hero._step(1); }, 7000);
    body.append(hero, ...DISCOVER.map(([t, sel]) => shelf(t, pickIds(sel))));
  }
  /* Games, Apps, Watch */
  function games() {
    body.append(
      shelf('Top games', pickIds((e) => e.tab === 'games' && !e.cloud && !e.steam)),
      ...(WINDOWS ? DISCOVER.filter(([t]) => /Steam|Free to play|Game stores|Emulators/.test(t)).map(([t, sel]) => shelf(t, pickIds(sel))) : []),
      shelf('Play from the cloud', pickIds((e) => e.cloud)),
      ...(WINDOWS ? [] : [flathubShelf('More games', 'category/Game')]));
  }
  function apps() {
    body.append(shelf('Chat and friends', pickIds((e) => e.tab === 'apps')));
  }
  function watch() {
    const music = (e) => /music|spotify/i.test(e.id);
    body.append(shelf('Watch', pickIds((e) => e.tab === 'watch' && !music(e))), shelf('Listen', pickIds((e) => e.tab === 'watch' && music(e))));
  }
  /* Library: updates and what's installed */
  function library() {
    const ids = [...new Set([...BUILT_IN, ...[...installed].filter((id) => BY_ID.has(id) || BUILT_IN.has(id) || names.has(id) || /^web:/.test(id))])];
    const ups = ids.filter((id) => updates.has(id));
    const row = (id) => {
      const st = h('span', { class: 'wl-st' });
      const btnMain = h('button', { class: 'wf wbtn wl-b' });
      const btnDel = h('button', { class: 'wf wbtn wl-b', onclick: () => remove(id) }, h('span', { html: icon('trash') }), 'Remove');
      const r = h('div', { class: 'wl-row', 'data-id': id }, h('button', { class: 'wf wl-app', onclick: () => openApp(id) }, face(id), h('span', { class: 'wl-t' }, h('span', { class: 'wl-n' }, nameOf(id)), st)), btnMain, btnDel);
      r._draw = () => {
        const s = state(id);
        st.textContent = s.label;
        st.classList.toggle('up', !!s.update);
        btnMain.innerHTML = '';
        if (s.update) { btnMain.append(h('span', { html: icon('download') }), 'Update'); btnMain.onclick = () => update(id); }
        else { btnMain.append(h('span', { html: icon('play') }), 'Open'); btnMain.onclick = () => open(id); }
        btnMain.classList.toggle('disabled', !!s.busy); btnDel.classList.toggle('disabled', !!s.busy);
        btnDel.hidden = !!s.builtIn;
      };
      r._draw();
      return r;
    };
    const auto = h('button', { class: 'wf wbtn', onclick: async () => {
      const on = await wolf.invoke('wolf:store:autoUpdate', !auto.dataset.on).catch(() => null);
      auto.dataset.on = on ? '1' : '';
      auto.lastChild.textContent = `Automatic updates: ${on ? 'On' : 'Off'}`;
      notify(on ? 'Apps update automatically' : 'Automatic updates off', on ? 'New versions install in the background.' : '', { icon: 'refresh' });
    } }, h('span', { html: icon('refresh') }), h('span', {}, 'Automatic updates: On'));
    body.append(h('div', { class: 'wl-head' }, h('h3', {}, ups.length ? `${ups.length} update${ups.length > 1 ? 's' : ''} available` : 'Everything is up to date'),
      ups.length ? h('button', { class: 'wf wbtn primary', onclick: () => ups.forEach(update) }, h('span', { html: icon('download') }), 'Update all') : null,
      h('button', { class: 'wf wbtn', onclick: async () => { await refresh(); current = null; show('library'); notify('Checked for updates', '', { icon: 'refresh' }); } }, h('span', { html: icon('refresh') }), 'Check again'),
      auto));
    wolf.invoke('wolf:store:autoUpdate').then((on) => { auto.dataset.on = on ? '1' : ''; auto.lastChild.textContent = `Automatic updates: ${on === false ? 'Off' : 'On'}`; }).catch(() => {});
    if (!ids.length) body.append(h('div', { class: 'ws-note' }, 'Nothing installed yet. Find something in Discover.'));
    body.append(h('div', { class: 'wl-list' }, ...[...ups, ...ids.filter((id) => !updates.has(id)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)))].map(row)));
  }
  /* Search */
  let q = '';
  async function results() {
    const grid = h('div', { class: 'ws-grid' }, h('div', { class: 'ws-note' }, 'Searching…'));
    body.append(h('section', { class: 'ws-sec' }, h('h3', {}, `Results for “${q}”`), grid));
    const mine = CATALOG.filter((e) => e.name.toLowerCase().includes(q.toLowerCase())).map((e) => e.id);
    const list = WINDOWS ? [] : await wolf.invoke('wolf:store:search', q).catch(() => []);
    const steam = WINDOWS ? await wolf.invoke('wolf:store:steamSearch', q).catch(() => []) : [];
    if (current !== 'results') return;
    grid.innerHTML = '';
    const ids = [...mine];
    for (const g of steam || []) { const e = steamEntry(g); if (!ids.includes(e.id)) ids.push(e.id); }
    const fits = (a) => (a.main || []).some((c) => /^(game|audiovideo)$/i.test(c)) || (a.sub || []).some((c) => /^(InstantMessaging|Chat|Music|Player|TV|Video)$/.test(c));
    for (const a of list || []) if (!ids.includes(a.id) && fits(a) && !(a.sub || []).includes('Emulator')) { ids.push(a.id); names.set(a.id, a.name); if (!info.has(a.id)) info.set(a.id, wolf.invoke('wolf:store:app', a.id).catch(() => ({ ...a, screenshots: [], blocks: [] }))); }
    if (!ids.length) grid.append(h('div', { class: 'ws-note' }, 'Nothing found. Try another name.'));
    for (const id of ids) grid.append(tile(id));
    scr.refocus();
  }
  let timer = null;
  const doSearch = () => { q = searchBox.value.trim(); if (!q) return; current = null; show('results'); };
  searchBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(doSearch, 500); });
  searchBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); doSearch(); } });

  const root = h('div', { class: 'wolf-layer page-layer ws-layer' }, h('div', { class: 'wp-page ws-page' },
    h('header', { class: 'ws-head' }, h('div', { class: 'ws-logo', html: STORE_SVG }), h('div', { class: 'wst-title' }, 'Wolf Store'), tabsEl, search),
    body));
  const onChange = (id) => {
    root.querySelectorAll(id === '*' ? '[data-id]' : `[data-id="${CSS.escape(id)}"]`).forEach((t) => t._draw && t._draw());
    if (current === 'library' && !jobs.has(id)) { current = null; show('library'); }
  };
  watchers.add(onChange);
  scr = openScreen(root, {
    focusFirst: false,
    onClose: () => { watchers.delete(onChange); clearInterval(rotate); storeOpen = null; },
    onAction: (a, f) => {
      if (a === 'back' && document.activeElement === searchBox) { searchBox.blur(); return true; }
      if (f && f.classList.contains('ws-hero') && a === 'left') { f._step(-1); sfx.move && sfx.move(); return true; }
      if (f && f.classList.contains('ws-hero') && a === 'right') { f._step(1); sfx.move && sfx.move(); return true; }
      if (a === 'l1' || a === 'r1') {
        const i = Math.max(0, TABS.findIndex(([k]) => k === current));
        show(TABS[(i + (a === 'r1' ? 1 : TABS.length - 1)) % TABS.length][0]);
        sfx.move && sfx.move();
        return true;
      }
      return false;
    },
  });
  show(tab);
  requestAnimationFrame(() => { const first = body.querySelector('.wf'); if (first) scr.focus(first, { quiet: true }); });
  sfx.optionsOpen && sfx.optionsOpen();
}

/* ------------------------------------------------------------- app page */
function fmtDate(ms) { return ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
const CAT_NAMES = { Game: 'Game', AudioVideo: 'Video & Music', Network: 'Internet', Chat: 'Chat', InstantMessaging: 'Chat', Utility: 'Utility', Emulator: 'Emulator', Video: 'Video', Audio: 'Music' };

function viewer(pics, start) {
  let i = start;
  const img = h('div', { class: 'wz-img' });
  const count = h('div', { class: 'wz-n' });
  const paint = () => { setBg(img, pics[i]); count.textContent = `${i + 1} / ${pics.length}`; };
  paint();
  const root = h('div', { class: 'wolf-layer wz-layer' }, img, count);
  openScreen(root, { focusFirst: false, onAction: (a) => { if (a === 'left' || a === 'right') { i = (i + (a === 'right' ? 1 : -1) + pics.length) % pics.length; paint(); sfx.move && sfx.move(); return true; } return false; } });
}

async function openApp(id) {
  const e = BY_ID.get(id) || {};
  const bg = h('div', { class: 'wa-bg' });
  const title = h('div', { class: 'wa-name' }, nameOf(id));
  const dev = h('div', { class: 'wa-dev' });
  const sum = h('div', { class: 'wa-sum' }, e.blurb || '');
  const chips = h('div', { class: 'wa-chips' });
  const actions = h('div', { class: 'wa-actions' });
  const prog = h('div', { class: 'wa-prog' }, h('div', { class: 'wa-prog-bar' }, h('i')), h('span'));
  const media = h('div', { class: 'wa-media' });
  const about = h('div', { class: 'wa-about' });
  const root = h('div', { class: 'wolf-layer page-layer wa-layer' }, bg, h('div', { class: 'wp-page wa-page' },
    h('div', { class: 'wa-top' }, face(id, true), h('div', { class: 'wa-meta' }, title, dev, sum, chips, actions, prog)),
    h('section', { class: 'ws-sec' }, h('h3', {}, e.video ? 'Trailer and pictures' : 'Pictures'), media),
    h('section', { class: 'ws-sec' }, h('h3', {}, 'About'), about)));

  const btn = (label, ic, fn, primary) => h('button', { class: `wf wbtn${primary ? ' primary' : ''} wa-b`, onclick: fn }, h('span', { html: icon(ic) }), label);
  const draw = () => {
    const s = state(id);
    const keep = scr && scr.focused && actions.contains(scr.focused);
    actions.innerHTML = '';
    if (s.busy) actions.append(btn(s.label, 'download', () => {}, true));
    else if (s.update) actions.append(btn('Update', 'download', () => update(id), true), btn('Open', 'play', () => open(id)), btn('Remove', 'trash', () => remove(id)));
    else if (s.has) actions.append(btn(e.cloud ? 'Play' : 'Open', 'play', () => open(id), true), s.builtIn ? null : btn('Remove', 'trash', () => remove(id)));
    else actions.append(btn(e.cloud ? 'Add to Wolf TV' : 'Install', 'download', () => install(id), true));
    if (e.video) actions.append(btn('Trailer', 'play', () => playVideo(id, e.video)));
    actions.firstChild.classList.toggle('disabled', !!s.busy);
    prog.hidden = !s.busy;
    if (s.busy) { prog.querySelector('i').style.width = `${Math.max(3, s.pct)}%`; prog.querySelector('span').textContent = `${s.pct}%`; }
    if (keep && scr) scr.focus(actions.firstChild, { quiet: true });
  };
  let scr = null;
  const onChange = (x) => { if (x === id || x === '*') draw(); };
  watchers.add(onChange);
  draw();
  scr = openScreen(root, { focusFirst: false, onClose: () => watchers.delete(onChange) });
  requestAnimationFrame(() => scr.focus(actions.firstChild, { quiet: true }));

  const [d, as] = await Promise.all([details(id), e.appstore ? wolf.invoke('wolf:store:appstore', e.appstore).catch(() => null) : null]);
  // Pictures: the app's own store pictures (live from the App Store), else Flathub's.
  const pics = (as && as.screenshots.length ? as.screenshots : (d && d.screenshots) || []);
  const sizes = as && as.screenshots.length ? as.shotSizes : [];
  // The banner: the trailer's picture, else the first wide picture.
  const wide = null;
  const hero = e.video ? `https://i.ytimg.com/vi/${e.video}/maxresdefault.jpg` : e.hero || wide || pics[0] || '';
  bg.classList.toggle('soft', !e.video && !e.hero && !wide);
  if (hero) setBg(bg, hero).then((ok) => { if (!ok && pics[0] && pics[0] !== hero) setBg(bg, pics[0]); });
  const add = (k, v) => v && chips.append(h('span', { class: 'wa-chip' }, h('b', {}, k), v));
  if (e.steam) { add('Price', e.paid ? (e.price || 'On Steam') : 'Free'); add('From', 'Steam'); }
  if (e.epic) { add('Price', 'Free'); add('From', 'Epic Games'); }
  if (as) {
    dev.textContent = e.cloud ? 'Streams from the cloud' : as.developer;
    if (as.rating) add('Rating', `${as.rating.toFixed(1)} ★  ${as.ratings >= 1e6 ? `${(as.ratings / 1e6).toFixed(1)}M` : as.ratings >= 1e3 ? `${Math.round(as.ratings / 1e3)}K` : as.ratings} ratings`);
    add('Age', as.age);
    add('Category', e.tab === 'games' ? 'Game' : as.genre);
    if (!e.url) { add('Version', as.version); add('Updated', fmtDate(as.updated)); }
    add('Price', e.cloud ? 'Free to start' : 'Free');
  } else if (d) {
    if (!BY_ID.has(id) && d.name) title.textContent = d.name;
    dev.textContent = e.cloud ? 'Streams from the cloud' : d.developer || '';
    if (!e.blurb) sum.textContent = d.summary || '';
    add('Category', (d.categories || []).map((c) => CAT_NAMES[c]).filter(Boolean)[0] || (e.tab === 'games' ? 'Game' : e.tab === 'watch' ? 'Video & Music' : ''));
    add('Version', d.version);
    add('Updated', fmtDate(d.updated));
    add('Price', e.cloud ? 'Free to start' : 'Free');
  }
  if (e.video) {
    const tr = h('button', { class: 'wf wa-shot video', onclick: () => playVideo(id, e.video) },
      h('span', { class: 'wa-play', html: icon('play') }), h('span', { class: 'wa-shot-t' }, 'Trailer'));
    setBg(tr, `https://i.ytimg.com/vi/${e.video}/hqdefault.jpg`);
    media.append(tr);
  }
  pics.forEach((p, k) => {
    // Each picture keeps its own shape (tall phone shots aren't cropped into wide frames).
    const el = h('button', { class: 'wf wa-shot loading', onclick: () => viewer(pics, k) });
    loadPic(p).then((pic) => {
      if (!pic) { el.remove(); return; }
      const r = pic.w / pic.h || 16 / 9;
      el.style.width = `${Math.min(56, 31.5 * r)}rem`;
      el.style.backgroundImage = `url("${pic.src}")`;
      el.classList.remove('loading');
    });
    media.append(el);
  });
  if (!media.children.length) media.append(h('div', { class: 'ws-note' }, 'No pictures for this one.'));
  // What's new in the latest version (from the App Store, so it's always the current one).
  if (as && as.notes && !e.url) {
    about.before(h('div', { class: 'wa-new' }, h('h4', {}, `What's new in ${as.version}`), ...as.notes.split(/\n+/).filter((x) => x.trim()).slice(0, 6).map((x) => h('p', {}, x.replace(/^[-•*]\s*/, '')))));
  }
  // Our words first, then the App Store's description, else Flathub's.
  // (Without the store's small print: subscriptions, App Store terms, links.)
  const SMALL_PRINT = /(subscription|auto-renew|apple id|app store|itunes|terms of (use|service)|privacy policy|https?:\/\/|www\.|\bEULA\b|in-app purchase|payment will be charged)/i;
  const fromStore = as && as.description ? as.description.split(/\n\s*\n/).filter((para) => !SMALL_PRINT.test(para)).slice(0, 7).flatMap((para) => {
    const lines = para.split('\n').map((x) => x.trim()).filter(Boolean);
    return lines.every((x) => /^[-•*–]/.test(x)) ? lines.map((x) => ({ li: x.replace(/^[-•*–]\s*/, '') })) : [{ p: lines.join(' ') }];
  }) : null;
  const blocks = [...(e.about ? e.about.map((p) => ({ p })) : []), ...(fromStore || (!e.about && d && d.blocks && d.blocks.length ? d.blocks : !e.about && d && d.description ? [{ p: d.description }] : []))];
  let list = null;
  for (const b of blocks.slice(0, 16)) {
    if (b.li) { if (!list) { list = h('ul'); about.append(list); } list.append(h('li', {}, b.li)); }
    else { list = null; about.append(h('p', {}, b.p)); }
  }
  if (!blocks.length) about.append(h('p', {}, e.blurb || 'No description yet.'));
}
