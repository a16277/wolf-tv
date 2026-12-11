// Wolf TV: line drawings of the controllers (thin white strokes, no fill), drawn by hand
// for Wolf TV, plus telling which controller is which from its USB vendor/product id.
// Outlines are drawn as their right half and mirrored, so they're perfectly symmetric.
// Every shape has pathLength="1" so it can draw itself (stroke-dashoffset).

const W = 400, CX = 200;
const f = (n) => Math.round(n * 10) / 10;

/** A closed symmetric outline: start at the top centre, segments go round the right half to the bottom centre. */
function sym(start, segs) {
  const right = [];
  let cur = start;
  for (const s of segs) { right.push({ from: cur, ...s }); cur = s.p; }
  const m = ([x, y]) => [W - x, y];
  let d = `M${f(start[0])} ${f(start[1])}`;
  for (const s of right) d += s.c1 ? `C${f(s.c1[0])} ${f(s.c1[1])} ${f(s.c2[0])} ${f(s.c2[1])} ${f(s.p[0])} ${f(s.p[1])}` : `L${f(s.p[0])} ${f(s.p[1])}`;
  for (const s of right.slice().reverse()) {
    const [a, b, p] = [s.c2 && m(s.c2), s.c1 && m(s.c1), m(s.from)];
    d += s.c1 ? `C${f(a[0])} ${f(a[1])} ${f(b[0])} ${f(b[1])} ${f(p[0])} ${f(p[1])}` : `L${f(p[0])} ${f(p[1])}`;
  }
  return `${d}Z`;
}
const Pb = (d) => `<path pathLength="1" class="body" d="${d}"/>`;
const P = (d, cls = '') => `<path pathLength="1"${cls ? ` class="${cls}"` : ''} d="${d}"/>`;
const C = (x, y, r, cls = '') => `<circle pathLength="1"${cls ? ` class="${cls}"` : ''} cx="${f(x)}" cy="${f(y)}" r="${r}"/>`;
const both = (fn) => fn(1) + fn(-1);   // a detail on the right (1) and mirrored on the left (-1)
const mx = (x, side) => (side > 0 ? x : W - x);
const rr = (x, y, w, h, r, cls = '') => P(`M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`, cls);
const stick = (x, y, r) => C(x, y, r, 'well') + C(x, y, r * 0.7, 'cap') + C(x, y, r * 0.26, 'dim');
// D-pad as four separate arrow keys (PlayStation) or one cross (Xbox / Nintendo)
const arrows = (x, y, s = 13, g = 4) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => {
  const a = Math.atan2(dy, dx), cos = Math.cos(a), sin = Math.sin(a);
  const pt = (u, v) => `${f(x + (u * cos - v * sin))} ${f(y + (u * sin + v * cos))}`;
  return P(`M${pt(g, 0)}L${pt(g + 5, -s * 0.45)}L${pt(g + s, -s * 0.45)}Q${pt(g + s + 3, -s * 0.45)} ${pt(g + s + 3, -s * 0.2)}L${pt(g + s + 3, s * 0.2)}Q${pt(g + s + 3, s * 0.45)} ${pt(g + s, s * 0.45)}L${pt(g + 5, s * 0.45)}Z`, 'btn');
}).join('');
const cross = (x, y, arm = 15, w = 5.5, r = 2) => P(`M${x - w} ${y - arm + r}Q${x - w} ${y - arm} ${x - w + r} ${y - arm}H${x + w - r}Q${x + w} ${y - arm} ${x + w} ${y - arm + r}V${y - w}H${x + arm - r}Q${x + arm} ${y - w} ${x + arm} ${y - w + r}V${y + w - r}Q${x + arm} ${y + w} ${x + arm - r} ${y + w}H${x + w}V${y + arm - r}Q${x + w} ${y + arm} ${x + w - r} ${y + arm}H${x - w + r}Q${x - w} ${y + arm} ${x - w} ${y + arm - r}V${y + w}H${x - arm + r}Q${x - arm} ${y + w} ${x - arm} ${y + w - r}V${y - w + r}Q${x - arm} ${y - w} ${x - arm + r} ${y - w}H${x - w}Z`, 'btn');
const four = (x, y, gap, r, marks) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy], i) => C(x + dx * gap, y + dy * gap, r, 'btn') + (marks ? marks[i](x + dx * gap, y + dy * gap) : '')).join('');
const psMarks = [
  (x, y) => P(`M${x} ${y - 4.2}L${x + 4.2} ${y + 3}H${x - 4.2}Z`, 'dim'),
  (x, y) => C(x, y, 3.8, 'dim'),
  (x, y) => P(`M${x - 3.3} ${y - 3.3}L${x + 3.3} ${y + 3.3}M${x + 3.3} ${y - 3.3}L${x - 3.3} ${y + 3.3}`, 'dim'),
  (x, y) => rr(x - 3.4, y - 3.4, 6.8, 6.8, 0.6, 'dim'),
];
const letter = (t) => (x, y) => `<text class="lbl" x="${f(x)}" y="${f(y + 3.4)}">${t}</text>`;

