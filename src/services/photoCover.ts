/**
 * Portada propia: una foto del libro hecha con el móvil. Se abre ya girada y reducida
 * (`openPhoto`), el lector ajusta las cuatro esquinas en el editor de recorte y el trozo
 * elegido se endereza a la forma de las portadas (2:3) y se guarda como JPEG para que quepa
 * de sobra en el almacenamiento del navegador (unos 20–40 KB por portada) y viaje dentro de
 * las copias (`coverFromQuad`).
 */
import { MAX_PHOTO } from '../engine/library';
import { quadSize, warpQuad, type Quad } from '../engine/perspective';

/** Medidas de la portada guardada: el doble de lo que ocupa la grande en pantalla. */
export const COVER_W = 360;
export const COVER_H = 540;
/**
 * Lado largo máximo de la foto con la que se trabaja. Generoso a propósito: si el libro sale
 * pequeño en la foto (hecha de lejos o con la mesa alrededor), el recorte aún llega a los
 * 540 px de la portada y no se ve borroso en la estantería.
 */
const WORK_MAX = 2400;
/** Por debajo de este ancho una portada propia se ve borrosa en la estantería de un móvil. */
export const BLURRY_WIDTH = 200;
/** Calidades que se prueban, de mejor a peor, hasta que la foto cabe. */
const QUALITIES = [0.8, 0.7, 0.6, 0.5, 0.4];

export const isPhoto = (cover: string | null): boolean => Boolean(cover?.startsWith('data:image/'));

/** Abre la imagen ya girada según la orientación con la que se hizo la foto. */
async function open(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* algunos navegadores no entienden la opción o el formato: se prueba con <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Este navegador no puede preparar la foto.');
  return ctx;
}

/** Abre una foto (o una portada propia ya guardada) como lienzo para el editor de recorte. */
export async function openPhoto(file: Blob | string): Promise<HTMLCanvasElement> {
  let blob: Blob;
  try {
    blob = typeof file === 'string' ? await (await fetch(file)).blob() : file;
  } catch {
    throw new Error('No he podido abrir esa foto. Prueba con otra.');
  }
  if (blob.type && !blob.type.startsWith('image/')) throw new Error('Eso no parece una foto.');
  let img;
  try {
    img = await open(blob);
  } catch {
    throw new Error('No he podido abrir esa foto. Prueba con otra.');
  }
  try {
    if (img.width < 40 || img.height < 40) throw new Error('La foto es demasiado pequeña.');
    const k = Math.min(1, WORK_MAX / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * k);
    canvas.height = Math.round(img.height * k);
    const ctx = context(canvas);
    ctx.fillStyle = '#fff'; // por si es un PNG con transparencia
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img.source, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    img.close();
  }
}

/** Ancho en píxeles de una portada propia ya guardada (0 si no se puede leer). */
export async function photoWidth(cover: string): Promise<number> {
  try {
    const img = new Image();
    img.src = cover;
    await img.decode();
    return img.naturalWidth;
  } catch {
    return 0;
  }
}

/** La misma foto girada 90° a la derecha (para las que salen tumbadas). */
export function rotatePhoto(src: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = src.height;
  canvas.height = src.width;
  const ctx = context(canvas);
  ctx.translate(canvas.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(src, 0, 0);
  return canvas;
}

/** Píxeles de la foto, para enderezar el recorte. */
export const photoPixels = (src: HTMLCanvasElement): ImageData => context(src).getImageData(0, 0, src.width, src.height);

/** Endereza el recorte en un lienzo de `w` × `h`. */
export function warpToCanvas(pixels: ImageData, quad: Quad, w: number, h: number, canvas = document.createElement('canvas')): HTMLCanvasElement {
  canvas.width = w;
  canvas.height = h;
  const data = warpQuad(pixels, quad, w, h);
  const out = new ImageData(w, h);
  out.data.set(data);
  context(canvas).putImageData(out, 0, 0);
  return canvas;
}

/** La portada definitiva: el recorte enderezado a 2:3 y comprimido como JPEG. */
export function coverFromQuad(pixels: ImageData, quad: Quad): string {
  // Si el recorte tiene menos píxeles que la portada, no se agranda (pero tampoco se queda en un sello).
  const size = quadSize(quad);
  const k = Math.min(1, Math.max(0.3, size.width / COVER_W, size.height / COVER_H));
  const canvas = warpToCanvas(pixels, quad, Math.round(COVER_W * k), Math.round(COVER_H * k));
  for (const q of QUALITIES) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.startsWith('data:image/jpeg') && url.length <= MAX_PHOTO) return url;
  }
  throw new Error('No he podido reducir la foto lo suficiente. Prueba con otra.');
}
