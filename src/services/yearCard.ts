/**
 * Dibuja la tarjeta del resumen del año en un canvas de 1080 × 1920 (formato de historia
 * de Instagram) y la entrega como PNG.
 *
 * Las portadas se piden en modo CORS para que el canvas no quede «manchado» y se pueda
 * exportar; las que no lo permiten (o fallan) se pintan como la portada inventada de la app.
 */
import { fakePalette } from '../components/Cover';
import type { YearStats } from '../engine/library';
import type { Book } from '../types';

const W = 1080;
const H = 1920;
const PAD = 80;

const INK = '#4a2545';
const INK_SOFT = '#8a6283';
const ROSE = '#ec4899';
const PLUM = '#7e3a75';
const GOLD = '#f6b93b';
const SERIF = '"Playfair Display", Georgia, serif';
const SANS = 'Nunito, system-ui, sans-serif';

type Ctx = CanvasRenderingContext2D;

export function loadImage(src: string, timeout = 7000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), timeout);
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      clearTimeout(timer);
      // Algunos servidores devuelven un píxel vacío en vez de un error.
      resolve(img.naturalWidth < 20 ? null : img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

export async function loadFonts() {
  if (!document.fonts) return;
  await Promise.all(
    [`700 100px ${SERIF}`, `italic 700 60px ${SERIF}`, `800 40px ${SANS}`, `700 40px ${SANS}`].map((f) => document.fonts.load(f).catch(() => null)),
  );
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Parte el texto en líneas que quepan en `max`; la última se corta con «…». */
export function wrap(ctx: Ctx, text: string, max: number, lines: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= max || !line) line = test;
    else {
      out.push(line);
      line = word;
    }
  }
  if (line) out.push(line);
  if (out.length > lines) {
    out.length = lines;
    let last = out[lines - 1];
    while (last && ctx.measureText(`${last}…`).width > max) last = last.slice(0, -1);
    out[lines - 1] = `${last.trimEnd()}…`;
  }
  // Una palabra sola más ancha que la línea también se corta.
  return out.map((l) => {
    if (ctx.measureText(l).width <= max) return l;
    let s = l;
    while (s && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
    return `${s}…`;
  });
}

/** Ajusta el tamaño de letra hasta que el texto quepa en una línea. */
function fit(ctx: Ctx, text: string, max: number, weight: string, size: number, family: string, min = 24) {
  let s = size;
  do ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > max && (s -= 2) > min);
}

function background(ctx: Ctx) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#fbcfe8');
  g.addColorStop(0.5, '#f5d0fe');
  g.addColorStop(1, '#ddd6fe');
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

  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = `520px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✿', W - 60, H - 120);
  ctx.fillText('✿', 40, 140);
  ctx.restore();
}

/** Una portada (real o inventada) con esquinas redondeadas y sombra. */
export function drawCover(ctx: Ctx, book: Book, img: HTMLImageElement | null, x: number, y: number, w: number, h: number, tilt = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(tilt);
  ctx.translate(-w / 2, -h / 2);

  ctx.save();
  ctx.shadowColor = 'rgba(120, 40, 100, 0.35)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  roundRect(ctx, 0, 0, w, h, 10);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.restore();

  roundRect(ctx, 0, 0, w, h, 10);
  ctx.clip();
  if (img) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * scale;
    const ih = img.naturalHeight * scale;
    ctx.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
  } else {
    const [a, b] = fakePalette(book.title);
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(w * 0.22)}px ${SERIF}`;
    ctx.globalAlpha = 0.85;
    ctx.fillText('✿', w / 2, h * 0.24);
    ctx.globalAlpha = 1;
    const size = Math.max(14, Math.round(w * 0.15));
    ctx.font = `700 ${size}px ${SERIF}`;
    ctx.shadowColor = 'rgba(90, 20, 70, 0.55)';
    ctx.shadowBlur = 4;
    const lines = wrap(ctx, book.title, w * 0.84, 4);
    lines.forEach((l, i) => ctx.fillText(l, w / 2, h * 0.56 + (i - (lines.length - 1) / 2) * size * 1.15));
  }
  ctx.restore();
}

