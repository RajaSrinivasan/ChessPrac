import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function png(size, paint) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * stride;
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = paint(x, y, size);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function paint(x, y, size, maskable) {
  const margin = maskable ? size * 0.16 : size * 0.06;
  const background = [26, 22, 18, 255];
  if (x < margin || y < margin || x >= size - margin || y >= size - margin) return background;
  const span = size - margin * 2;
  const cell = span / 4;
  const col = Math.min(3, Math.floor((x - margin) / cell));
  const row = Math.min(3, Math.floor((y - margin) / cell));
  const light = (row + col) % 2 === 0;
  let color = light ? [243, 226, 196, 255] : [181, 136, 99, 255];
  const dx = x + 0.5 - size / 2;
  const dy = y + 0.5 - size / 2;
  const dist = Math.hypot(dx, dy);
  const radius = size * 0.2;
  if (dist <= radius) color = [15, 110, 86, 255];
  const outer = radius * 0.62;
  const inner = radius * 0.36;
  if (dist <= outer && dist >= inner) color = [255, 253, 248, 255];
  if (dx > 0 && dy > 0 && Math.abs(dy - dx) <= size * 0.028 && dist < radius * 0.92 && dist > inner * 0.8) {
    color = [255, 253, 248, 255];
  }
  return color;
}

writeFileSync("public/icon-192.png", png(192, (x, y, size) => paint(x, y, size, false)));
writeFileSync("public/icon-512.png", png(512, (x, y, size) => paint(x, y, size, false)));
writeFileSync("public/icon-512-maskable.png", png(512, (x, y, size) => paint(x, y, size, true)));
writeFileSync("public/apple-touch-icon.png", png(180, (x, y, size) => paint(x, y, size, false)));
console.log("wrote icons");
