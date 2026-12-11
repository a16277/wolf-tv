// Wolf TV's logo: the low-poly wolf head of Wolf OS (the TV's home screen app), the same
// 25 triangles in a 36 x 36 box: [x1, y1, x2, y2, x3, y3, build order, colour].
export const WOLF_TRIS = [
  [7, 1, 3, 14, 13, 9, 0, '#475569'],
  [7.6, 5, 5.4, 12.6, 11.2, 9.8, 0, '#0f172a'],
  [13, 9, 3, 14, 12, 17, 1, '#64748b'],
  [3, 14, 1, 21, 12, 17, 1, '#b4c0d0'],
  [13, 9, 18, 10, 12, 17, 2, '#94a3b8'],
  [1, 21, 8, 26, 12, 17, 2, '#94a3b8'],
  [12, 17, 18, 10, 18, 22, 3, '#64748b'],
  [12, 17, 14, 25, 8, 26, 3, '#475569'],
  [12, 17, 18, 22, 14, 25, 3, '#b4c0d0'],
  [8, 26, 14, 25, 18, 34, 4, '#cbd5e1'],
  [14, 25, 18, 22, 18, 34, 4, '#b4c0d0'],
  [15.6, 22.4, 20.4, 22.4, 18, 25.6, 5, '#0b1020'],
  [29, 1, 33, 14, 23, 9, 10, '#334155'],
  [28.4, 5, 30.6, 12.6, 24.8, 9.8, 10, '#0f172a'],
  [23, 9, 33, 14, 24, 17, 9, '#475569'],
  [33, 14, 35, 21, 24, 17, 9, '#94a3b8'],
  [23, 9, 18, 10, 24, 17, 8, '#64748b'],
  [35, 21, 28, 26, 24, 17, 8, '#64748b'],
  [24, 17, 18, 10, 18, 22, 7, '#475569'],
  [24, 17, 22, 25, 28, 26, 7, '#334155'],
  [24, 17, 18, 22, 22, 25, 7, '#94a3b8'],
  [28, 26, 22, 25, 18, 34, 6, '#b4c0d0'],
  [22, 25, 18, 22, 18, 34, 6, '#94a3b8'],
  [10.5, 16.2, 14.6, 16.8, 12.4, 18.6, 5, '#0ea5e9'],
  [25.5, 16.2, 21.4, 16.8, 23.6, 18.6, 5, '#0ea5e9'],
];

const tri = ([a, b, c, d, e, f]) => `M${a} ${b}L${c} ${d}L${e} ${f}Z`;

/**
 * The logo as SVG.
 *  mono: white shades instead of its colours (for the store bag), keeping the eyes blue.
 *  build: each triangle gets --o (its build order) so CSS can assemble it like Wolf OS does.
 */
export function wolfLogo({ mono = false, build = false, cls = '' } = {}) {
  const paths = WOLF_TRIS.map((t) => {
    const eye = t[7] === '#0ea5e9';
    let fill = t[7];
    if (mono && !eye) {
      // Lighter grey -> more opaque white, so the facets still read.
      const n = parseInt(t[7].slice(1), 16);
      const l = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
      fill = `rgba(255,255,255,${(0.55 + (l / 255) * 0.45).toFixed(2)})`;
    }
    return `<path d="${tri(t)}" fill="${fill}" stroke="${fill}" stroke-width=".25" stroke-linejoin="round"${build ? ` style="--o:${t[6]}"` : ''}/>`;
  }).join('');
  return `<svg class="wolf-logo ${cls}" viewBox="0 0 36 36" aria-hidden="true">${paths}</svg>`;
}

/** Wolf Store: a shopping bag like PlayStation Store's, with the wolf on it. */
export function storeBag() {
  return `<svg class="wolf-bag" viewBox="0 0 512 512" aria-hidden="true">
    <defs>
      <linearGradient id="wbF" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#63b6f2"/><stop offset="1" stop-color="#3f78c4"/></linearGradient>
      <linearGradient id="wbS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4c8fd6"/><stop offset="1" stop-color="#2f5fa6"/></linearGradient>
    </defs>
    <path d="M196 168V118a46 50 0 0 1 92 0V168M232 168V118a46 50 0 0 1 92 0V168" fill="none" stroke="#e07a43" stroke-width="16" stroke-linecap="round"/>
    <path d="M120 170L372 166 384 430 112 410Z" fill="url(#wbF)"/>
    <path d="M372 166L396 176 404 416 384 430Z" fill="url(#wbS)"/>
    <g transform="translate(160 214) scale(4.9)">${wolfLogo({ mono: true }).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
  </svg>`;
}