function pill(ctx: Ctx, text: string, cx: number, y: number) {
  ctx.font = `800 40px ${SANS}`;
  const w = ctx.measureText(text).width + 64;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  roundRect(ctx, cx - w / 2, y, w, 76, 38);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, y + 40);
  return w;
}

export interface CardInput {
  owner: string;
  stats: YearStats;
}

const fmt = (n: number) => n.toLocaleString('es-ES');

export async function renderYearCard({ owner, stats }: CardInput): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no puede dibujar la tarjeta.');

  const books = stats.finished;
  const MAX_COVERS = 12;
  const shown = books.length > MAX_COVERS ? books.slice(0, MAX_COVERS - 1) : books;
  const toLoad = [...shown, ...(stats.best && !shown.includes(stats.best) ? [stats.best] : [])];
  const [, ...images] = await Promise.all([loadFonts(), ...toLoad.map((b) => (b.cover ? loadImage(b.cover) : Promise.resolve(null)))]);
  const imageOf = new Map(toLoad.map((b, i) => [b.id, images[i] as HTMLImageElement | null]));

  background(ctx);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Cabecera
  ctx.fillStyle = ROSE;
  ctx.font = `800 40px ${SANS}`;
  ctx.letterSpacing = '8px';
  ctx.fillText('MI AÑO LECTOR', W / 2, 170);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = PLUM;
  ctx.font = `700 230px ${SERIF}`;
  ctx.fillText(String(stats.year), W / 2, 390);
  ctx.fillStyle = INK_SOFT;
  fit(ctx, `La biblioteca de ${owner}`, W - PAD * 2, 'italic 700', 52, SERIF);
  ctx.fillText(`La biblioteca de ${owner}`, W / 2, 470);

  // Cifra principal
  const n = books.length;
  ctx.fillStyle = INK;
  ctx.font = `700 150px ${SERIF}`;
  const num = fmt(n);
  const label = n === 1 ? ' libro leído' : ' libros leídos';
  const numW = ctx.measureText(num).width;
  ctx.font = `800 58px ${SANS}`;
  const labelW = ctx.measureText(label).width;
  const startX = (W - numW - labelW) / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = ROSE;
  ctx.font = `700 150px ${SERIF}`;
  ctx.fillText(num, startX, 660);
  ctx.fillStyle = INK;
  ctx.font = `800 58px ${SANS}`;
  ctx.fillText(label, startX + numW, 660);
  ctx.textAlign = 'center';
  if (stats.pages > 0) {
    ctx.fillStyle = INK_SOFT;
    ctx.font = `700 42px ${SANS}`;
    ctx.fillText(`${fmt(stats.pages)} páginas`, W / 2, 728);
  }

  // Portadas
  const gridTop = 790;
  const many = books.length > 5;
  const cols = many ? 6 : Math.max(1, books.length);
  const gap = many ? 22 : 30;
  const cw = many ? (W - PAD * 2 - gap * 5) / 6 : 170;
  const ch = cw * 1.5;
  const rows = many ? 2 : 1;
  const gridH = rows * ch + (rows - 1) * gap;
  shown.forEach((b, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const inRow = Math.min(cols, shown.length - r * cols);
    const rowW = inRow * cw + (inRow - 1) * gap;
    const x = (W - rowW) / 2 + c * (cw + gap);
    const y = gridTop + (many ? r * (ch + gap) : (2 * 136 * 1.5 + 22 - ch) / 2);
    drawCover(ctx, b, imageOf.get(b.id) ?? null, x, y, cw, ch, ((i % 3) - 1) * 0.03);
  });
  if (books.length > MAX_COVERS) {
    const x = PAD + 5 * (cw + gap);
    const y = gridTop + ch + gap;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    roundRect(ctx, x, y, cw, ch, 10);
    ctx.fill();
    ctx.fillStyle = PLUM;
    ctx.font = `700 52px ${SERIF}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`+${books.length - shown.length}`, x + cw / 2, y + ch / 2 - 10);
    ctx.font = `800 26px ${SANS}`;
    ctx.fillText('más', x + cw / 2, y + ch / 2 + 36);
    ctx.textBaseline = 'alphabetic';
  }

  // Mejor puntuado
  const cardTop = gridTop + Math.max(gridH, 2 * 136 * 1.5 + 22) + 50;
  const best = stats.best;
  if (best) {
    const cardH = 330;
    ctx.save();
    ctx.shadowColor = 'rgba(120, 40, 100, 0.25)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    roundRect(ctx, PAD, cardTop, W - PAD * 2, cardH, 36);
    ctx.fill();
    ctx.restore();
    drawCover(ctx, best, imageOf.get(best.id) ?? null, PAD + 40, cardTop + 30, 180, 270, -0.04);

    const tx = PAD + 270;
    const tw = W - PAD - 40 - tx;
    ctx.textAlign = 'left';
    ctx.fillStyle = ROSE;
    ctx.font = `800 32px ${SANS}`;
    ctx.letterSpacing = '6px';
    ctx.fillText('MI FAVORITO', tx, cardTop + 80);
    ctx.letterSpacing = '0px';
    ctx.fillStyle = INK;
    ctx.font = `700 52px ${SERIF}`;
    const titleLines = wrap(ctx, best.title, tw, 2);
    titleLines.forEach((l, i) => ctx.fillText(l, tx, cardTop + 145 + i * 58));
    let y = cardTop + 145 + titleLines.length * 58;
    if (best.author) {
      ctx.fillStyle = PLUM;
      ctx.font = `700 34px ${SANS}`;
      ctx.fillText(wrap(ctx, best.author, tw, 1)[0], tx, y);
      y += 58;
    }
    ctx.font = `48px ${SANS}`;
    for (let s = 0; s < 5; s++) {
      ctx.fillStyle = s < (best.rating ?? 0) ? GOLD : 'rgba(74, 37, 69, 0.15)';
      ctx.fillText('★', tx + s * 54, y);
    }
    ctx.textAlign = 'center';
  }

  // Pastillas con el resto
  const pills: string[] = [];
  pills.push(stats.abandoned.length === 0 ? 'Ninguno abandonado' : `${fmt(stats.abandoned.length)} ${stats.abandoned.length === 1 ? 'abandonado' : 'abandonados'}`);
  if (stats.average !== null) pills.push(`★ ${stats.average.toLocaleString('es-ES')} de media`);
  if (stats.goal) pills.push(`Reto: ${fmt(n)}/${fmt(stats.goal)}${n >= stats.goal ? ' ✓' : ''}`);
  const pillY = best ? cardTop + 330 + 44 : cardTop;
  ctx.font = `800 40px ${SANS}`;
  // Se reparten en filas que quepan a lo ancho (como mucho dos con tres pastillas).
  const rowsOfPills: { text: string; w: number }[][] = [[]];
  for (const text of pills) {
    const w = ctx.measureText(text).width + 64;
    const row = rowsOfPills[rowsOfPills.length - 1];
    const used = row.reduce((a, p) => a + p.w + 20, 0);
    if (row.length && used + w > W - PAD * 2) rowsOfPills.push([{ text, w }]);
    else row.push({ text, w });
  }
  rowsOfPills.forEach((row, r) => {
    let x = (W - (row.reduce((a, p) => a + p.w, 0) + (row.length - 1) * 20)) / 2;
    for (const p of row) {
      pill(ctx, p.text, x + p.w / 2, pillY + r * 96);
      x += p.w + 20;
    }
  });

  // Firma
  ctx.fillStyle = PLUM;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `italic 700 44px ${SERIF}`;
  ctx.fillText('BookPlay', W / 2, H - 50);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se ha podido crear la imagen.'))), 'image/png'));
}
