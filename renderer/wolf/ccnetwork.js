// Wolf TV: the "Network" card of the launcher's PS5 Control Center (renderer/js/views/quickmenu.js),
// in the same rows as its Sound and Screen cards: internet, Wi-Fi, airplane mode, Do Not Disturb,
// and Wolf TV's own pages (play time, Year in Review, Developer Mode). Sound, brightness, Bluetooth and
// controllers already have their own cards in the Control Center, so they aren't repeated here.
// It opens at once with what was read last time; the network is read behind (PowerShell on Windows)
// and the rows repaint when it comes.

import { wolf, notify, sfx } from './ui.js';
import { state } from '../js/state.js';
import { applyDnd } from './quicksettings.js';
import { wifi, scanWifi, wifiPanelRows } from './wifi.js';
import { on } from '../js/state.js';

let net = null;
let reading = null;
let taps = 0;
let live = null; // the open card's rebuild (the networks arrive after it opened)
on('wolf-wifi', () => live && live());
let tapT = 0;

const dnd = () => localStorage.getItem('wolf.dnd') === '1';

function readNetwork(repaint) {
  if (!reading) reading = wolf.invoke('wolf:network').catch(() => null).then((n) => { reading = null; if (n) net = n; return n; });
  return reading.then((n) => { if (n) repaint(); return n; });
}

function netText() {
  if (!net) return 'Checking…';
  if (!net.online) return 'Not connected';
  if (net.ethernet) return 'Wired (LAN)';
  return net.wifi.ssid || 'Connected';
}

/**
 * The card for the Control Center. close(): closes the Control Center; repaint(): repaints the
 * rows' values; rebuild(): builds the card again (when rows come or go).
 */
export function networkPanel({ close, repaint, rebuild }) {
  const hadWifi = !!(net && net.wifi && net.wifi.available);
  const season = window.wolfTV && window.wolfTV.wrappedSeason ? window.wolfTV.wrappedSeason() : false;
  const after = () => {
    live = () => rebuild();
    readNetwork(() => {
      if (!!(net && net.wifi && net.wifi.available) !== hadWifi) rebuild();
      else repaint();
    }).then((n) => { if (n && n.wifi && n.wifi.available && n.wifi.on && !wifi.scanning) scanWifi(); });
  };
  const rows = [
    {
      icon: net && net.online && !net.ethernet ? 'wifi' : 'globe',
      label: 'Internet',
      sub: () => (net && net.ip ? `IP address ${net.ip}` : ''),
      value: netText,
    },
  ];
  if (hadWifi) {
    rows.push(
      { type: 'toggle', icon: 'wifi', label: 'Wi-Fi', value: () => !!(net && net.wifi.on), toggle: async () => { await wolf.invoke('wolf:wifi', !(net && net.wifi.on)); net = await wolf.invoke('wolf:network').catch(() => net); if (net && net.wifi.on) scanWifi(); else { wifi.data = null; } rebuild(); } },
      ...(net && net.wifi.on ? [
        ...wifiPanelRows(6),
        { icon: 'settings', label: 'See All Networks', chevron: true, run: () => { close(); window.wolfTV.router.open('settings', { category: 'wifi', section: 0 }); } },
        { icon: 'refresh', label: wifi.scanning ? 'Searching…' : 'Search Again', run: () => scanWifi() },
      ] : []),
      { type: 'toggle', icon: 'globe', label: 'Airplane Mode', value: () => !!(net && net.airplane), toggle: async () => { await wolf.invoke('wolf:airplane', !(net && net.airplane)); net = await wolf.invoke('wolf:network').catch(() => net); repaint(); } },
    );
  }
  else if (net) {
    rows.push({ icon: 'wifi', label: 'Wi-Fi', sub: 'No Wi-Fi adapter found. Select to see what to do.', value: 'Not detected', chevron: true, run: () => { close(); window.wolfTV.router.open('settings', { category: 'wifi', section: 0 }); } });
  }
  rows.push(
    { type: 'toggle', icon: 'bell', label: 'Do Not Disturb', value: dnd, toggle: () => { localStorage.setItem('wolf.dnd', dnd() ? '0' : '1'); applyDnd(); repaint(); } },
    { icon: 'clock', label: 'Play Time', cls: 'qp-gap', chevron: true, run: async () => { close(); (await import('./playtime.js')).openPlaytime(); } },
  );
  if (season) rows.push({ icon: 'sparkle', label: 'Your Year in Review', chevron: true, run: async () => { close(); (await import('./playtime.js')).openWrapped(); } });
  if (localStorage.getItem('wolf.dev') === '1') rows.push({ icon: 'system', label: 'Developer Mode', chevron: true, run: () => { close(); window.wolfTV.openDevMode(); } });
  // Seven presses on the version: Developer Mode (like Android).
  rows.push({
    icon: 'info',
    label: 'Wolf TV',
    value: () => (state.info && state.info.version) || '',
    run: () => {
      if (localStorage.getItem('wolf.dev') === '1') { close(); window.wolfTV.openDevMode(); return; }
      const now = Date.now();
      taps = now - tapT < 1500 ? taps + 1 : 1;
      tapT = now;
      if (taps >= 3 && taps < 7) notify(`${7 - taps} more to become a developer`, '', { duration: 1500 });
      if (taps >= 7) { localStorage.setItem('wolf.dev', '1'); notify('You are now a developer', 'Developer Mode is in this card now'); sfx.platinum && sfx.platinum(); rebuild(); }
    },
  });
  return { title: 'Network', panelClass: 'static', rows, onOpen: after };
}
