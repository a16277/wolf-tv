// Wolf TV: a DSU (cemuhook) server, so Dolphin sees the camera players as
// controllers with motion (like a Wii Remote: point, tilt, shake, swing).
// Protocol: https://v1993.github.io/cemuhook-protocol/ (version 1001).
// Up to 4 slots; the renderer (renderer/wolf/camera.js) feeds them ~60 times a second.

const dgram = require('dgram');
const zlib = require('zlib');

const PROTOCOL = 1001;
const MSG_VERSION = 0x100000, MSG_PORTS = 0x100001, MSG_DATA = 0x100002;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = zlib.crc32 || ((buf) => { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; });

class DsuServer {
  constructor(port) {
    this.port = port;
    this.serverId = (Math.random() * 0xffffffff) >>> 0;
    this.slots = [0, 1, 2, 3].map((i) => ({ connected: false, packet: 0, state: blank(), mac: [0xa0, 0x57, 0x0f, 0x00, 0x00, i] }));
    this.clients = new Map();   // "addr:port" -> { addr, port, until, slots:Set|null }
    this.sock = null;
    this.timer = null;
  }

  start() {
    if (this.sock) return;
    const s = dgram.createSocket('udp4');
    s.on('message', (msg, rinfo) => this.onMessage(msg, rinfo));
    s.on('error', (e) => console.warn('[dsu]', e.message));
    s.bind(this.port, '127.0.0.1');
    this.sock = s;
    this.timer = setInterval(() => this.broadcast(), 1000 / 60);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.sock) try { this.sock.close(); } catch {}
    this.sock = null;
  }

  /** state: { connected, buttons:{...}, lx, ly, rx, ry (-1..1), accel:[x,y,z] g, gyro:[pitch,yaw,roll] deg/s } */
  update(slot, state) {
    const s = this.slots[slot];
    if (!s) return;
    s.connected = !!state.connected;
    s.state = { ...blank(), ...state };
  }

  header(payloadLen) {
    const b = Buffer.alloc(16);
    b.write('DSUS', 0, 'latin1');
    b.writeUInt16LE(PROTOCOL, 4);
    b.writeUInt16LE(payloadLen, 6);
    b.writeUInt32LE(0, 8);
    b.writeUInt32LE(this.serverId, 12);
    return b;
  }

  finish(buf) {
    buf.writeUInt32LE(0, 8);
    buf.writeUInt32LE(crc32(buf), 8);
    return buf;
  }

  portInfo(buf, off, i) {
    const s = this.slots[i];
    buf.writeUInt8(i, off);
    buf.writeUInt8(s.connected ? 2 : 0, off + 1);         // state: connected
    buf.writeUInt8(s.connected ? 2 : 0, off + 2);         // model: full gyro
    buf.writeUInt8(s.connected ? 2 : 0, off + 3);         // connection: Bluetooth
    for (let k = 0; k < 6; k++) buf.writeUInt8(s.connected ? s.mac[k] : 0, off + 4 + k);
    buf.writeUInt8(s.connected ? 0x05 : 0, off + 10);     // battery: full
  }

  onMessage(msg, rinfo) {
    if (msg.length < 20 || msg.toString('latin1', 0, 4) !== 'DSUC') return;
    const type = msg.readUInt32LE(16);
    const key = `${rinfo.address}:${rinfo.port}`;
    if (type === MSG_VERSION) {
      const b = Buffer.concat([this.header(6), Buffer.alloc(6)]);
      b.writeUInt32LE(MSG_VERSION, 16);
      b.writeUInt16LE(PROTOCOL, 20);
      this.send(this.finish(b), rinfo);
    } else if (type === MSG_PORTS) {
      const count = Math.min(4, msg.readInt32LE(20));
      for (let k = 0; k < count; k++) {
        const slot = msg.readUInt8(24 + k);
        if (slot > 3) continue;
        const b = Buffer.concat([this.header(16), Buffer.alloc(16)]);
        b.writeUInt32LE(MSG_PORTS, 16);
        this.portInfo(b, 20, slot);
        this.send(this.finish(b), rinfo);
      }
    } else if (type === MSG_DATA) {
      const flags = msg.readUInt8(20), slot = msg.readUInt8(21);
      const c = this.clients.get(key) || { addr: rinfo.address, port: rinfo.port, slots: new Set(), all: false };
      if (flags === 0) c.all = true;
      else if (flags & 1) c.slots.add(slot);
      else c.all = true;   // (MAC-based: we have one MAC per slot, send them all)
      c.until = Date.now() + 5000;
      this.clients.set(key, c);
    }
  }

  send(buf, r) {
    if (this.sock) this.sock.send(buf, r.port, r.address, () => {});
  }

  broadcast() {
    const now = Date.now();
    for (const [k, c] of this.clients) if (c.until < now) this.clients.delete(k);
    if (!this.clients.size) return;
    for (let i = 0; i < 4; i++) {
      const s = this.slots[i];
      if (!s.connected) continue;
      const pkt = this.dataPacket(i);
      for (const c of this.clients.values()) if (c.all || c.slots.has(i)) this.send(pkt, { address: c.addr, port: c.port });
    }
  }

  dataPacket(i) {
    const s = this.slots[i], st = s.state, B = st.buttons || {};
    const b = Buffer.concat([this.header(84), Buffer.alloc(84)]);
    let o = 16;
    b.writeUInt32LE(MSG_DATA, o); o += 4;
    this.portInfo(b, o, i); o += 11;
    b.writeUInt8(1, o); o += 1;
    b.writeUInt32LE(s.packet++ >>> 0, o); o += 4;
    const b1 = (B.left ? 0x80 : 0) | (B.down ? 0x40 : 0) | (B.right ? 0x20 : 0) | (B.up ? 0x10 : 0) | (B.options ? 0x08 : 0) | (B.r3 ? 0x04 : 0) | (B.l3 ? 0x02 : 0) | (B.share ? 0x01 : 0);
    const b2 = (B.triangle ? 0x80 : 0) | (B.circle ? 0x40 : 0) | (B.cross ? 0x20 : 0) | (B.square ? 0x10 : 0) | (B.r1 ? 0x08 : 0) | (B.l1 ? 0x04 : 0) | (B.r2 ? 0x02 : 0) | (B.l2 ? 0x01 : 0);
    b.writeUInt8(b1, o++); b.writeUInt8(b2, o++);
    b.writeUInt8(B.ps ? 1 : 0, o++);
    b.writeUInt8(B.touch ? 1 : 0, o++);
    const ax = (v) => Math.max(0, Math.min(255, Math.round(128 + (v || 0) * 127)));
    b.writeUInt8(ax(st.lx), o++); b.writeUInt8(ax(-(st.ly || 0)), o++); b.writeUInt8(ax(st.rx), o++); b.writeUInt8(ax(-(st.ry || 0)), o++);
    const an = (on) => (on ? 255 : 0);
    for (const k of ['left', 'down', 'right', 'up', 'triangle', 'circle', 'cross', 'square', 'r1', 'l1', 'r2', 'l2']) b.writeUInt8(an(B[k]), o++);
    o += 12;   // two touches: none
    b.writeBigUInt64LE(BigInt(Math.round(performance.now() * 1000)), o); o += 8;
    const acc = st.accel || [0, 1, 0], gyro = st.gyro || [0, 0, 0];
    for (const v of acc) { b.writeFloatLE(v, o); o += 4; }
    for (const v of gyro) { b.writeFloatLE(v, o); o += 4; }
    return this.finish(b);
  }
}

function blank() {
  return { connected: false, buttons: {}, lx: 0, ly: 0, rx: 0, ry: 0, accel: [0, 1, 0], gyro: [0, 0, 0] };
}

module.exports = { DsuServer, crc32 };