/* ------------------------------------------------------------- DualSense */
const DUALSENSE = [
  Pb(sym([200, 46], [
    { p: [258, 46] },
    { c1: [290, 46], c2: [318, 40], p: [338, 46] },
    { c1: [356, 51], c2: [366, 64], p: [371, 84] },
    { c1: [380, 120], c2: [393, 178], p: [392, 206] },
    { c1: [391, 232], c2: [372, 244], p: [352, 236] },
    { c1: [334, 228], c2: [322, 206], p: [306, 192] },
    { c1: [290, 180], c2: [268, 186], p: [246, 188] },
    { p: [200, 188] },
  ])),
  // the dark centre (DualSense is two-tone): from the touchpad's sides down round the sticks
  P(sym([200, 52], [{ p: [262, 52] }, { c1: [268, 90], c2: [282, 120], p: [284, 150] }, { c1: [286, 172], c2: [270, 186], p: [246, 188] }, { p: [200, 188] }]), 'face'),
  // touchpad: wide at the top, narrowing down, with the light bars along its sides
  P('M151 54H249Q258 54 256 63L250 104Q248 114 238 114H162Q152 114 150 104L144 63Q142 54 151 54Z', 'pad'),
  both((s) => P(`M${mx(263, s)} 60Q${mx(260, s)} 84 ${mx(255, s)} 108`, 'dim')),
  both((s) => rr(s > 0 ? 270 : 124, 58, 6, 15, 3)),   // Create / Options
  arrows(98, 96),
  four(302, 96, 19, 8.5, psMarks),
  stick(150, 146, 21), stick(250, 146, 21),
  C(200, 140, 6.5, 'dim'),            // PS button
  rr(191, 156, 18, 5, 2.5, 'dim'),    // mute
].join('');

/* ------------------------------------------------------------- DualShock 4 */
const DUALSHOCK4 = [
  Pb(sym([200, 48], [
    { p: [252, 48] },
    { c1: [284, 48], c2: [314, 42], p: [334, 48] },
    { c1: [354, 54], c2: [364, 70], p: [368, 90] },
    { c1: [374, 124], c2: [392, 186], p: [389, 212] },
    { c1: [386, 238], c2: [362, 246], p: [344, 234] },
    { c1: [328, 222], c2: [318, 204], p: [302, 192] },
    { c1: [288, 182], c2: [264, 186], p: [240, 188] },
    { p: [200, 188] },
  ])),
  rr(154, 54, 92, 60, 7, 'pad'),
  both((s) => rr(s > 0 ? 258 : 135, 60, 7, 18, 3.5)),
  arrows(100, 98),
  four(300, 98, 19, 8.5, psMarks),
  stick(150, 148, 21), stick(250, 148, 21),
  C(200, 140, 6.5, 'dim'),
].join('');

