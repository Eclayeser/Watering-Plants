'use strict';
// Draws the app icon (a sprout in a terracotta pot) and saves it as assets/plant-watering.ico (Windows),
// assets/plant-watering.icns (macOS) and assets/plant-watering.png (Linux).
// Run once with: node scripts/make-icon.js  (the .ico is already included, so this is only needed to change it)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const COLORS = {
  ground: [63, 94, 69],    // ink green circle
  leaf: [214, 230, 202],
  rim: [180, 83, 42],
  pot: [201, 118, 79],
};

// Shapes in a 256 x 256 design space, drawn back to front.
function insideEllipse(x, y, cx, cy, rx, ry, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const dx = x - cx, dy = y - cy;
  const u = dx * c + dy * s, v = -dx * s + dy * c;
  return (u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1;
}
function insideRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
const shapes = [
  [COLORS.ground, (x, y) => (x - 128) ** 2 + (y - 128) ** 2 <= 124 * 124],
  [COLORS.leaf, (x, y) => insideRoundRect(x, y, 122, 74, 134, 140, 6)],
  [COLORS.leaf, (x, y) => insideEllipse(x, y, 94, 92, 38, 19, Math.PI * 0.2)],
  [COLORS.leaf, (x, y) => insideEllipse(x, y, 164, 74, 42, 20, -Math.PI * 0.22)],
  [COLORS.pot, (x, y) => {
    if (y < 150 || y > 212) return false;
    const t = (y - 150) / 62;
    return x >= 84 + 14 * t && x <= 172 - 14 * t;
  }],
  [COLORS.rim, (x, y) => insideRoundRect(x, y, 72, 132, 184, 158, 9)],
];

function render(size) {
  const px = Buffer.alloc(size * size * 4);
  const ss = 4; // 4 x 4 samples per pixel for smooth edges
  for (let py = 0; py < size; py++) {
    for (let pxl = 0; pxl < size; pxl++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = ((pxl + (sx + 0.5) / ss) / size) * 256;
          const y = ((py + (sy + 0.5) / ss) / size) * 256;
          let col = null;
          for (const [c, test] of shapes) if (test(x, y)) col = c;
          if (col) { r += col[0]; g += col[1]; b += col[2]; a += 1; }
        }
      }
      const i = (py * size + pxl) * 4;
      if (a) { px[i] = r / a; px[i + 1] = g / a; px[i + 2] = b / a; }
      px[i + 3] = Math.round((a / (ss * ss)) * 255);
    }
  }
  return px;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size) {
  const rgba = render(size);
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const sizes = [256, 64, 48, 32, 24, 16];
const images = sizes.map(png);
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((s, i) => {
  const e = Buffer.alloc(16);
  e[0] = s === 256 ? 0 : s; e[1] = s === 256 ? 0 : s;
  e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(images[i].length, 8); e.writeUInt32LE(offset, 12);
  offset += images[i].length;
  return e;
});
const out = path.join(__dirname, '..', 'assets', 'plant-watering.ico');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([header, ...entries, ...images]));
fs.writeFileSync(path.join(__dirname, '..', 'assets', 'plant-watering.png'), images[0]);
console.log('Saved', out);

// macOS icon (.icns): the same picture as PNG images in the sizes Finder and the Dock use.
const icnsTypes = [['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]];
const icnsEntries = icnsTypes.map(([type, size]) => {
  const data = png(size);
  const head = Buffer.alloc(8);
  head.write(type, 0, 'ascii');
  head.writeUInt32BE(data.length + 8, 4);
  return Buffer.concat([head, data]);
});
const icnsBody = Buffer.concat(icnsEntries);
const icnsHead = Buffer.alloc(8);
icnsHead.write('icns', 0, 'ascii');
icnsHead.writeUInt32BE(icnsBody.length + 8, 4);
const icnsOut = path.join(__dirname, '..', 'assets', 'plant-watering.icns');
fs.writeFileSync(icnsOut, Buffer.concat([icnsHead, icnsBody]));
console.log('Saved', icnsOut);
