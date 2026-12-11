const { DsuServer, crc32 } = require('../../main/wolf/dsu.js');
const dgram = require('dgram');
const srv = new DsuServer(26799); srv.start();
srv.update(0, { connected: true, buttons: { cross: true, up: true }, accel: [0.1, 0.9, 0.2], gyro: [10, -5, 2] });
const c = dgram.createSocket('udp4');
function req(type, extra) { const b = Buffer.alloc(20 + extra.length); b.write('DSUC',0,'latin1'); b.writeUInt16LE(1001,4); b.writeUInt16LE(4+extra.length,6); b.writeUInt32LE(1234,12); b.writeUInt32LE(type,16); extra.copy(b,20); b.writeUInt32LE(0,8); b.writeUInt32LE(crc32(b),8); c.send(b, 26799, '127.0.0.1'); }
const got = {};
c.on('message', (m) => {
  const crc = m.readUInt32LE(8); const z = Buffer.from(m); z.writeUInt32LE(0,8);
  const type = m.readUInt32LE(16); got[type.toString(16)] = (got[type.toString(16)]||0)+1;
  if (type === 0x100002 && got['100002'] === 1) console.log('data len', m.length, 'crc ok', crc === crc32(z), 'slot', m[20], 'state', m[21], 'btn1', m[36].toString(16), 'btn2', m[37].toString(16), 'accelY', m.readFloatLE(76+4).toFixed(2), 'gyroP', m.readFloatLE(88).toFixed(1));
  if (type === 0x100001 && got['100001'] <= 2) console.log('ports slot', m[20], 'connected', m[21] === 2);
});
c.bind(() => {
  req(0x100000, Buffer.alloc(0));
  const p = Buffer.alloc(6); p.writeInt32LE(2,0); p[4]=0; p[5]=1; req(0x100001, p);
  req(0x100002, Buffer.from([0,0,0,0,0,0,0,0]));
  setTimeout(() => { console.log('packets', JSON.stringify(got)); process.exit(0); }, 500);
});
