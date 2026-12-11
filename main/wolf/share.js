// Wolf TV: the Share sheet's destinations, as on a phone: only what's installed.
//   WhatsApp (ZapZap / WhatsApp for Linux, or WhatsApp Web), Discord (opens with the
//   link copied and the Quick Switcher open, you pick the friend and send: no bots),
//   Telegram, your phone (KDE Connect), Gallery, Copy link, QR code.
// Plus the clipboard history (copied from Wolf TV or synced from the phone).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');
const { clipboard } = require('electron');

function run(cmd, args, timeout = 8000) {
  return new Promise((r) => execFile(cmd, args, { timeout }, (e, so, se) => r({ ok: !e, out: String(so || ''), err: String(se || '') })));
}
async function flatpakInstalled(id) { return (await run('flatpak', ['info', id])).ok; }
async function has(bin) { return (await run('sh', ['-c', `command -v ${bin}`])).ok; }

const WHATSAPP_APPS = ['com.rtosta.zapzap', 'io.github.mimbrero.WhatsAppDesktop'];
const GALLERY = path.join(os.homedir(), 'Pictures', 'Wolf TV');

const WIN = process.platform === 'win32';
const winApp = (re) => { try { return !!require('./win').findShortcut(re); } catch { return false; } };
const webApp = (name) => { try { return require('./store').installedSync().includes(`web:${name}`); } catch { return false; } };

async function targets() {
  const out = [];
  if (WIN) {
    if (winApp(/^whatsapp$/i) || webApp('whatsapp')) out.push({ id: 'whatsapp', name: 'WhatsApp', app: 'web' });
    if (winApp(/^discord$/i)) out.push({ id: 'discord', name: 'Discord', app: 'discord' });
    if (winApp(/^telegram/i)) out.push({ id: 'telegram', name: 'Telegram', app: 'telegram' });
    out.push({ id: 'gallery', name: 'Save to Gallery' });
    out.push({ id: 'copy', name: 'Copy link' });
    out.push({ id: 'qr', name: 'QR code' });
    return out;
  }
  for (const id of WHATSAPP_APPS) if (await flatpakInstalled(id)) { out.push({ id: 'whatsapp', name: 'WhatsApp', app: id }); break; }
  if (await flatpakInstalled('com.discordapp.Discord')) out.push({ id: 'discord', name: 'Discord', app: 'com.discordapp.Discord' });
  else if (await flatpakInstalled('dev.vencord.Vesktop')) out.push({ id: 'discord', name: 'Discord', app: 'dev.vencord.Vesktop' });
  if (await flatpakInstalled('org.telegram.desktop')) out.push({ id: 'telegram', name: 'Telegram', app: 'org.telegram.desktop' });
  for (const p of await phones()) out.push({ id: `phone:${p.id}`, name: p.name, kind: 'phone' });
  out.push({ id: 'gallery', name: 'Save to Gallery' });
  out.push({ id: 'copy', name: 'Copy link' });
  out.push({ id: 'qr', name: 'QR code' });
  return out;
}

/** Phones paired with KDE Connect and reachable now. */
async function phones() {
  if (WIN) return [];
  if (!(await has('kdeconnect-cli'))) return [];
  const r = await run('kdeconnect-cli', ['-a', '--id-name-only']);
  return r.out.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(' '); return { id: l.slice(0, i), name: l.slice(i + 1) }; });
}

/** item: { url?, text?, file?, title? } */
async function shareTo(target, item) {
  const link = item.url || item.text || '';
  const t = targets.cache && targets.cache.find((x) => x.id === target);
  if (target === 'copy') { clipboard.writeText(link); remember(link); return { ok: true, message: 'Link copied' }; }
  if (target === 'gallery') {
    if (!item.file) return { ok: false, message: 'Only pictures and clips can go to the Gallery' };
    fs.mkdirSync(GALLERY, { recursive: true });
    const dest = path.join(GALLERY, path.basename(item.file));
    fs.copyFileSync(item.file, dest);
    return { ok: true, message: 'Saved to Gallery' };
  }
  if (WIN && target === 'whatsapp') {
    require('./win').openWebApp(`https://web.whatsapp.com/send?text=${encodeURIComponent(item.file ? (item.title || '') : link)}`);
    return { ok: true, message: 'Choose who to send it to' };
  }
  if (WIN && target === 'telegram') {
    await require('./win').openPath(`tg://msg_url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(item.title || '')}`);
    return { ok: true, message: 'Choose who to send it to' };
  }
  if (WIN && target === 'discord') {
    clipboard.writeText(link);
    remember(link);
    await require('./win').openPath('discord://');
    return { ok: true, message: 'Link copied. Pick the friend, then paste and send', discord: true };
  }
  if (target === 'whatsapp') {
    const app = (t && t.app) || WHATSAPP_APPS[0];
    // The app takes whatsapp:// links; WhatsApp Web's send page opens the contact list with the message written.
    const url = `https://web.whatsapp.com/send?text=${encodeURIComponent(item.file ? (item.title || '') : link)}`;
    spawn('flatpak', ['run', app, url], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, message: 'Choose who to send it to' };
  }
  if (target === 'telegram') {
    spawn('xdg-open', [`tg://msg_url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(item.title || '')}`], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, message: 'Choose who to send it to' };
  }
  if (target === 'discord') {
    clipboard.writeText(link);
    remember(link);
    spawn('flatpak', ['run', (t && t.app) || 'com.discordapp.Discord'], { detached: true, stdio: 'ignore' }).unref();
    // Open the Quick Switcher (Ctrl+K) so you can pick the friend or channel; you paste and send yourself.
    if (await has('ydotool')) setTimeout(() => run('ydotool', ['key', '29:1', '37:1', '37:0', '29:0']), 2500);
    return { ok: true, message: 'Link copied. Pick the friend, then paste and send', discord: true };
  }
  if (target.startsWith('phone:')) {
    const id = target.slice(6);
    const args = item.file ? ['-d', id, '--share', item.file] : ['-d', id, '--share', link];
    const r = await run('kdeconnect-cli', args, 20000);
    return { ok: r.ok, message: r.ok ? 'Sent to your phone: share it from there' : 'Your phone is not reachable' };
  }
  return { ok: false, message: 'That app is not installed' };
}
targets.cache = null;
async function listTargets() { targets.cache = await targets(); return targets.cache; }

/* ------------------------------------------------------- clipboard history */
const history = [];
function remember(text) {
  if (typeof text !== 'string') return;
  text = text.trim();
  if (!text) return;
  const i = history.indexOf(text);
  if (i >= 0) history.splice(i, 1);
  history.unshift(text);
  history.length = Math.min(history.length, 30);
}
let lastClip = '';
setInterval(async () => {
  try {
    const c = await clipboard.readText();   // (a Promise in newer Electron, a string in older ones)
    if (typeof c === 'string' && c && c !== lastClip) { lastClip = c; remember(c); }   // (anything copied: here, in an app or synced from the phone)
  } catch {}
}, 1500).unref();

/** Send the clipboard to the phone (KDE Connect also syncs it by itself when its Clipboard plugin is on). */
async function clipboardToPhone() {
  const p = (await phones())[0];
  if (!p) return { ok: false, message: 'No phone connected (KDE Connect)' };
  const r = await run('kdeconnect-cli', ['-d', p.id, '--send-clipboard']);
  return { ok: r.ok, message: r.ok ? `Sent to ${p.name}` : 'Could not send' };
}

module.exports = { listTargets, shareTo, history, remember, clipboardToPhone, phones };
