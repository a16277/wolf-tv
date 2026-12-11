// Wolf TV: line drawings of the controllers (white strokes, no fill), drawn by hand
// for Wolf TV, plus telling which controller is which from its USB vendor/product id.
// Every <path>/<circle> has pathLength="1" so it can draw itself (stroke-dashoffset).

const P = (d) => `<path pathLength="1" d="${d}"/>`;
const C = (x, y, r) => `<circle pathLength="1" cx="${x}" cy="${y}" r="${r}"/>`;
const plus = (x, y, arm = 18, w = 6) => P(`M${x - w} ${y - arm}H${x + w}V${y - w}H${x + arm}V${y + w}H${x + w}V${y + arm}H${x - w}V${y + w}H${x - arm}V${y - w}H${x - w}Z`);
const stick = (x, y, r = 21) => C(x, y, r) + C(x, y, r * 0.58);
const tri = (x, y, s = 6) => P(`M${x} ${y - s}L${x + s} ${y + s * 0.7}H${x - s}Z`);
const cross = (x, y, s = 5) => P(`M${x - s} ${y - s}L${x + s} ${y + s}M${x + s} ${y - s}L${x - s} ${y + s}`);
const sq = (x, y, s = 5) => P(`M${x - s} ${y - s}H${x + s}V${y + s}H${x - s}Z`);
const pill = (x, y, w, hgt) => P(`M${x + hgt / 2} ${y}H${x + w - hgt / 2}A${hgt / 2} ${hgt / 2} 0 0 1 ${x + w - hgt / 2} ${y + hgt}H${x + hgt / 2}A${hgt / 2} ${hgt / 2} 0 0 1 ${x + hgt / 2} ${y}Z`);
const rrect = (x, y, w, hgt, r) => P(`M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + hgt - r}Q${x + w} ${y + hgt} ${x + w - r} ${y + hgt}H${x + r}Q${x} ${y + hgt} ${x} ${y + hgt - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`);
const four = (x, y, gap = 22, r = 10, labels = null) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy], i) => C(x + dx * gap, y + dy * gap, r) + (labels ? labels[i](x + dx * gap, y + dy * gap) : '')).join('');

const DUALSENSE = [
  P('M120 52C150 40 250 40 280 52C320 48 352 62 362 92C378 140 392 196 384 222C376 246 346 248 330 230C312 210 298 186 282 176C262 168 138 168 118 176C102 186 88 210 70 230C54 248 24 246 16 222C8 196 22 140 38 92C48 62 80 48 120 52Z'),
  P('M158 56H242Q254 56 254 68V110Q254 124 240 124H160Q146 124 146 110V68Q146 56 158 56Z'),
  P('M150 58C162 92 162 104 150 122M250 58C238 92 238 104 250 122'),
  plus(92, 108), four(306, 108, 23, 10, [tri, (x, y) => C(x, y, 5), (x, y) => cross(x, y, 4.5), sq]),
  stick(150, 150), stick(250, 150),
  pill(126, 62, 14, 22), pill(260, 62, 14, 22), P('M192 146Q200 140 208 146M194 152H206'), pill(190, 160, 20, 5),
].join('');

const DUALSHOCK4 = [
  P('M118 50C150 42 250 42 282 50C318 46 346 58 358 88C372 128 392 186 386 216C380 246 350 250 332 232C316 214 304 194 288 182C266 172 134 172 112 182C96 194 84 214 68 232C50 250 20 246 14 216C8 186 28 128 42 88C54 58 82 46 118 50Z'),
  rrect(156, 56, 88, 58, 8), P('M140 50H260'),
  plus(92, 104), four(308, 104, 23, 10, [tri, (x, y) => C(x, y, 5), (x, y) => cross(x, y, 4.5), sq]),
  stick(148, 150), stick(252, 150),
  pill(128, 64, 12, 20), pill(260, 64, 12, 20), C(200, 140, 7),
].join('');

