/**
 * Lector de códigos de barras EAN-13 sobre el vídeo de la cámara.
 * Usa el BarcodeDetector del navegador si lo tiene (Chrome en Android, macOS…) y, si no
 * (Safari, Firefox), zxing-wasm. El WASM se sirve desde la propia app y solo se descarga
 * al abrir el escáner por primera vez.
 */

export interface Scanner {
  /** Devuelve los códigos que ve en el fotograma actual (puede ser una lista vacía). */
  detect(video: HTMLVideoElement): Promise<string[]>;
}

interface NativeDetector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
interface NativeDetectorClass {
  new (options: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
}

async function nativeScanner(): Promise<Scanner | null> {
  const Detector = (window as unknown as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  if (!Detector) return null;
  try {
    if (!(await Detector.getSupportedFormats()).includes('ean_13')) return null;
    const detector = new Detector({ formats: ['ean_13'] });
    return { detect: async (video) => (await detector.detect(video)).map((b) => b.rawValue) };
  } catch {
    return null;
  }
}

async function wasmScanner(): Promise<Scanner> {
  const [{ prepareZXingModule, readBarcodes }, { default: wasmUrl }] = await Promise.all([
    import('zxing-wasm/reader'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  await prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
    fireImmediately: true,
  });
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return {
    async detect(video) {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!w || !h) return [];
      // Solo la franja central, que es donde se apunta: más rápido y con menos ruido.
      const cropH = Math.round(h * 0.5);
      const scale = Math.min(1, 960 / w);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(cropH * scale);
      ctx.drawImage(video, 0, (h - cropH) / 2, w, cropH, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const results = await readBarcodes(image, { formats: ['EAN13'], tryHarder: true, maxNumberOfSymbols: 1 });
      return results.filter((r) => r.isValid).map((r) => r.text);
    },
  };
}

export async function createScanner(): Promise<Scanner> {
  return (await nativeScanner()) ?? (await wasmScanner());
}

export const cameraAvailable = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
