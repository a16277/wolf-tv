// Wolf TV: play-time report ("This week you played 6 h of Roblox") and Year in Review (Wrapped).
// Everything comes from main/wolf/usage.js, kept only on this PC, per profile.
// Year in Review shows from 1 December to 15 January; Developer Mode can preview it
// any time with test data.

import { h, openScreen, icon, sfx, wolf, notify, fmtMinutes } from './ui.js';
import { state, artUrl } from '../js/state.js';
import { activeProfileId } from '../js/profiles.js';
import { openShare } from './share.js';

const DAY = 86400000;
const mins = (s) => (s.end - s.start) / 60000;
const profile = () => { try { return activeProfileId() || 'default'; } catch { return 'default'; } };

export function wrappedSeason(d = new Date()) {
  const m = d.getMonth(), day = d.getDate();
  if (m === 11) return d.getFullYear();
  if (m === 0 && day <= 15) return d.getFullYear() - 1;
  return null;
}

function cover(name, id) {
  const g = (state.games || []).find((x) => x.id === id) || (state.games || []).find((x) => x.name === name);
  try { return g ? artUrl(g, 'cover') || artUrl(g, 'hero') : null; } catch { return null; }
}

function totals(list) {
  const by = new Map();
  for (const s of list) {
    const k = s.name;
    const e = by.get(k) || { name: k, id: s.id, kind: s.kind, min: 0, sessions: 0 };
    e.min += mins(s); e.sessions++;
    by.set(k, e);
  }
  return [...by.values()].sort((a, b) => b.min - a.min);
}

/* ------------------------------------------------------- weekly report */
export async function openPlaytime() {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
  const list = await wolf.invoke('wolf:usage:sessions', { profile: profile(), from: monday - 7 * DAY }).catch(() => []);
  const week = list.filter((s) => s.start >= monday);
  const last = list.filter((s) => s.start < monday);
  const tot = totals(week);
  const total = tot.reduce((a, b) => a + b.min, 0), totalLast = totals(last).reduce((a, b) => a + b.min, 0);
  const top = tot[0];
  const days = [...Array(7)].map((_, i) => week.filter((s) => s.start >= monday + i * DAY && s.start < monday + (i + 1) * DAY).reduce((a, s) => a + mins(s), 0));
  const maxDay = Math.max(60, ...days);
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const today = (now.getDay() + 6) % 7;

  const headline = top
    ? h('div', { class: 'pt-head' }, 'This week you played ', h('b', {}, fmtMinutes(top.min)), ' of ', h('b', {}, top.name))
    : h('div', { class: 'pt-head' }, 'Nothing played yet this week');
  const diff = totalLast ? Math.round(((total - totalLast) / totalLast) * 100) : null;
  const chart = h('div', { class: 'pt-chart' }, ...days.map((m, i) => h('div', { class: `pt-col${i === today ? ' today' : ''}` },
    h('div', { class: 'pt-val' }, m ? fmtMinutes(m) : ''), h('div', { class: 'pt-bar-wrap' }, h('div', { class: 'pt-bar', style: { height: `${(m / maxDay) * 100}%`, animationDelay: `${i * 60}ms` } })), h('div', { class: 'pt-day' }, labels[i]))));
  const rows = h('div', { class: 'pt-rows' }, ...tot.slice(0, 6).map((g, i) => h('div', { class: 'wf pt-row', 'data-copy': `${g.name}: ${fmtMinutes(g.min)} this week` },
    h('span', { class: 'pt-rank' }, String(i + 1)), coverEl(g), h('span', { class: 'pt-n' }, g.name), h('span', { class: 'pt-m' }, fmtMinutes(g.min)),
    h('span', { class: 'pt-meter' }, h('i', { style: { width: `${(g.min / tot[0].min) * 100}%` } })))));
  const root = h('div', { class: 'wolf-layer page-layer' }, h('div', { class: 'wp-page pt-page' },
    h('div', { class: 'wp-title' }, 'Play time'), headline,
    h('div', { class: 'pt-total' }, `${fmtMinutes(total)} in total`, diff == null ? '' : h('span', { class: diff >= 0 ? 'up' : 'down' }, ` ${diff >= 0 ? '+' : ''}${diff}% vs last week`)),
    chart, tot.length ? rows : h('div', { class: 'pt-empty wf' }, 'Play something and it shows up here.'),
    wrappedSeason() ? h('button', { class: 'wf wbtn primary', onclick: () => openWrapped() }, `See your ${wrappedSeason()}`) : null));
  openScreen(root);
  sfx.optionsOpen && sfx.optionsOpen();
}
function coverEl(g) {
  const src = cover(g.name, g.id);
  return src ? h('img', { class: 'pt-cover', src }) : h('span', { class: 'pt-cover ph', html: icon(g.kind === 'app' ? 'grid' : 'gamepad') });
}