/* ------------------------------------------------------------- Xbox */
const XBOX = [
  Pb(sym([200, 50], [
    { c1: [236, 50], c2: [270, 42], p: [304, 46] },
    { c1: [338, 50], c2: [360, 72], p: [370, 104] },
    { c1: [382, 142], c2: [392, 186], p: [388, 210] },
    { c1: [384, 236], c2: [358, 244], p: [338, 228] },
    { c1: [322, 214], c2: [312, 194], p: [290, 184] },
    { c1: [266, 176], c2: [232, 178], p: [200, 178] },
  ])),
  stick(112, 98, 22),
  C(160, 146, 22, 'dim'), cross(160, 146, 14, 5),
  stick(244, 146, 19),
  four(296, 98, 20, 9.5, [letter('Y'), letter('B'), letter('A'), letter('X')]),
  C(200, 74, 12, 'btn'), P('M193 69Q200 76 207 69M193 79Q200 72 207 79', 'dim'),
  C(174, 104, 5.5, 'dim'), C(226, 104, 5.5, 'dim'), rr(195, 98, 10, 6, 3, 'dim'),
].join('');

/* ------------------------------------------------------------- Switch Pro */
const SWITCH_PRO = [
  Pb(sym([200, 52], [
    { c1: [240, 52], c2: [276, 46], p: [306, 50] },
    { c1: [340, 54], c2: [360, 76], p: [368, 106] },
    { c1: [378, 144], c2: [388, 190], p: [382, 214] },
    { c1: [376, 238], c2: [350, 242], p: [332, 226] },
    { c1: [316, 212], c2: [306, 192], p: [286, 184] },
    { c1: [262, 176], c2: [230, 178], p: [200, 178] },
  ])),
  stick(116, 98, 20),
  C(162, 146, 20, 'dim'), cross(162, 146, 13, 4.8),
  stick(240, 146, 18),
  four(292, 98, 19, 9, [letter('X'), letter('A'), letter('B'), letter('Y')]),
  P('M170 80H180', 'dim'), P('M220 80H230M225 75V85', 'dim'),
  rr(178, 106, 10, 10, 2, 'dim'), C(220, 111, 5.5, 'dim'),
].join('');

/* ------------------------------------------------------------- generic */
const GENERIC = [
  Pb(sym([200, 74], [
    { p: [292, 74] },
    { c1: [338, 74], c2: [372, 104], p: [376, 146] },
    { c1: [380, 190], c2: [354, 218], p: [322, 218] },
    { c1: [296, 218], c2: [282, 198], p: [266, 184] },
    { p: [200, 184] },
  ])),
  cross(110, 128, 15, 5.5),
  four(290, 128, 19, 8.5),
  stick(164, 160, 16), stick(236, 160, 16),
  rr(176, 112, 18, 7, 3.5, 'dim'), rr(206, 112, 18, 7, 3.5, 'dim'),
].join('');

/* ------------------------------------------------------------- remotes */
const TV_REMOTE = [
  rr(170, 8, 60, 244, 22, 'body'),
  C(200, 30, 6), P('M200 25V30', 'dim'),
  C(200, 86, 24, 'well'), C(200, 86, 9, 'cap'),
  P('M200 66L203 70H197ZM200 106L203 102H197ZM180 86L184 83V89ZM220 86L216 83V89Z', 'dim'),
  C(185, 130, 7.5, 'btn'), C(215, 130, 7.5, 'btn'),
  rr(189, 156, 22, 56, 11, 'btn'), P('M196 170H204M200 166V174M196 198H204', 'dim'),
  C(200, 232, 4, 'dim'),
].join('');

const WIIMOTE = [
  rr(178, 6, 44, 248, 18, 'body'),
  cross(200, 44, 12, 4.2, 1.5),
  C(200, 88, 12, 'btn'),
  C(186, 132, 4.5, 'dim'), C(200, 132, 5.5), C(214, 132, 4.5, 'dim'),
  C(200, 184, 8.5, 'btn'), C(200, 210, 8.5, 'btn'),
  P('M188 238H191M196 238H199M201 238H204M209 238H212', 'dim'),
].join('');