const XBOX = [
  P('M110 50C150 40 250 40 290 50C330 52 358 76 370 110C384 150 394 200 380 222C366 244 336 240 318 220C300 200 290 186 270 180C240 172 160 172 130 180C110 186 100 200 82 220C64 240 34 244 20 222C6 200 16 150 30 110C42 76 70 52 110 50Z'),
  P('M120 48Q150 36 180 44M280 48Q250 36 220 44'),
  stick(110, 102, 22), plus(158, 150, 18, 6), stick(246, 150, 20),
  four(300, 100, 22, 11, [(x, y) => P(`M${x - 4} ${y - 5}L${x} ${y}L${x + 4} ${y - 5}M${x} ${y}V${y + 5}`), (x, y) => P(`M${x - 3} ${y - 5}H${x + 2}Q${x + 5} ${y - 5} ${x + 5} ${y - 2}Q${x + 5} ${y} ${x} ${y}H${x - 3}M${x} ${y}H${x + 2}Q${x + 5} ${y} ${x + 5} ${y + 3}Q${x + 5} ${y + 5} ${x + 2} ${y + 5}H${x - 3}V${y - 5}`), (x, y) => P(`M${x - 5} ${y + 5}L${x} ${y - 5}L${x + 5} ${y + 5}M${x - 3} ${y + 1}H${x + 3}`), (x, y) => cross(x, y, 4)]),
  C(200, 80, 14), P('M192 74Q200 82 208 74M192 86Q200 78 208 86'), C(172, 108, 6), C(228, 108, 6),
].join('');

const SWITCH_PRO = [
  P('M112 52C150 44 250 44 288 52C324 54 352 74 364 108C380 152 390 198 378 222C366 244 338 244 320 226C302 206 292 190 272 182C244 172 156 172 128 182C108 190 98 206 80 226C62 244 34 244 22 222C10 198 20 152 36 108C48 74 76 54 112 52Z'),
  stick(112, 100, 21), plus(160, 150, 17, 6), stick(244, 150, 20),
  four(300, 100, 22, 10), P('M184 84H194M189 79V89'), P('M206 84H216'), C(176, 112, 6), rrect(218, 106, 12, 12, 2),
].join('');

const GENERIC = [
  P('M100 70H300C346 70 380 104 380 150C380 196 350 222 318 222C292 222 278 204 262 186H138C122 204 108 222 82 222C50 222 20 196 20 150C20 104 54 70 100 70Z'),
  plus(98, 132, 20, 7), four(302, 132, 22, 10), stick(160, 172, 18), stick(240, 172, 18), pill(176, 118, 18, 8), pill(206, 118, 18, 8),
].join('');

const TV_REMOTE = [
  rrect(168, 8, 64, 244, 16), C(200, 30, 7), P('M200 24V30'),
  C(200, 88, 26), C(200, 88, 10), P('M200 66V70M200 106V110M178 88H182M218 88H222'),
  C(184, 134, 8), C(216, 134, 8), rrect(188, 160, 24, 54, 12), P('M196 176H204M200 172V180M196 200H204'), C(200, 232, 5),
].join('');

const WIIMOTE = [
  rrect(176, 6, 48, 248, 20), plus(200, 48, 14, 5), C(200, 92, 13),
  C(186, 136, 5), C(200, 136, 6), C(214, 136, 5), C(200, 188, 9), C(200, 214, 9),
  P('M186 240H190M196 240H200M206 240H210M216 240H220'),
].join('');

const JOYCONS = [
  P('M190 20V240H160C140 240 128 226 128 206V54C128 34 140 20 160 20Z'),
  P('M210 20H240C260 20 272 34 272 54V206C272 226 260 240 240 240H210Z'),
  stick(160, 70, 15), four(160, 140, 15, 7), P('M174 40H184'), rrect(166, 196, 12, 12, 2),
  four(240, 70, 15, 7), stick(240, 140, 15), P('M216 40H226M221 35V45'), C(230, 202, 6),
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
  return `<svg class="wctl ${cls}" viewBox="0 0 400 260" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${c.svg}</svg>`;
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
