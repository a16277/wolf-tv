// Wolf TV: Wolf Store — install apps and games with the controller. A featured app on top,
// rows by kind, search, and a page per app with Install / Open / Remove. Everything comes
// from Flathub (names, icons, screenshots); installs run in the background with progress.

import { h, openScreen, icon, sfx, wolf, notify } from './ui.js';

import { storeBag } from './logo.js';

export const STORE_SVG = storeBag();

// What the store shows before you search: [row title, [[flathub id, name], ...]]
const FEATURED = ['org.vinegarhq.Sober', 'Roblox', 'Play Roblox on your TV, with your controller.'];
const ROWS = [
  ['Essentials', [
    ['org.vinegarhq.Sober', 'Roblox'], ['com.discordapp.Discord', 'Discord'], ['com.spotify.Client', 'Spotify'],
    ['com.google.Chrome', 'Google Chrome'], ['org.mozilla.firefox', 'Firefox'], ['com.rtosta.zapzap', 'ZapZap (WhatsApp)'],
    ['org.telegram.desktop', 'Telegram'],
  ]],
  ['Play', [
    ['com.valvesoftware.Steam', 'Steam'], ['org.prismlauncher.PrismLauncher', 'Minecraft (Prism Launcher)'],
    ['com.heroicgameslauncher.hgl', 'Heroic (Epic, GOG)'], ['net.lutris.Lutris', 'Lutris'],
    ['net.supertuxkart.SuperTuxKart', 'SuperTuxKart'], ['org.luanti.luanti', 'Luanti'], ['org.xonotic.Xonotic', 'Xonotic'],
  ]],
  ['Retro', [
    ['org.DolphinEmu.dolphin-emu', 'Dolphin (Wii, GameCube)'], ['net.pcsx2.PCSX2', 'PCSX2 (PS2)'],
    ['org.libretro.RetroArch', 'RetroArch'], ['org.ppsspp.PPSSPP', 'PPSSPP (PSP)'], ['org.duckstation.DuckStation', 'DuckStation (PS1)'],
  ]],
  ['Watch and listen', [
    ['com.stremio.Stremio', 'Stremio'], ['org.videolan.VLC', 'VLC'], ['tv.kodi.Kodi', 'Kodi'], ['com.github.iwalton3.jellyfin-media-player', 'Jellyfin'],
  ]],
  ['Stream and create', [
    ['com.obsproject.Studio', 'OBS Studio'], ['com.moonlight_stream.Moonlight', 'Moonlight'], ['com.parsecgaming.parsec', 'Parsec'],
  ]],
];

const info = new Map(); // id -> Flathub details (or a promise of them)
function details(id) {
  if (!info.has(id)) info.set(id, wolf.invoke('wolf:store:app', id).catch(() => null));
  return info.get(id);
}

let installed = new Set();
const jobs = new Map(); // id -> { kind, pct }
const watchers = new Set();
const changed = (id) => watchers.forEach((fn) => { try { fn(id); } catch {} });

wolf.on((e) => {
  if (!e || e.type !== 'store-progress') return;
  if (e.done) {
    jobs.delete(e.id);
    if (e.error) notify(e.kind === 'install' ? 'Couldn’t install' : 'Couldn’t remove', e.error, { error: true });
    else if (e.kind === 'install') { installed.add(e.id); notify('Installed', `${nameOf(e.id)} is ready to play.`); }
    else { installed.delete(e.id); notify('Removed', nameOf(e.id)); }
  } else jobs.set(e.id, { kind: e.kind, pct: e.pct || 0 });
  changed(e.id);
});

const curated = new Map(ROWS.flatMap(([, list]) => list));
const names = new Map(curated);
function nameOf(id) { return names.get(id) || id.split('.').pop(); }

async function refreshInstalled() {
  const list = await wolf.invoke('wolf:store:installed').catch(() => null);
  if (Array.isArray(list)) installed = new Set(list);
  for (const j of (await wolf.invoke('wolf:store:jobs').catch(() => null)) || []) jobs.set(j.id, j);
}

function status(id) {
  const j = jobs.get(id);
  if (j) return j.kind === 'install' ? `Installing… ${j.pct || 0}%` : 'Removing…';
  return installed.has(id) ? 'Installed' : '';
}

