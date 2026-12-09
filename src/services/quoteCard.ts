/**
 * Dibuja una cita como imagen de 1080 × 1350 (el formato vertical de una publicación de
 * Instagram), con los colores del tema que tengas puesto, para compartirla.
 */
import type { Book } from '../types';
import { drawCover, loadFonts, loadImage, roundRect, wrap } from './yearCard';

const W = 1080;
const H = 1350;
const SERIF = '"Playfair Display", Georgia, serif';
const SANS = 'Nunito, system-ui, sans-serif';

type Rgb = [number, number, number];

/** El color de una variable CSS del tema, ya resuelto (también si es un `color-mix`). */
function themeColor(name: string, fallback: Rgb): Rgb {
  try {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    probe.style.display = 'none';
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    const n = value.match(/[\d.]+/g)?.map(Number);
    // «rgb(1, 2, 3)» o «color(srgb 0.1 0.2 0.3)».
    if (n && n.length >= 3) return (value.startsWith('color(') ? n.slice(0, 3).map((v) => Math.round(v * 255)) : n.slice(0, 3)) as Rgb;
  } catch {
    /* sin DOM: el de siempre */
  }
  return fallback;
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as Rgb;
const css = ([r, g, b]: Rgb, alpha = 1) => `rgba(${r}, ${g}, ${b}, ${alpha})`;
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

export interface QuoteCardInput {
  text: string;
  book: Book;
  owner: string;
}

export async function renderQuoteCard({ text, book, owner }: QuoteCardInput): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no puede dibujar la tarjeta.');

  const accent = themeColor('--accent', [236, 72, 153]);
  const second = themeColor('--second', [167, 139, 250]);
  const ink = mix(accent, BLACK, 0.72);
  const inkSoft = mix(accent, BLACK, 0.45);

  const [, , img] = await Promise.all([
    loadFonts(),
    document.fonts?.load(`italic 600 60px ${SERIF}`).catch(() => null),
    book.cover ? loadImage(book.cover) : Promise.resolve(null),
  ]);

  // Fondo: degradado suave de los dos colores del tema, con lunares.
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, css(mix(accent, WHITE, 0.62)));
  g.addColorStop(1, css(mix(second, WHITE, 0.55)));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  for (let y = 22; y < H; y += 44) {
    for (let x = (y / 44) % 2 ? 22 : 44; x < W; x += 44) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // La tarjeta blanca.
  const cx = 70;
  const cy = 70;
  const cw = W - 140;
  const ch = H - 210;
  ctx.save();
  ctx.shadowColor = css(mix(accent, BLACK, 0.5), 0.3);
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 16;
  roundRect(ctx, cx, cy, cw, ch, 44);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.restore();

  // Comillas grandes.
  ctx.fillStyle = css(accent, 0.9);
  ctx.font = `700 300px ${SERIF}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText('“', cx + 60, cy + 250);

  // La cita: la letra más grande con la que quepa en su hueco.
  const pad = 110;
  const maxW = W - pad * 2;
  const top = cy + 230;
  const bottom = cy + ch - 330;
  const clean = text.replace(/\s+/g, ' ').trim();
  let size = 76;
  let lines: string[] = [];
  for (; size >= 34; size -= 2) {
    ctx.font = `italic 600 ${size}px ${SERIF}`;
    const fits = Math.floor((bottom - top) / (size * 1.38));
    lines = wrap(ctx, clean, maxW, 99);
    if (lines.length <= fits) break;
  }
  const lh = size * 1.38;
  const room = Math.max(1, Math.floor((bottom - top) / lh));
  if (lines.length > room) {
    ctx.font = `italic 600 ${size}px ${SERIF}`;
    lines = wrap(ctx, clean, maxW, room);
  }
  ctx.fillStyle = css(ink);
  ctx.font = `italic 600 ${size}px ${SERIF}`;
  ctx.textBaseline = 'top';
  // Centrada en vertical en su hueco.
  const start = top + (bottom - top - lines.length * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, pad, start + i * lh));

  // Raya y el libro.
  const by = cy + ch - 290;
  ctx.fillStyle = css(accent);
  roundRect(ctx, pad, by, 90, 8, 4);
  ctx.fill();

  const coverW = 140;
  const coverH = 210;
  drawCover(ctx, book, img, pad, by + 45, coverW, coverH);

  const tx = pad + coverW + 40;
  const tw = W - pad - tx;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = css(ink);
  ctx.font = `700 46px ${SERIF}`;
  const titleLines = wrap(ctx, book.title, tw, 2);
  titleLines.forEach((l, i) => ctx.fillText(l, tx, by + 80 + i * 58));
  if (book.author) {
    ctx.fillStyle = css(inkSoft);
    ctx.font = `700 34px ${SANS}`;
    ctx.fillText(wrap(ctx, book.author, tw, 1)[0], tx, by + 92 + titleLines.length * 58);
  }

  // Firma.
  ctx.fillStyle = css(ink);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `italic 700 40px ${SERIF}`;
  ctx.fillText('BookPlay', W / 2, H - 62);
  ctx.font = `700 26px ${SANS}`;
  ctx.fillStyle = css(inkSoft);
  ctx.fillText(`De la biblioteca de ${owner}`, W / 2, H - 26);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se ha podido crear la imagen.'))), 'image/png'));
}