/* ------------------------------------------------------- Year in Review */
const PERSONALITIES = [
  [/minecraft|roblox|terraria|lego|sims|build/i, 'The Builder', 'You turn empty worlds into something.'],
  [/fifa|fc \d|nba|rocket league|wii sports|tennis|golf|madden|pes|efootball/i, 'The Athlete', 'Always in the game, never on the bench.'],
  [/mario kart|forza|gran turismo|need for speed|crash|racing/i, 'The Speedster', 'Fast lines, faster laps.'],
  [/fortnite|call of duty|cod|valorant|apex|counter|halo|battlefield|overwatch/i, 'The Sharpshooter', 'Quick hands, cool head.'],
  [/zelda|elden|souls|skyrim|witcher|pokemon|final fantasy|rpg/i, 'The Adventurer', 'Every map is a promise.'],
  [/just dance|eyetoy|kinect|singstar|guitar|rock band|dance/i, 'The Performer', 'The living room is your stage.'],
];

export async function openWrapped({ demo = false, year = wrappedSeason() || new Date().getFullYear() } = {}) {
  const from = new Date(year, 0, 1).getTime(), to = new Date(year + 1, 0, 1).getTime();
  let list = demo ? await wolf.invoke('wolf:usage:demo') : await wolf.invoke('wolf:usage:sessions', { profile: profile(), from, to });
  list = (list || []).filter((s) => s.end > from && s.start < to);
  const games = totals(list.filter((s) => s.kind !== 'app')), apps = totals(list.filter((s) => s.kind === 'app'));
  const totalMin = list.reduce((a, s) => a + mins(s), 0);
  const gameMin = games.reduce((a, b) => a + b.min, 0);
  const slides = [];

  // (Few data: only the slides that make sense, no empty or odd numbers.)
  slides.push({ bg: 'aurora', render: () => [h('div', { class: 'wr-kicker' }, 'Wolf TV'), h('div', { class: 'wr-big' }, `Your ${year}`), h('div', { class: 'wr-sub' }, totalMin < 60 ? 'You\'re just getting started. Here\'s what we saw.' : 'Let\'s look back at your year.')] });
  if (totalMin >= 60) {
    const hours = Math.round(totalMin / 60), daysOfLife = totalMin / 1440;
    slides.push({ bg: 'blue', render: () => [h('div', { class: 'wr-kicker' }, 'Time played'), h('div', { class: 'wr-big' }, count(hours), ' h'),
      h('div', { class: 'wr-sub' }, daysOfLife >= 1 ? `That's ${daysOfLife.toFixed(1)} days of your life. Worth it.` : 'Every minute counted.')] });
  }
  if (games.length) {
    slides.push({ bg: 'sunset', render: () => [h('div', { class: 'wr-kicker' }, games.length >= 5 ? 'Your top 5' : 'Your top games'), h('div', { class: 'wr-top' }, ...games.slice(0, 5).map((g, i) => h('div', { class: 'wr-top-row', style: { animationDelay: `${0.25 + i * 0.18}s` } },
      h('span', { class: 'wr-rank' }, String(i + 1)), coverEl(g), h('span', { class: 'wr-top-n' }, g.name), h('span', { class: 'wr-top-m' }, `${Math.max(1, Math.round(g.min / 60))} h`))))] });
  }
  if (apps.length) {
    slides.push({ bg: 'teal', render: () => [h('div', { class: 'wr-kicker' }, 'Between games'), h('div', { class: 'wr-mid' }, `You spent the most time in ${apps[0].name}`),
      h('div', { class: 'wr-chips' }, ...apps.slice(0, 4).map((a) => h('span', {}, `${a.name} · ${fmtMinutes(a.min)}`)))] });
  }
  if (list.length >= 5) {
    const dayCount = Array(7).fill(0), hourCount = Array(24).fill(0);
    for (const s of list) { const d = new Date(s.start); dayCount[d.getDay()] += mins(s); hourCount[d.getHours()] += mins(s); }
    const dayN = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][dayCount.indexOf(Math.max(...dayCount))];
    const hr = hourCount.indexOf(Math.max(...hourCount));
    const hrTxt = `${hr % 12 || 12} ${hr < 12 ? 'AM' : 'PM'}`;
    slides.push({ bg: 'violet', render: () => [h('div', { class: 'wr-kicker' }, 'Your time'), h('div', { class: 'wr-mid' }, dayN, h('br'), `around ${hrTxt}`), h('div', { class: 'wr-sub' }, hr >= 22 || hr < 4 ? 'A night owl, clearly.' : hr < 12 ? 'An early start, nice.' : 'Prime time is your time.')] });
    const longest = list.reduce((a, s) => (mins(s) > mins(a) ? s : a), list[0]);
    if (mins(longest) >= 45) slides.push({ bg: 'red', render: () => [h('div', { class: 'wr-kicker' }, 'Longest session'), h('div', { class: 'wr-big' }, count(Math.round(mins(longest) / 60 * 10) / 10, 1), ' h'), h('div', { class: 'wr-sub' }, `${longest.name}, on ${new Date(longest.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Legendary.`)] });
    const monthCount = Array(12).fill(0);
    for (const s of list) monthCount[new Date(s.start).getMonth()] += mins(s);
    const mBest = monthCount.indexOf(Math.max(...monthCount));
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    if (monthCount.filter(Boolean).length >= 2) slides.push({ bg: 'gold', render: () => [h('div', { class: 'wr-kicker' }, 'Your busiest month'), h('div', { class: 'wr-big' }, months[mBest]), monthBars(monthCount)] });
  }
  const ctl = Object.entries(list.reduce((a, s) => { if (s.controller) a[s.controller] = (a[s.controller] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1])[0];
  if (ctl) slides.push({ bg: 'blue', render: () => [h('div', { class: 'wr-kicker' }, 'Your controller'), h('div', { class: 'wr-mid' }, ctl[0]), h('div', { class: 'wr-sub' }, `In your hands for ${ctl[1]} sessions.`)] });
  if (games.length) {
    const p = PERSONALITIES.find(([re]) => games.slice(0, 3).some((g) => re.test(g.name))) || [null, 'The Explorer', 'A bit of everything. Curious by nature.'];
    slides.push({ bg: 'aurora', render: () => [h('div', { class: 'wr-kicker' }, 'Your gamer personality'), h('div', { class: 'wr-big wr-pers' }, p[1]), h('div', { class: 'wr-sub' }, p[2])] });
  }
  const summary = { year, hours: Math.round(totalMin / 60), top: games[0] ? games[0].name : '—', games: games.length, sessions: list.length };
  slides.push({ bg: 'final', final: true, render: () => [h('div', { class: 'wr-kicker' }, `${year} on Wolf TV`), h('div', { class: 'wr-sum' },
    sumRow('Hours', summary.hours), sumRow('Top game', summary.top), sumRow('Games', summary.games), sumRow('Sessions', summary.sessions)),
    h('button', { class: 'wf wbtn primary', onclick: () => shareCard(summary) }, h('span', { html: icon('external') }), 'Share')] });

  /* ------------------------------------------------------------ player */
  const bars = h('div', { class: 'wr-bars' }, ...slides.map(() => h('div', { class: 'wr-seg' }, h('i'))));
  const stage = h('div', { class: 'wr-stage' });
  const close = h('button', { class: 'wf wr-close', html: icon('close') });
  const root = h('div', { class: 'wolf-layer wr-layer' }, h('div', { class: 'wr-bg' }), bars, close, stage);
  let i = -1, timer = 0;
  const music = softMusic();
  const scr = openScreen(root, {
    onAction: (a) => {
      if (a === 'right' || a === 'r1') { go(i + 1); return true; }
      if (a === 'left' || a === 'l1') { go(i - 1); return true; }
      if (a === 'confirm' && !(slides[i] && slides[i].final)) { go(i + 1); return true; }
      return false;
    },
    onClose: () => { clearTimeout(timer); music.stop(); },
    focusFirst: false,
  });
  close.addEventListener('click', () => scr.close());
  function go(n) {
    if (n < 0) n = 0;
    if (n >= slides.length) { scr.close(); return; }
    i = n;
    clearTimeout(timer);
    root.querySelector('.wr-bg').className = `wr-bg ${slides[i].bg}`;
    [...bars.children].forEach((b, k) => { b.className = `wr-seg${k < i ? ' done' : k === i ? ' now' : ''}`; });
    stage.innerHTML = '';
    const slide = h('div', { class: 'wr-slide' }, ...slides[i].render());
    stage.append(slide);
    sfx.tab && sfx.tab();
    if (!slides[i].final) timer = setTimeout(() => go(i + 1), 6500);
    scr.refocus();
  }
  go(0);
  if (!list.length && !demo) notify('Not much to show yet', 'Wolf TV started counting when it was installed.');
}

function count(target, decimals = 0) {
  const el = h('span', { class: 'wr-count' }, '0');
  const t0 = performance.now(), dur = 1600;
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4);
    el.textContent = (target * e).toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (p < 1 && el.isConnected !== false) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return el;
}
function monthBars(m) {
  const max = Math.max(...m);
  return h('div', { class: 'wr-months' }, ...m.map((v, k) => h('div', { class: 'wr-mb' }, h('i', { style: { height: `${Math.max(3, (v / max) * 100)}%`, animationDelay: `${k * 50}ms` } }), h('span', {}, 'JFMAMJJASOND'[k]))));
}
function sumRow(k, v) { return h('div', { class: 'wr-sum-row' }, h('span', {}, k), h('b', {}, String(v))); }