/* ---------------------------------------------------------------- tiles */
function appTile(id, name) {
  const img = h('img', { alt: '', draggable: 'false' });
  const face = h('div', { class: 'ws-face' }, h('span', { class: 'ws-letter' }, name[0]));
  const st = h('div', { class: 'ws-st' });
  const bar = h('div', { class: 'ws-bar' }, h('i'));
  const el = h('button', { class: 'wf ws-tile', onclick: () => openApp(id, name) }, h('div', { class: 'ws-card' }, face, bar), h('div', { class: 'ws-n' }, name), st);
  details(id).then((d) => {
    if (!d || !d.icon) return;
    img.onload = () => { face.innerHTML = ''; face.append(img); };
    img.src = d.icon;
  });
  const draw = () => {
    st.textContent = status(id);
    const j = jobs.get(id);
    el.classList.toggle('busy', !!j);
    bar.firstChild.style.width = j ? `${Math.max(4, j.pct || 0)}%` : '0';
  };
  draw();
  el._draw = draw;
  el.dataset.id = id;
  return el;
}

/* ----------------------------------------------------------------- page */
export async function openWolfStore() {
  await refreshInstalled();
  const hero = h('button', { class: 'wf ws-hero', onclick: () => openApp(FEATURED[0], FEATURED[1]) },
    h('div', { class: 'ws-hero-bg' }),
    h('div', { class: 'ws-hero-text' }, h('div', { class: 'ws-hero-k' }, 'Featured'), h('div', { class: 'ws-hero-n' }, FEATURED[1]), h('div', { class: 'ws-hero-s' }, FEATURED[2]),
      h('span', { class: 'ws-hero-cta' }, installed.has(FEATURED[0]) ? 'Open' : 'Get it')));
  details(FEATURED[0]).then((d) => { if (d && d.screenshots[0]) hero.querySelector('.ws-hero-bg').style.backgroundImage = `url("${d.screenshots[0]}")`; });

  const searchBox = h('input', { class: 'ws-search-in', placeholder: 'Search apps and games', spellcheck: 'false' });
  const results = h('div', { class: 'ws-row-list ws-results' });
  const resultsSec = h('section', { class: 'ws-sec', hidden: true }, h('h3', {}, 'Results'), results);
  let timer = null;
  const doSearch = async () => {
    const q = searchBox.value.trim();
    if (!q) { resultsSec.hidden = true; return; }
    resultsSec.hidden = false;
    results.innerHTML = '';
    results.append(h('div', { class: 'ws-note' }, 'Searching…'));
    const list = await wolf.invoke('wolf:store:search', q).catch(() => []);
    if (searchBox.value.trim() !== q) return;
    results.innerHTML = '';
    if (!list || !list.length) { results.append(h('div', { class: 'ws-note' }, 'Nothing found. Try another name.')); return; }
    for (const a of list) { names.set(a.id, a.name); if (!info.has(a.id)) info.set(a.id, Promise.resolve({ ...a, description: a.summary, screenshots: [] })); results.append(appTile(a.id, a.name)); }
    scr.refocus();
  };
  searchBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(doSearch, 450); });
  searchBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });
  const search = h('label', { class: 'wf ws-search', onclick: () => searchBox.focus() }, h('span', { html: icon('search') }), searchBox);

  const mine = h('div', { class: 'ws-row-list' });
  const mineSec = h('section', { class: 'ws-sec' }, h('h3', {}, 'Your apps'), mine);
  const drawMine = () => {
    const ids = [...installed].filter((id) => !/^(org\.freedesktop|org\.kde\.Platform|org\.gnome\.Platform)/.test(id));
    mine.innerHTML = '';
    if (!ids.length) mine.append(h('div', { class: 'ws-note' }, 'What you install shows up here.'));
    for (const id of ids) mine.append(appTile(id, nameOf(id)));
  };
  drawMine();

  const body = h('div', { class: 'ws-body' },
    h('div', { class: 'ws-top' }, hero, search),
    resultsSec,
    ...ROWS.map(([title, list]) => h('section', { class: 'ws-sec' }, h('h3', {}, title), h('div', { class: 'ws-row-list' }, ...list.map(([id, n]) => appTile(id, n))))),
    mineSec);
  const root = h('div', { class: 'wolf-layer page-layer ws-layer' }, h('div', { class: 'wp-page ws-page' },
    h('header', { class: 'ws-head' }, h('div', { class: 'ws-logo', html: STORE_SVG }), h('div', { class: 'wp-title' }, 'Wolf Store')), body));

  const onChange = (id) => {
    root.querySelectorAll(`.ws-tile[data-id="${CSS.escape(id)}"]`).forEach((t) => t._draw && t._draw());
    if (!jobs.has(id)) { drawMine(); hero.querySelector('.ws-hero-cta').textContent = installed.has(FEATURED[0]) ? 'Open' : 'Get it'; }
  };
  watchers.add(onChange);
  const scr = openScreen(root, {
    onClose: () => watchers.delete(onChange),
    onAction: (a, f) => {
      // While typing, Back leaves the box instead of the store.
      if (a === 'back' && document.activeElement === searchBox) { searchBox.blur(); return true; }
      return false;
    },
  });
  sfx.optionsOpen && sfx.optionsOpen();
}

