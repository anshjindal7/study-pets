// Renders every pose for both dogs into a BMP contact sheet for checking the art.
// Usage: node tools/contact-sheet.js out.bmp [scale]
const path = require('path');
const fs = require('fs');
require(path.join(__dirname, '..', 'web', 'dog-engine.js'));
const E = globalThis.StudyPupEngine;

const scale = +(process.argv[3] || 4);
const POSES = [
  ['stand', { pose: 'stand', tailWag: 0 }],
  ['walk A', { pose: 'stand', walk: 0.8, stride: 1.6, lift: 1.8, bob: 0 }],
  ['walk B', { pose: 'stand', walk: 0.8 + Math.PI, stride: 1.6, lift: 1.8, bob: 1 }],
  ['sit', { pose: 'sit' }],
  ['lie', { pose: 'lie' }],
  ['sleep', { pose: 'lie', eyes: 'closed', head: [0, 3], headRot: 0.12, earRot: 0.25, breath: 1 }],
  ['play bow', { pose: 'bow', tailWag: 2, mouth: 'open', eyes: 'happy' }],
  ['eat', { pose: 'stand', head: [0, 22], mouth: 'chew1', eyes: 'closed', prop: 'bowl' }],
  ['happy', { pose: 'stand', mouth: 'open', eyes: 'happy', blush: 1, bob: -3 }],
  ['study', { pose: 'sit', glasses: 1, prop: 'book', look: 1 }],
  ['sad', { pose: 'lie', eyes: 'sad', earRot: 0.6, mouth: 'flat', tear: 1 }],
  ['ball', { pose: 'stand', mouthItem: 'ball', eyes: 'happy' }],
];
const breeds = ['corgi', 'golden'];
const cols = POSES.length, cw = E.W * scale, ch = E.H * scale;
const SW = cols * cw, SH = breeds.length * ch;
const img = Buffer.alloc(SW * SH * 3, 0xee);

breeds.forEach((b, r) => POSES.forEach(([, st], c) => {
  const buf = E.renderDog(b, st);
  if (st.prop) {
    const p = E.PROPS[st.prop];
    const px = st.prop === 'book' ? 22 : 21, py = E.BREEDS[b].ground + E.OY - p.rows.length + 1;
    E.stamp(buf, px, py, p.rows, p.map);
  }
  for (let y = 0; y < E.H; y++) for (let x = 0; x < E.W; x++) {
    let col = buf[y * E.W + x];
    let rgb = col ? [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)]
      : ((x + y) % 2 ? [236, 236, 232] : [226, 226, 222]);
    for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) {
      const X = c * cw + x * scale + i, Y = r * ch + y * scale + j;
      const o = (Y * SW + X) * 3; img[o] = rgb[2]; img[o + 1] = rgb[1]; img[o + 2] = rgb[0];
    }
  }
}));

// Minimal 24-bit BMP writer (top-down rows via negative height).
const rowSize = Math.ceil(SW * 3 / 4) * 4;
const hdr = Buffer.alloc(54);
hdr.write('BM'); hdr.writeUInt32LE(54 + rowSize * SH, 2); hdr.writeUInt32LE(54, 10);
hdr.writeUInt32LE(40, 14); hdr.writeInt32LE(SW, 18); hdr.writeInt32LE(-SH, 22);
hdr.writeUInt16LE(1, 26); hdr.writeUInt16LE(24, 28); hdr.writeUInt32LE(rowSize * SH, 34);
const body = Buffer.alloc(rowSize * SH);
for (let y = 0; y < SH; y++) img.copy(body, y * rowSize, y * SW * 3, (y + 1) * SW * 3);
fs.writeFileSync(process.argv[2], Buffer.concat([hdr, body]));
console.log('wrote', process.argv[2], SW + 'x' + SH);
