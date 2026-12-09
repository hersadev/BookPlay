/**
 * Leer una cita de una foto de la página (OCR). Lo hace Tesseract en el propio navegador: la
 * foto no sale del dispositivo. La primera vez se descargan el motor y el español (unos
 * pocos MB, desde jsDelivr); después quedan guardados.
 *
 * `tidyOcr` no usa el DOM y se prueba en scripts/verify.ts.
 */
import { MAX_QUOTE } from '../engine/library';

/** Lado mayor de la foto que se le pasa al OCR: más es más lento y no lee mejor. */
const MAX_SIDE = 2000;

/**
 * Deja el texto leído listo para guardarlo como cita: une las palabras cortadas con guion al
 * final de la línea, junta las líneas, quita números de página y ruido, y arregla espacios.
 */
export function tidyOcr(raw: string): string {
  const text = raw
    .replace(/\r\n?/g, '\n')
    // «pala-\nbra» → «palabra» (también con el guion blando).
    .replace(/(\p{L})[-­]\s*\n\s*(\p{Ll})/gu, '$1$2')
    .split('\n')
    .map((l) => l.trim())
    // Fuera las líneas sin dos letras seguidas: números de página, rayas, manchas.
    .filter((l) => /\p{L}{2}/u.test(l))
    .join(' ')
    .replace(/[|_~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?…»)\]])/g, '$1')
    .replace(/([«(¿¡[])\s+/g, '$1')
    .trim();
  return text.slice(0, MAX_QUOTE);
}

/** La foto, girada según su EXIF y reducida, en un canvas. */
async function prepare(photo: Blob): Promise<HTMLCanvasElement | Blob> {
  if (typeof createImageBitmap !== 'function') return photo;
  try {
    const bmp = await createImageBitmap(photo, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return photo;
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return canvas;
  } catch {
    return photo;
  }
}

export class OcrError extends Error {}

/** Lee el texto de una foto. `onProgress` va de 0 a 1 (primero la descarga, luego la lectura). */
export async function readPhotoText(photo: Blob, onProgress?: (step: 'cargando' | 'leyendo', p: number) => void): Promise<string> {
  let createWorker: typeof import('tesseract.js').createWorker;
  try {
    ({ createWorker } = await import('tesseract.js'));
  } catch {
    throw new OcrError('No se ha podido cargar el lector de texto. Comprueba la conexión.');
  }
  const image = await prepare(photo);
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    worker = await createWorker('spa', 1, {
      logger: (m) => onProgress?.(m.status === 'recognizing text' ? 'leyendo' : 'cargando', m.progress ?? 0),
    });
    const { data } = await worker.recognize(image);
    const text = tidyOcr(data.text ?? '');
    if (!text) throw new OcrError('No he encontrado texto en la foto. Prueba con más luz y la página recta.');
    return text;
  } catch (e) {
    if (e instanceof OcrError) throw e;
    throw new OcrError(navigator.onLine ? 'No se ha podido leer la foto. Inténtalo otra vez.' : 'La primera vez hace falta conexión para descargar el lector de texto.');
  } finally {
    void worker?.terminate();
  }
}
