/**
 * Portada propia: una foto del libro hecha con el móvil, recortada a la forma de las
 * portadas (2:3, centrada) y reducida a JPEG para que quepa de sobra en el almacenamiento
 * del navegador (unos 20–40 KB por portada) y viaje dentro de las copias.
 */
import { MAX_PHOTO } from '../engine/library';

/** Medidas de la portada guardada: el doble de lo que ocupa la grande en pantalla. */
const W = 360;
const H = 540;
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

export async function photoToCover(file: File): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) throw new Error('Eso no parece una foto.');
  let img;
  try {
    img = await open(file);
  } catch {
    throw new Error('No he podido abrir esa foto. Prueba con otra.');
  }
  try {
    if (img.width < 40 || img.height < 40) throw new Error('La foto es demasiado pequeña.');
    // Recorte centrado a 2:3, como se ve la portada en la estantería.
    const scale = Math.min(img.width / W, img.height / H);
    const sw = W * scale;
    const sh = H * scale;
    const sx = (img.width - sw) / 2;
    const sy = (img.height - sh) / 2;
    // Si la foto es más pequeña que la portada, no se agranda.
    const k = Math.min(1, 1 / scale);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * k);
    canvas.height = Math.round(H * k);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Este navegador no puede preparar la foto.');
    ctx.fillStyle = '#fff'; // por si es un PNG con transparencia
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img.source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    for (const q of QUALITIES) {
      const url = canvas.toDataURL('image/jpeg', q);
      if (url.startsWith('data:image/jpeg') && url.length <= MAX_PHOTO) return url;
    }
    throw new Error('No he podido reducir la foto lo suficiente. Prueba con otra.');
  } finally {
    img.close();
  }
}