/* ------------------------------------------------------------- app page */
async function openApp(id, name) {
  const icn = h('div', { class: 'wa-icon' }, h('span', { class: 'ws-letter' }, name[0]));
  const title = h('div', { class: 'wa-name' }, name);
  const dev = h('div', { class: 'wa-dev' });
  const sum = h('div', { class: 'wa-sum' });
  const desc = h('div', { class: 'wa-desc' });
  const shots = h('div', { class: 'wa-shots' });
  const main = h('button', { class: 'wf wbtn primary wa-main' });
  const remove = h('button', { class: 'wf wbtn wa-remove' }, 'Remove');
  const prog = h('div', { class: 'wa-prog' }, h('i'), h('span'));
  const bg = h('div', { class: 'wa-bg' });
  const root = h('div', { class: 'wolf-layer page-layer wa-layer' }, bg, h('div', { class: 'wp-page wa-page' },
    h('div', { class: 'wa-top' }, icn, h('div', { class: 'wa-meta' }, title, dev, sum, h('div', { class: 'wa-actions' }, main, remove), prog)),
    h('section', { class: 'ws-sec' }, h('h3', {}, 'Screenshots'), shots),
    h('section', { class: 'ws-sec' }, h('h3', {}, 'About'), desc)));

  const draw = () => {
    const j = jobs.get(id);
    const has = installed.has(id);
    main.textContent = j ? (j.kind === 'install' ? 'Installing…' : 'Removing…') : has ? 'Open' : 'Install';
    main.classList.toggle('disabled', !!j);
    remove.hidden = !has || !!j;
    prog.hidden = !j;
    if (j) { prog.querySelector('i').style.width = `${Math.max(3, j.pct || 0)}%`; prog.querySelector('span').textContent = j.kind === 'install' ? `${j.pct || 0}%` : ''; }
  };
  main.addEventListener('click', async () => {
    if (jobs.has(id)) return;
    if (installed.has(id)) {
      if (await wolf.invoke('wolf:store:launch', id)) notify(`Opening ${title.textContent}`);
      return;
    }
    jobs.set(id, { kind: 'install', pct: 0 }); changed(id);
    notify('Installing', `${title.textContent} is downloading. You can keep using Wolf TV.`);
    wolf.invoke('wolf:store:install', id);
  });
  remove.addEventListener('click', () => {
    if (jobs.has(id)) return;
    jobs.set(id, { kind: 'uninstall', pct: 0 }); changed(id);
    wolf.invoke('wolf:store:uninstall', id);
  });
  const onChange = (x) => { if (x === id) { draw(); scr.refocus(); } };
  watchers.add(onChange);
  draw();
  const scr = openScreen(root, { onClose: () => watchers.delete(onChange) });

  const d = await details(id);
  if (!d) { sum.textContent = 'Details are not available right now (no internet?). You can still install it.'; return; }
  // Our own names stay (Roblox, not "Sober"); Flathub's for everything else.
  title.textContent = curated.get(id) || d.name || name;
  names.set(id, title.textContent);
  dev.textContent = d.developer ? `by ${d.developer}` : '';
  sum.textContent = d.summary || '';
  desc.textContent = d.description || d.summary || '';
  if (d.icon) { const img = h('img', { src: d.icon, alt: '' }); img.onload = () => { icn.innerHTML = ''; icn.append(img); }; }
  if (d.screenshots && d.screenshots[0]) bg.style.backgroundImage = `url("${d.screenshots[0]}")`;
  for (const s of d.screenshots || []) shots.append(h('div', { class: 'wf wa-shot', style: { backgroundImage: `url("${s}")` } }));
  if (!(d.screenshots || []).length) shots.append(h('div', { class: 'ws-note' }, 'No screenshots.'));
}
