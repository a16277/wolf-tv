// Wolf TV: Wi-Fi networks, the PS5 way: the list of networks around, a lock on the ones with a password,
// "Connected" under the one in use, the console's floating keyboard for the password, "Forget" in the
// options of a saved network. One state shared by the Control Center's Network card and Settings › Wi-Fi.

import { wolf, notify, sfx } from './ui.js';
import { emit } from '../js/state.js';
import { textDialog, optionsMenu, confirmDialog } from '../js/ui/dialogs.js';

export const wifi = { data: null, scanning: false, busy: null, error: '' };
let scanning = null;

export function scanWifi() {
  if (scanning) return scanning;
  wifi.scanning = true; emit('wolf-wifi');
  scanning = wolf.invoke('wolf:wifi:scan').catch(() => null).then((d) => {
    scanning = null; wifi.scanning = false;
    if (d) { wifi.data = d; wifi.error = ''; } else wifi.error = 'Could not search for networks';
    emit('wolf-wifi');
    return d;
  });
  return scanning;
}

const bars = (s) => (s >= 75 ? 'Excellent' : s >= 50 ? 'Good' : s >= 25 ? 'Fair' : s > 0 ? 'Weak' : '');

/** Second line of a network: what it is right now. */
export function networkStatus(n) {
  if (wifi.busy === n.ssid) return 'Connecting…';
  const bits = [];
  if (n.connected) bits.push('Connected');
  else if (n.known) bits.push('Saved');
  if (n.secure && !n.known && !n.connected) bits.push('Password needed');
  const sig = bars(n.signal);
  if (sig) bits.push(`${sig} signal`);
  return bits.join(' · ');
}

async function connect(n, password = '') {
  wifi.busy = n.ssid; emit('wolf-wifi');
  const r = await wolf.invoke('wolf:wifi:connect', n.ssid, password, n.auth).catch(() => null);
  wifi.busy = null;
  if (r && r.ok) { sfx.platinum && sfx.platinum(); notify('Wi-Fi', `Connected to ${n.ssid}`, { icon: 'wifi' }); }
  else notify('Wi-Fi', (r && r.error) || 'Could not connect', { icon: 'wifi', error: true });
  await scanWifi();
  return !!(r && r.ok);
}

/** Press a network: connect (asking for the password first when it is new and has one). */
export async function pickNetwork(n, anchor) {
  if (wifi.busy) return;
  if (n.connected || (n.known && !n.out)) return networkMenu(n, anchor);
  if (n.known) return connect(n);
  if (!n.secure) return connect(n);
  if (n.enterprise) { notify('Wi-Fi', 'Company and school networks (802.1X) can’t be joined from here', { icon: 'wifi', error: true }); return; }
  const pass = await textDialog({ title: `Password for ${n.ssid}`, secret: true, okLabel: 'Connect', anchor });
  if (pass == null || pass === '') return;
  return connect(n, pass);
}

export function networkMenu(n, anchor) {
  const items = [];
  if (n.connected) items.push({ label: 'Disconnect', icon: 'close', run: async () => { await wolf.invoke('wolf:wifi:disconnect'); await scanWifi(); } });
  else items.push({ label: 'Connect', icon: 'link', run: () => connect(n) });
  items.push({
    label: 'Forget This Network', icon: 'trash', danger: true,
    run: async () => {
      if (await confirmDialog({ title: `Forget ${n.ssid}?`, message: 'You will need the password to join it again.', confirmLabel: 'Forget', danger: true })) {
        await wolf.invoke('wolf:wifi:forget', n.ssid); await scanWifi();
      }
    },
  });
  return optionsMenu({ title: n.ssid, anchor, items });
}

/** Settings › Wi-Fi: its rows (settingsSchema.js row types). */
export function wifiItems(net, recheck) {
  const items = [];
  const d = wifi.data;
  const noAdapter = () => [
    { type: 'info', label: 'Wi-Fi', value: 'No adapter found' },
    { type: 'note', label: 'Windows does not see a Wi-Fi adapter. A TP-Link USB stick needs its driver: plug it in, let Windows Update install it (or get the driver for its model from tp-link.com/support), then press Check Again.' },
    ...(net && net.adapters && net.adapters.length ? [{ type: 'note', label: `Windows sees: ${net.adapters.join(', ')}` }] : []),
    { type: 'action', icon: 'refresh', label: 'Check Again', run: () => recheck && recheck() },
  ];
  if (!net) return [{ type: 'info', label: 'Wi-Fi', value: 'Checking…' }];
  if (!net.wifi || !net.wifi.available || (wifi.data && wifi.data.available === false)) {
    if (wifi.data && wifi.data.available === false && net.wifi && net.wifi.available) return [...noAdapter().slice(0, 1), { type: 'note', label: wifi.data.error || 'Windows could not search for networks.' }, { type: 'action', icon: 'refresh', label: 'Check Again', run: () => recheck && recheck() }];
    return noAdapter();
  }
  items.push({
    type: 'toggle', icon: 'wifi', label: 'Wi-Fi', get: () => !!(net && net.wifi.on),
    set: async (v) => { await wolf.invoke('wolf:wifi', v); Object.assign(net.wifi, { on: v }); if (v) await scanWifi(); else { wifi.data = null; emit('wolf-wifi'); } },
  });
  if (!net.wifi.on) return [...items, { type: 'note', label: 'Turn Wi-Fi on to see the networks around you.' }];
  if (!d) return [...items, { type: 'header', label: 'Looking for networks', busy: true }];
  const cur = d.networks.find((n) => n.connected);
  if (cur) { items.push({ type: 'header', label: 'Connected' }); items.push(row(cur)); }
  const rest = d.networks.filter((n) => n !== cur);
  items.push({ type: 'header', label: wifi.scanning ? 'Searching for networks' : 'Networks', busy: wifi.scanning });
  for (const n of rest) items.push(row(n));
  if (!rest.length && !wifi.scanning) items.push({ type: 'note', label: wifi.error || 'No networks found.' });
  items.push({ type: 'action', icon: 'refresh', label: wifi.scanning ? 'Searching…' : 'Search Again', disabled: wifi.scanning, run: () => scanWifi() });
  return items;
}
const row = (n) => ({
  type: 'action', icon: 'wifi', label: n.ssid, value: `${n.secure ? 'Secured · ' : ''}${networkStatus(n)}`,
  valueClass: wifi.busy === n.ssid ? 'busy' : n.connected ? 'ok' : '',
  run: (el) => pickNetwork(n, el),
});

/** The Control Center's Network card: the nearest networks right in it. */
export function wifiPanelRows(limit = 6) {
  const d = wifi.data;
  const rows = [{ type: 'section', label: 'Wi-Fi Networks' }];
  if (!d) { rows.push({ icon: 'wifi', label: wifi.scanning ? 'Searching…' : 'Looking for networks', value: '' }); return rows; }
  if (d.available === false) { rows.push({ icon: 'info', label: 'No Wi-Fi adapter ready', sub: d.error || '', value: '' }); return rows; }
  for (const n of d.networks.slice(0, limit)) {
    rows.push({
      icon: 'wifi', label: n.ssid, sub: () => networkStatus(n), value: n.connected ? 'Connected' : n.known ? 'Saved' : n.secure ? 'Locked' : '',
      desc: n.connected ? 'Select for options.' : n.known ? 'Select to connect.' : n.secure ? 'Select, then type the password.' : 'Select to connect.',
      run: (el) => pickNetwork(n, el),
    });
  }
  if (!d.networks.length) rows.push({ icon: 'info', label: wifi.error || 'No networks found', value: '' });
  return rows;
}