/** A soft pad that loops under the slides (WebAudio, no files). */
function softMusic() {
  let ctx = null, gain = null, stopped = false;
  try {
    ctx = new AudioContext();
    gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
    gain.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 2);
    const chords = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 329.63]];
    let k = 0;
    const play = () => {
      if (stopped) return;
      const t = ctx.currentTime;
      for (const f of chords[k++ % chords.length]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        o.type = 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 900;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 1.2); g.gain.linearRampToValueAtTime(0, t + 4.2);
        o.connect(lp); lp.connect(g); g.connect(gain); o.start(t); o.stop(t + 4.3);
      }
      setTimeout(play, 3600);
    };
    play();
  } catch {}
  return { stop() { stopped = true; try { gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6); setTimeout(() => ctx.close(), 800); } catch {} } };
}

/** The summary as a picture (1080×1920, for stories), saved in the Gallery and shared. */
async function shareCard(s) {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1920;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 1080, 1920);
  g.addColorStop(0, '#1b2a6b'); g.addColorStop(0.55, '#5b2a86'); g.addColorStop(1, '#e0533d');
  x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
  x.fillStyle = 'rgba(255,255,255,.08)';
  for (let k = 0; k < 9; k++) { x.beginPath(); x.arc(150 + k * 110, 300 + (k % 3) * 520, 220 - k * 12, 0, 7); x.fill(); }
  x.fillStyle = '#fff'; x.textAlign = 'left';
  x.font = '600 54px system-ui'; x.fillText('WOLF TV', 90, 170);
  x.font = '800 150px system-ui'; x.fillText(`My ${s.year}`, 90, 380);
  const rows = [['Hours played', s.hours], ['Top game', s.top], ['Games', s.games], ['Sessions', s.sessions]];
  rows.forEach(([k, v], n) => {
    const y = 640 + n * 270;
    x.font = '500 46px system-ui'; x.fillStyle = 'rgba(255,255,255,.75)'; x.fillText(k, 90, y);
    x.font = '800 104px system-ui'; x.fillStyle = '#fff';
    let t = String(v);
    while (x.measureText(t).width > 900 && t.length > 4) t = `${t.slice(0, -2)}…`;
    x.fillText(t, 90, y + 115);
  });
  const url = c.toDataURL('image/png');
  const file = await wolf.invoke('wolf:share:saveImage', url, `wolf-tv-${s.year}`);
  openShare({ file, image: url, title: `My ${s.year} on Wolf TV`, type: 'image/png' });
}

/** First start in December: a card on the home screen. */
export function maybeAnnounceWrapped() {
  const y = wrappedSeason();
  if (!y || localStorage.getItem(`wolf.wrapped.${y}`)) return;
  localStorage.setItem(`wolf.wrapped.${y}`, '1');
  setTimeout(() => {
    const card = h('div', { class: 'wr-announce' }, h('div', { class: 'wr-an-k' }, 'It\'s here'), h('div', { class: 'wr-an-t' }, `Your ${y} on Wolf TV`), h('div', { class: 'wr-an-s' }, 'Watch it now, or later from Quick Settings › Your year'));
    const root = h('div', { class: 'wolf-layer wr-an-layer' }, card, h('button', { class: 'wf wbtn primary', onclick: () => { scr.close(); openWrapped(); } }, 'Watch it'), h('button', { class: 'wf wbtn', onclick: () => scr.close() }, 'Later'));
    const scr = openScreen(root);
  }, 4000);
}
