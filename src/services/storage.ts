import { LibraryError, parseLibrary } from '../engine/library';
import type { Library } from '../types';

const KEY = 'bookplay:v1';

export function loadLibrary(): Library | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseLibrary(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveLibrary(lib: Library): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(lib));
    return true;
  } catch {
    return false;
  }
}

/** Descarga la biblioteca como JSON, para guardarla o pasarla a otro móvil. */
export function exportLibrary(lib: Library): void {
  const blob = new Blob([JSON.stringify(lib, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const day = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `bookplay-${day}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importLibrary(file: File): Promise<Library> {
  if (file.size > 10 * 1024 * 1024) throw new LibraryError('El archivo es demasiado grande para ser una copia de BookPlay.');
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new LibraryError('No se puede leer el archivo: no es una copia de BookPlay.');
  }
  return parseLibrary(data);
}