const JOYCONS = [
  P('M188 18V242H160Q130 242 130 212V48Q130 18 160 18Z', 'body'),
  P('M212 18H240Q270 18 270 48V212Q270 242 240 242H212Z', 'body'),
  stick(160, 66, 14), four(160, 136, 14, 6.5), P('M172 34H182', 'dim'), rr(165, 194, 10, 10, 2, 'dim'),
  four(240, 66, 14, 6.5), stick(240, 136, 14), P('M218 34H228M223 29V39', 'dim'), C(230, 199, 5, 'dim'),
].join('');

export const CONTROLLERS = {
  dualsense: { name: 'DualSense', svg: DUALSENSE },
  dualshock4: { name: 'DualShock 4', svg: DUALSHOCK4 },
  xbox: { name: 'Xbox Controller', svg: XBOX },
  switchpro: { name: 'Switch Pro Controller', svg: SWITCH_PRO },
  joycons: { name: 'Joy-Con', svg: JOYCONS },
  wiimote: { name: 'Wii Remote', svg: WIIMOTE },
  tv: { name: 'TV Remote', svg: TV_REMOTE },
  generic: { name: 'Controller', svg: GENERIC },
};

export function controllerSvg(kind, cls = '') {
  const c = CONTROLLERS[kind] || CONTROLLERS.generic;
  return `<svg class="wctl ${cls}" viewBox="-6 -6 412 272" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><defs><linearGradient id="wctlg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient></defs><style>.wctl .body{fill:url(#wctlg)}.wctl .face{fill:#0b0e15;fill-opacity:.55;stroke-opacity:.35;stroke-width:2.4}.wctl .pad{fill:#fff;fill-opacity:.07;stroke-width:2.8}.wctl .btn{fill:#fff;fill-opacity:.16;stroke-width:2.6}.wctl .well{fill:#000;fill-opacity:.35;stroke-width:2.8}.wctl .cap{fill:#fff;fill-opacity:.2;stroke-width:2.4}.wctl .dim{stroke-opacity:.6;stroke-width:2.2}.wctl .lbl{fill:currentColor;stroke:none;font:700 10px system-ui,sans-serif;text-anchor:middle}</style>${c.svg}</svg>`;
}

/**
 * Which controller: from the Gamepad API's id, e.g.
 * "054c-0ce6-Sony Interactive Entertainment Wireless Controller" (Linux) or
 * "Xbox 360 Controller (XInput STANDARD GAMEPAD Vendor: 045e Product: 028e)".
 */
export function detectController(id = '') {
  const s = String(id).toLowerCase();
  const vm = /vendor:\s*([0-9a-f]{4})/.exec(s) || /^([0-9a-f]{4})-([0-9a-f]{4})/.exec(s);
  const pm = /product:\s*([0-9a-f]{4})/.exec(s) || /^[0-9a-f]{4}-([0-9a-f]{4})/.exec(s);
  const vendor = vm ? vm[1] : '', product = pm ? pm[1] : '';
  if (vendor === '054c') return ['05c4', '09cc', '0ba0'].includes(product) ? 'dualshock4' : 'dualsense';
  if (vendor === '045e') return 'xbox';
  if (vendor === '057e') return product === '2009' ? 'switchpro' : ['2006', '2007', '200e'].includes(product) ? 'joycons' : product === '0306' || product === '0330' ? 'wiimote' : 'switchpro';
  if (vendor === '20a0' || /flirc/.test(s)) return 'tv';
  if (/dualsense/.test(s)) return 'dualsense';
  if (/dualshock|wireless controller/.test(s)) return 'dualshock4';
  if (/xbox|xinput|x-box/.test(s)) return 'xbox';
  if (/joy-con|joycon/.test(s)) return 'joycons';
  if (/pro controller/.test(s)) return 'switchpro';
  if (/wii/.test(s)) return 'wiimote';
  return 'generic';
}
