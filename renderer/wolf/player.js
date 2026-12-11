// Wolf TV: the video player (trailers in Wolf Store). Our own controls on top of the video:
// ✕ play / pause, ← → 10 seconds, ↑ ↓ volume, Back closes. YouTube's own controls are off
// (controls=0); the video is driven through its embed messages (no script from YouTube).

import { h, openScreen, icon, sfx } from './ui.js';

const ORIGIN = 'https://www.youtube-nocookie.com';
const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function playVideo(videoId, { title = '', subtitle = 'Trailer', image = null } = {}) {
  const params = new URLSearchParams({ enablejsapi: '1', controls: '0', rel: '0', modestbranding: '1', playsinline: '1', autoplay: '1', disablekb: '1', iv_load_policy: '3', fs: '0', cc_load_policy: '0', origin: location.origin });
  const frame = h('iframe', { src: `${ORIGIN}/embed/${encodeURIComponent(videoId)}?${params}`, allow: 'autoplay; encrypted-media', tabindex: '-1' });
  const poster = h('div', { class: 'vp-poster', style: { backgroundImage: `url("https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg")` } });
  const spinner = h('div', { class: 'vp-spin' });
  const bigIcon = h('div', { class: 'vp-big' });
  const fill = h('i', { class: 'vp-fill' });
  const buf = h('i', { class: 'vp-buf' });
  const knob = h('i', { class: 'vp-knob' });
  const cur = h('span', { class: 'vp-t' }, '0:00');
  const dur = h('span', { class: 'vp-t dim' }, '0:00');
  const vol = h('div', { class: 'vp-vol' }, h('i'));
  const btnPlay = h('button', { class: 'vp-b main', onclick: () => toggle() });
  const btnBack = h('button', { class: 'vp-b', onclick: () => seek(-10) }, h('span', { class: 'vp-skip', html: icon('refresh') }), h('b', {}, '10'));
  const btnFwd = h('button', { class: 'vp-b', onclick: () => seek(10) }, h('span', { class: 'vp-skip fwd', html: icon('refresh') }), h('b', {}, '10'));
  const btnMute = h('button', { class: 'vp-b', onclick: () => setVolume(muted ? volume || 60 : 0) });
  const bar = h('div', { class: 'vp-bar', onclick: (e) => { const r = bar.getBoundingClientRect(); seekTo(((e.clientX - r.left) / r.width) * duration); } }, buf, fill, knob);
  const top = h('div', { class: 'vp-top' }, image ? h('img', { class: 'vp-icon', src: image, alt: '' }) : null, h('div', {}, h('div', { class: 'vp-title' }, title), h('div', { class: 'vp-sub' }, subtitle)));
  const controls = h('div', { class: 'vp-controls' }, bar, h('div', { class: 'vp-row' }, h('div', { class: 'vp-left' }, btnBack, btnPlay, btnFwd, h('div', { class: 'vp-time' }, cur, h('span', { class: 'vp-t dim' }, ' / '), dur)), h('div', { class: 'vp-right' }, btnMute, vol)));
  const root = h('div', { class: 'wolf-layer vp-layer loading' }, h('div', { class: 'vp-stage' }, frame), poster, h('div', { class: 'vp-shade' }), spinner, bigIcon, top, controls);

  let playing = false, duration = 0, time = 0, volume = 80, muted = false, ended = false, hideTimer = null, ready = false;
  const send = (func, args = []) => { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), ORIGIN); } catch {} };
  const draw = () => {
    btnPlay.innerHTML = icon(playing ? 'pause' : 'play');
    btnMute.innerHTML = icon(muted || volume === 0 ? 'mute' : 'volume');
    const p = duration ? Math.min(1, time / duration) : 0;
    fill.style.width = `${p * 100}%`;
    knob.style.left = `${p * 100}%`;
    cur.textContent = fmt(time);
    dur.textContent = fmt(duration);
    vol.firstChild.style.width = `${muted ? 0 : volume}%`;
    root.classList.toggle('paused', !playing);
  };
  const wake = () => {
    root.classList.add('ui');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (playing) root.classList.remove('ui'); }, 3200);
  };
  const flash = (name) => { bigIcon.innerHTML = icon(name); bigIcon.classList.remove('go'); void bigIcon.offsetWidth; bigIcon.classList.add('go'); };
  function toggle() {
    if (ended) { seekTo(0); send('playVideo'); ended = false; return; }
    send(playing ? 'pauseVideo' : 'playVideo');
    flash(playing ? 'pause' : 'play');
    wake();
  }
  function seekTo(t) { time = Math.max(0, Math.min(duration || 0, t)); send('seekTo', [time, true]); draw(); wake(); }
  function seek(d) { seekTo(time + d); flash(d > 0 ? 'chevronRight' : 'chevronLeft'); }
  function setVolume(v) {
    volume = Math.max(0, Math.min(100, Math.round(v)));
    muted = volume === 0;
    if (muted) send('mute'); else { send('unMute'); send('setVolume', [volume]); }
    draw(); wake();
  }

  const onMessage = (e) => {
    if (e.origin !== ORIGIN || e.source !== frame.contentWindow) return;
    let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    if (!d) return;
    if (d.event === 'onReady' || d.event === 'initialDelivery') ready = true;
    const info = d.info || {};
    if (typeof info.duration === 'number' && info.duration > 0) duration = info.duration;
    if (typeof info.currentTime === 'number') time = info.currentTime;
    if (typeof info.videoLoadedFraction === 'number') buf.style.width = `${info.videoLoadedFraction * 100}%`;
    if (typeof info.volume === 'number' && !muted) volume = info.volume;
    if (typeof info.muted === 'boolean') muted = info.muted;
    const st = d.event === 'onStateChange' ? d.info : info.playerState;
    if (typeof st === 'number') {
      // 1 playing, 2 paused, 3 buffering, 0 ended, -1 unstarted, 5 cued
      playing = st === 1;
      root.classList.toggle('buffering', st === 3);
      if (st === 1) { root.classList.remove('loading'); ended = false; }
      if (st === 0) { ended = true; playing = false; root.classList.add('ended', 'ui'); }
      else root.classList.remove('ended');
      if (st !== 1) root.classList.add('ui');
      else wake();
    }
    draw();
  };
  addEventListener('message', onMessage);
  // Ask the embed to report its state (the "listening" handshake of YouTube's embed protocol).
  frame.addEventListener('load', () => {
    const hello = () => { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'wolf-player', channel: 'widget' }), ORIGIN); } catch {} };
    hello();
    let n = 0;
    const t = setInterval(() => { if (ready || ++n > 20) clearInterval(t); else hello(); }, 250);
  });

  draw();
  wake();
  openScreen(root, {
    focusFirst: false,
    onClose: () => { removeEventListener('message', onMessage); clearTimeout(hideTimer); frame.src = 'about:blank'; },
    onAction: (a) => {
      if (a === 'confirm' || a === 'options') { sfx.select && sfx.select(); toggle(); return true; }
      if (a === 'left' || a === 'l1') { seek(-10); return true; }
      if (a === 'right' || a === 'r1') { seek(10); return true; }
      if (a === 'up') { setVolume(volume + 10); return true; }
      if (a === 'down') { setVolume(volume - 10); return true; }
      if (a === 'back') return false;
      wake();
      return true;
    },
  });
  root.addEventListener('mousemove', wake);
}
