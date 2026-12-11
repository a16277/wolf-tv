// Wolf TV: while an AI is working on the PC, the whole TV shows it: a light running
// round the edge of the screen in that AI's colour (orange for Claude), and its icon
// "thinking" with what it's doing right now ("Running a command…").
// The icons are Wolf TV's own drawings in each AI's style (not the companies' logos).

import { h, wolf } from './ui.js';

const AIS = {
  claude: { name: 'Claude', color: '#d97757', color2: '#f0a878' },
  openai: { name: 'ChatGPT', color: '#10a37f', color2: '#7ee2c4' },
  gemini: { name: 'Gemini', color: '#4f7cf7', color2: '#c06bd8' },
  copilot: { name: 'Copilot', color: '#8a5cf6', color2: '#38bdf8' },
  cursor: { name: 'Cursor', color: '#e5e7eb', color2: '#9ca3af' },
  other: { name: 'AI', color: '#5ec8ff', color2: '#a78bfa' },
};

function aiIcon(kind) {
  if (kind === 'claude') {
    // A sun of rounded rays, each growing in turn: thinking.
    const rays = Array.from({ length: 12 }, (_, i) => `<line class="ray" style="--i:${i}" x1="50" y1="50" x2="50" y2="12" transform="rotate(${i * 30} 50 50)"/>`).join('');
    return `<svg class="ai-ic claude" viewBox="0 0 100 100" stroke="currentColor" stroke-width="9" stroke-linecap="round">${rays}</svg>`;
  }
  if (kind === 'openai') {
    const petals = Array.from({ length: 6 }, (_, i) => `<ellipse cx="50" cy="31" rx="13" ry="22" transform="rotate(${i * 60} 50 50)"/>`).join('');
    return `<svg class="ai-ic openai" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5">${petals}</svg>`;
  }
  if (kind === 'gemini') {
    return '<svg class="ai-ic gemini" viewBox="0 0 100 100"><defs><linearGradient id="wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f7cf7"/><stop offset=".55" stop-color="#9b72cb"/><stop offset="1" stop-color="#d96570"/></linearGradient></defs><path fill="url(#wg)" d="M50 4C53 30 70 47 96 50C70 53 53 70 50 96C47 70 30 53 4 50C30 47 47 30 50 4Z"/></svg>';
  }
  return '<svg class="ai-ic other" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"><circle cx="50" cy="50" r="34" stroke-opacity=".25"/><path d="M50 16a34 34 0 0 1 34 34"/></svg>';
}

export function initAiGlow() {
  const label = h('span', { class: 'aig-label' });
  const who = h('span', { class: 'aig-who' });
  const iconBox = h('span', { class: 'aig-icon' });
  const badge = h('div', { class: 'aig-badge' }, iconBox, h('span', { class: 'aig-text' }, who, label));
  const glow = h('div', { id: 'wolf-ai-glow' }, h('div', { class: 'aig-edge' }), h('div', { class: 'aig-inner' }), badge);
  document.body.append(glow);
  let busy = 0, hideT = 0, kind = '';
  const show = (a) => {
    const ai = AIS[a.ai] || AIS.other;
    if (kind !== a.ai) { kind = a.ai; iconBox.innerHTML = aiIcon(a.ai); }
    glow.style.setProperty('--ai', ai.color);
    glow.style.setProperty('--ai2', ai.color2);
    who.textContent = `${ai.name} is working`;
    label.textContent = `${a.label}…`;
    glow.classList.add('on', 'busy');
    clearTimeout(hideT);
  };
  wolf.on((ev) => {
    if (ev.type === 'ai-activity') {
      if (ev.phase === 'start') { busy++; show(ev); }
      else {
        busy = Math.max(0, busy - 1);
        if (!busy) {
          glow.classList.remove('busy');
          label.textContent = 'Thinking…';
          // Between steps the AI is thinking: the light stays, softer; gone after a while without anything.
          hideT = setTimeout(() => glow.classList.remove('on'), 12000);
        }
      }
    } else if (ev.type === 'mcp' && !ev.on) { busy = 0; glow.classList.remove('on', 'busy'); }
  });
}
