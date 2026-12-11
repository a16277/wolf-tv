// Wolf TV: open apps — hold the Create button (or F7): every game and app that's running,
// as big cards. ✕ goes back to one, △ closes it, and "Close all" closes everything.

import { h, openScreen, icon, sfx, wolf, notify } from './ui.js';
import { state, artUrl } from '../js/state.js';

let open = null;

/** What's running: games the launcher started, then apps (Flatpak) that are open. */
async function running() {
  const out = [];
  for (const id of state.running || []) {
    const g = (state.games || []).find((x) => x.id === id);
    if (g) out.push({ kind: 'game', id, name: g.name, art: artUrl(g, 'hero') || artUrl(g, 'capsule'), icon: null, since: (state.runningSince || {})[id] || 0 });
  }
  const apps = (await wolf.invoke('wolf:running').catch(() => null)) || [];
  for (const a of apps) if (!out.some((o) => o.name === a.name)) out.push({ kind: 'app', ...a });
  return out.sort((a, b) => (b.since || 0) - (a.since || 0));
}

async function closeOne(it) {
  if (it.kind === 'game') await window.api.closeGame(it.id).catch(() => {});
  else await wolf.invoke('wolf:running:close', it.id).catch(() => {});
}

export async function openSwitcher() {
  if (open) { open.close(); return; }
  const list = await running();
  const row = h('div', { class: 'sw-row' });
  const empty = h('div', { class: 'sw-empty' }, h('span', { html: icon('grid') }), h('div', {}, 'Nothing is open'), h('div', { class: 'sw-sub' }, 'Games and apps you open show up here.'));
  const closeAll = h('button', { class: 'wf wbtn sw-all', onclick: async () => {
    const all = [...row.querySelectorAll('.sw-card')];
    all.forEach((c, i) => setTimeout(() => c.classList.add('gone'), i * 60));
    await Promise.all(list.map(closeOne));
    notify('Closed everything', '', { icon: 'close' });
    setTimeout(() => scr.close(), 380 + all.length * 60);
  } }, h('span', { html: icon('close') }), 'Close all');

  const card = (it) => {
    const pic = h('div', { class: 'sw-pic' });
    if (it.art) pic.style.backgroundImage = `url("${it.art}")`;
    else if (it.icon) pic.append(h('img', { src: it.icon, alt: '' }));
    else pic.append(h('span', { class: 'sw-letter' }, (it.name || '?')[0]));
    const el = h('button', { class: `wf sw-card ${it.art ? 'has-art' : ''}`, onclick: async () => {
      scr.close();
      if (it.kind === 'game') window.api.continueGame(it.id).catch(() => {});
      else wolf.invoke('wolf:running:focus', it.id).catch(() => {});
    } }, pic, h('div', { class: 'sw-name' }, it.name), h('div', { class: 'sw-kind' }, it.kind === 'game' ? 'Game' : 'App'));
    el._item = it;
    return el;
  };
  const draw = () => {
    row.innerHTML = '';
    for (const it of list) row.append(card(it));
    empty.hidden = list.length > 0;
    closeAll.hidden = list.length === 0;
  };
  draw();

  const root = h('div', { class: 'wolf-layer sw-layer' },
    h('div', { class: 'sw-head' }, h('div', { class: 'sw-title' }, 'Open apps'), h('div', { class: 'sw-hint' }, h('b', {}, '✕'), ' Open   ', h('b', {}, '△'), ' Close')),
    row, empty, closeAll);
  const scr = openScreen(root, {
    onClose: () => { open = null; },
    onAction: (a, f) => {
      if (a === 'select') { scr.close(); return true; }
      if (a === 'y' && f && f._item) {
        const it = f._item;
        f.classList.add('gone');
        sfx.back && sfx.back();
        closeOne(it);
        setTimeout(() => {
          list.splice(list.indexOf(it), 1);
          draw();
          scr.refocus();
        }, 320);
        return true;
      }
      return false;
    },
  });
  open = scr;
  sfx.optionsOpen && sfx.optionsOpen();
}

/** Hold Create (the small button left of the touchpad) for a moment, or press F7. */
export function watchSwitcherButton() {
  addEventListener('keydown', (e) => { if (e.key === 'F7' && !e.repeat) { e.preventDefault(); openSwitcher(); } }, true);
  let down = 0, fired = false;
  const poll = () => {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const held = pads.some((p) => p.buttons[8] && p.buttons[8].pressed);
    if (held && !down) { down = performance.now(); fired = false; }
    if (!held) down = 0;
    if (held && !fired && performance.now() - down > 700) { fired = true; if (!open) openSwitcher(); }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
}
