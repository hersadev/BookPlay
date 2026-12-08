// Genera los iconos PNG de la app sin dependencias: libros de pie y una pila sobre una balda
// rosa, con un corazón, sobre fondo pastel. Uso: npm run icons
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const TOP = hex('#fdf2f8');
const BOTTOM = hex('#f5d0fe');
const PLANK = hex('#e48fb2');
const PLANK_LIGHT = hex('#f6c9da');
const BOOKS = [
  { x0: 0.22, x1: 0.34, top: 0.3, color: hex('#ec4899') },
  { x0: 0.355, x1: 0.48, top: 0.23, color: hex('#8b5cf6') },
  { x0: 0.495, x1: 0.6, top: 0.33, color: hex('#fb7185') },
];
// Pila de libros tumbados a la derecha, con el corazón encima.
const STACK = [
  { x0: 0.62, x1: 0.81, y0: 0.625, y1: 0.7, color: hex('#fdba74') },
  { x0: 0.64, x1: 0.79, y0: 0.555, y1: 0.625, color: hex('#c4b5fd') },
];
const BAND = hex('#ffffff');
const HEART = hex('#ec4899');

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const S = 4; // supermuestreo para suavizar bordes
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const p = pixel((x + (sx + 0.5) / S) / size, (y + (sy + 0.5) / S) / size);
          if (!p) continue;
          r += p[0]; g += p[1]; b += p[2]; a += 1;
        }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = a ? r / a : 0; raw[o + 1] = a ? g / a : 0; raw[o + 2] = a ? b / a : 0;
      raw[o + 3] = Math.round((a / (S * S)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

/** Corazón centrado en (cx, cy) con semiancho s. */
function inHeart(x, y, cx, cy, s) {
  const u = (x - cx) / s, v = -(y - cy) / s + 0.15;
  return (u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0;
}

/** Dibujo en coordenadas 0..1; devuelve el color o null (transparente). */
function scene(x, y) {
  // Lomo con dos bandas claras, como en los libros de verdad.
  const spine = (lx, ly, x0, x1, top, color) => {
    if (!inRoundRect(lx, ly, x0, top, x1, 0.7, 0.012)) return null;
    const h = 0.7 - top;
    const t = (ly - top) / h;
    if ((t > 0.14 && t < 0.19) || (t > 0.8 && t < 0.85)) return BAND;
    return color;
  };
  for (const b of BOOKS) {
    const c = spine(x, y, b.x0, b.x1, b.top, b.color);
    if (c) return c;
  }
  for (const b of STACK) {
    if (!inRoundRect(x, y, b.x0, b.y0, b.x1, b.y1, 0.012)) continue;
    const t = (x - b.x0) / (b.x1 - b.x0);
    return (t > 0.1 && t < 0.15) || (t > 0.85 && t < 0.9) ? BAND : b.color;
  }
  if (inRoundRect(x, y, 0.17, 0.7, 0.83, 0.765, 0.02)) return y < 0.715 ? PLANK_LIGHT : PLANK;
  if (inHeart(x, y, 0.715, 0.44, 0.07)) return HEART;
  return null;
}

function icon(size, { maskable = false, rounded = true } = {}) {
  // El icono «maskable» se recorta en círculo: el dibujo va más pequeño, dentro de la zona segura.
  const k = maskable ? 0.82 : 1;
  return png(size, (x, y) => {
    if (rounded && !maskable && !inRoundRect(x, y, 0, 0, 1, 1, 0.22)) return null;
    const p = scene(0.5 + (x - 0.5) / k, 0.5 + (y - 0.5) / k + (maskable ? 0 : 0.02));
    if (p) return p;
    return TOP.map((t, i) => Math.round(t + (BOTTOM[i] - t) * y));
  });
}

writeFileSync('public/icons/icon-192.png', icon(192));
writeFileSync('public/icons/icon-512.png', icon(512));
writeFileSync('public/icons/maskable-512.png', icon(512, { maskable: true }));
// iOS pone su propio redondeo y pinta de negro lo transparente: cuadrado y sin huecos.
writeFileSync('public/icons/apple-touch-icon.png', icon(180, { rounded: false }));
console.log('Iconos generados en public/icons/');
