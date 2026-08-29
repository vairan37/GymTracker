// Generates the PWA app icons as plain PNGs using only Node core (zlib for
// DEFLATE, a hand-rolled CRC32) — no image library needed for a few flat
// shapes. Run once; the output is committed as a static asset like any
// other icon, not regenerated at build time.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.writeUInt8(8, 8); // bit depth
  ihdr.writeUInt8(6, 9); // color type: RGBA
  ihdr.writeUInt8(0, 10);
  ihdr.writeUInt8(0, 11);
  ihdr.writeUInt8(0, 12);

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter: none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw);

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Draws a simple barbell glyph (bar + two weight plates) in white over a
// solid accent-colored square — legible at small sizes, no external assets.
function drawIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const [bgR, bgG, bgB] = hexToRgb("#f4511e");
  const [fgR, fgG, fgB] = [255, 255, 255];

  const cx = size / 2;
  const cy = size / 2;
  const barHalfLen = size * 0.28;
  const barHalfThick = size * 0.045;
  const plateOuterR = size * 0.16;
  const plateInnerR = size * 0.09;
  const plateCenterOffset = barHalfLen + plateOuterR * 0.55;

  function setPixel(x, y, r, g, b, a) {
    const i = (y * size + x) * 4;
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = a;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let isFg = false;

      // Horizontal bar
      if (
        Math.abs(x - cx) <= barHalfLen &&
        Math.abs(y - cy) <= barHalfThick
      ) {
        isFg = true;
      }

      // Two weight plates (rounded rectangles approximated as circles)
      for (const side of [-1, 1]) {
        const plateCx = cx + side * plateCenterOffset;
        const dx = x - plateCx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= plateOuterR && dist >= plateInnerR * 0.0) {
          if (dist <= plateOuterR) isFg = true;
        }
      }

      if (isFg) {
        setPixel(x, y, fgR, fgG, fgB, 255);
      } else {
        setPixel(x, y, bgR, bgG, bgB, 255);
      }
    }
  }

  return rgba;
}

mkdirSync("public/icons", { recursive: true });

for (const size of [180, 192, 512]) {
  const rgba = drawIcon(size);
  const png = encodePng(size, size, rgba);
  const path = `public/icons/icon-${size}.png`;
  writeFileSync(path, png);
  console.log(`wrote ${path} (${png.length} bytes)`);
}
