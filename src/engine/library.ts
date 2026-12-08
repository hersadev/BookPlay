/**
 * Reglas de la biblioteca, sin React ni almacenamiento (se prueban en scripts/verify.ts).
 *
 * La regla central: solo puede haber un libro «leyendo» a la vez, y solo se llega a ese
 * estado con un sorteo. Hasta que no se marca como terminado o abandonado no se sortea otro.
 */
import type { Book, Library, Outcome, Review, Status } from '../types';
import { normalizeIsbn } from './isbn';

export class LibraryError extends Error {}

export const STATUSES: Status[] = ['pendiente', 'leyendo', 'terminado', 'abandonado'];

export const MAX_NAME = 40;
export const MAX_TITLE = 200;
export const MAX_NOTES = 5000;

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    try {
      return crypto.randomUUID();
    } catch {
      // randomUUID solo existe en contextos seguros (https o localhost).
    }
  }
  return `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** Aleatorio uniforme en [0, 1), con el generador criptográfico si lo hay. */
export function fairRandom(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 2 ** 32;
  }
  return Math.random();
}

export function cleanText(s: unknown, max: number): string {
  return typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

export function cleanName(s: unknown): string {
  return cleanText(s, MAX_NAME);
}

function cleanNotes(s: unknown): string {
  return typeof s === 'string' ? s.trim().slice(0, MAX_NOTES) : '';
}

export function cleanRating(r: unknown): number | null {
  if (typeof r !== 'number' || !Number.isFinite(r)) return null;
  const n = Math.round(r);
  return n >= 1 && n <= 5 ? n : null;
}

export function emptyLibrary(owner: string): Library {
  const name = cleanName(owner);
  if (!name) throw new LibraryError('Dime cómo te llamas para ponerle nombre a tu biblioteca.');
  return { version: 1, owner: name, books: [] };
}

export function rename(lib: Library, owner: string): Library {
  const name = cleanName(owner);
  if (!name) throw new LibraryError('El nombre no puede quedar vacío.');
  return { ...lib, owner: name };
}

/** Clave para detectar repetidos: sin tildes, mayúsculas ni signos. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

export function findDuplicate(lib: Library, title: string, author = '', exceptId?: string, isbn?: string | null): Book | undefined {
  const others = lib.books.filter((b) => b.id !== exceptId);
  // Mismo ISBN: es la misma edición, aunque el título esté escrito distinto.
  const byIsbn = isbn ? others.find((b) => b.isbn === isbn) : undefined;
  if (byIsbn) return byIsbn;
  const t = fold(title);
  const a = fold(author);
  if (!t) return undefined;
  return others.find((b) => fold(b.title) === t && (!a || !b.author || fold(b.author) === a));
}

export interface NewBook {
  title: string;
  author?: string;
  cover?: string | null;
  isbn?: string | null;
  pages?: number | null;
  /** Si ya lo había leído antes de meterlo en la app: entra como terminado y no se sortea. */
  alreadyRead?: boolean;
}

export function addBook(lib: Library, input: NewBook, now = new Date()): { library: Library; book: Book } {
  const title = cleanText(input.title, MAX_TITLE);
  if (!title) throw new LibraryError('Escribe el título del libro.');
  const at = now.toISOString();
  const book: Book = {
    id: newId(),
    title,
    author: cleanText(input.author, MAX_TITLE),
    cover: cleanCover(input.cover),
    isbn: normalizeIsbn(input.isbn),
    pages: cleanPages(input.pages),
    status: input.alreadyRead ? 'terminado' : 'pendiente',
    addedAt: at,
    startedAt: null,
    endedAt: input.alreadyRead ? at : null,
    rating: null,
    notes: '',
  };
  return { library: { ...lib, books: [book, ...lib.books] }, book };
}

function cleanPages(p: unknown): number | null {
  return typeof p === 'number' && Number.isInteger(p) && p > 0 && p < 100_000 ? p : null;
}

function cleanCover(c: unknown): string | null {
  return typeof c === 'string' && /^https?:\/\//.test(c) ? c : null;
}

function getBook(lib: Library, id: string): Book {
  const book = lib.books.find((b) => b.id === id);
  if (!book) throw new LibraryError('Ese libro ya no está en tu estantería.');
  return book;
}

function replace(lib: Library, book: Book): Library {
  return { ...lib, books: lib.books.map((b) => (b.id === book.id ? book : b)) };
}

export interface BookPatch {
  title?: string;
  author?: string;
  cover?: string | null;
  rating?: number | null;
  notes?: string;
}

/** Cambia datos del libro. El estado no se toca aquí: tiene sus propias reglas. */
export function updateBook(lib: Library, id: string, patch: BookPatch): Library {
  const book = getBook(lib, id);
  const next: Book = { ...book };
  if (patch.title !== undefined) {
    const title = cleanText(patch.title, MAX_TITLE);
    if (!title) throw new LibraryError('El título no puede quedar vacío.');
    next.title = title;
  }
  if (patch.author !== undefined) next.author = cleanText(patch.author, MAX_TITLE);
  if (patch.cover !== undefined) next.cover = cleanCover(patch.cover);
  if (patch.rating !== undefined) next.rating = cleanRating(patch.rating);
  if (patch.notes !== undefined) next.notes = cleanNotes(patch.notes);
  return replace(lib, next);
}

export function removeBook(lib: Library, id: string): Library {
  getBook(lib, id);
  return { ...lib, books: lib.books.filter((b) => b.id !== id) };
}

export function currentBook(lib: Library): Book | undefined {
  return lib.books.find((b) => b.status === 'leyendo');
}

/** Libros que pueden salir en el sorteo: los que están por leer. */
export function drawCandidates(lib: Library): Book[] {
  return lib.books.filter((b) => b.status === 'pendiente');
}

/**
 * Sortea el siguiente libro entre los pendientes, dejando fuera los excluidos esta vez.
 * El libro ganador pasa a «leyendo» en el mismo paso, así no se puede repetir el sorteo.
 */
export function draw(
  lib: Library,
  excluded: Iterable<string> = [],
  rand: () => number = fairRandom,
  now = new Date(),
): { library: Library; book: Book } {
  const reading = currentBook(lib);
  if (reading) {
    throw new LibraryError(`Ya estás leyendo «${reading.title}». Márcalo como terminado o abandonado antes de elegir otro.`);
  }
  const out = new Set(excluded);
  const pool = drawCandidates(lib).filter((b) => !out.has(b.id));
  if (pool.length === 0) throw new LibraryError('No queda ningún libro en el sorteo. Deja entrar al menos uno.');
  const i = Math.min(pool.length - 1, Math.floor(rand() * pool.length));
  const book: Book = { ...pool[i], status: 'leyendo', startedAt: now.toISOString(), endedAt: null };
  return { library: replace(lib, book), book };
}

/** Cierra la lectura en curso. La puntuación y las notas son opcionales. */
export function finish(lib: Library, id: string, outcome: Outcome, review: Partial<Review> = {}, now = new Date()): Library {
  const book = getBook(lib, id);
  if (book.status !== 'leyendo') throw new LibraryError('Solo se puede cerrar el libro que estás leyendo.');
  return replace(lib, close(book, outcome, review, now));
}

/** Para libros que ya había leído antes: pasan de «por leer» a terminado sin sorteo. */
export function markRead(lib: Library, id: string, review: Partial<Review> = {}, now = new Date()): Library {
  const book = getBook(lib, id);
  if (book.status !== 'pendiente') throw new LibraryError('Ese libro no está en «por leer».');
  return replace(lib, close(book, 'terminado', review, now));
}

function close(book: Book, outcome: Outcome, review: Partial<Review>, now: Date): Book {
  return {
    ...book,
    status: outcome,
    endedAt: now.toISOString(),
    rating: review.rating === undefined ? book.rating : cleanRating(review.rating),
    notes: review.notes === undefined ? book.notes : cleanNotes(review.notes),
  };
}

/** Devuelve un libro terminado o abandonado a la pila de «por leer» (para volver a sortearlo). */
export function backToPending(lib: Library, id: string): Library {
  const book = getBook(lib, id);
  if (book.status !== 'terminado' && book.status !== 'abandonado') {
    throw new LibraryError('Solo los libros terminados o abandonados pueden volver a «por leer».');
  }
  return replace(lib, { ...book, status: 'pendiente', startedAt: null, endedAt: null });
}

export interface Stats {
  total: number;
  pendiente: number;
  leyendo: number;
  terminado: number;
  abandonado: number;
  average: number | null;
}

export function stats(lib: Library): Stats {
  const s: Stats = { total: lib.books.length, pendiente: 0, leyendo: 0, terminado: 0, abandonado: 0, average: null };
  let sum = 0;
  let rated = 0;
  for (const b of lib.books) {
    s[b.status]++;
    if (b.status === 'terminado' && b.rating) {
      sum += b.rating;
      rated++;
    }
  }
  s.average = rated ? Math.round((sum / rated) * 10) / 10 : null;
  return s;
}

export type Filter = 'todos' | Status;
export type Sort = 'recientes' | 'titulo' | 'autor' | 'puntuacion';

export function visibleBooks(lib: Library, filter: Filter, query: string, sort: Sort): Book[] {
  const q = fold(query);
  const list = lib.books.filter(
    (b) => (filter === 'todos' || b.status === filter) && (!q || fold(`${b.title} ${b.author}`).includes(q)),
  );
  const byText = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });
  switch (sort) {
    case 'titulo':
      return list.sort((a, b) => byText(a.title, b.title));
    case 'autor':
      return list.sort((a, b) => byText(a.author || '￿', b.author || '￿') || byText(a.title, b.title));
    case 'puntuacion':
      return list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byText(a.title, b.title));
    default:
      return list.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }
}

export function daysSince(iso: string, now = new Date()): number {
  const start = new Date(iso);
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

/**
 * Valida y repara una biblioteca leída de localStorage o de una copia importada.
 * Lanza LibraryError si no se parece a una biblioteca de BookPlay.
 */
export function parseLibrary(data: unknown): Library {
  if (!data || typeof data !== 'object') throw new LibraryError('El archivo no es una copia de BookPlay.');
  const raw = data as Record<string, unknown>;
  const owner = cleanName(raw.owner);
  if (!owner || !Array.isArray(raw.books)) throw new LibraryError('El archivo no es una copia de BookPlay.');

  const seen = new Set<string>();
  const books: Book[] = [];
  for (const item of raw.books) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const title = cleanText(r.title, MAX_TITLE);
    if (!title) continue;
    let id = typeof r.id === 'string' && r.id ? r.id : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    const status = STATUSES.includes(r.status as Status) ? (r.status as Status) : 'pendiente';
    const date = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
    books.push({
      id,
      title,
      author: cleanText(r.author, MAX_TITLE),
      cover: cleanCover(r.cover),
      isbn: normalizeIsbn(r.isbn),
      pages: cleanPages(r.pages),
      status,
      addedAt: date(r.addedAt) ?? new Date().toISOString(),
      startedAt: date(r.startedAt),
      endedAt: date(r.endedAt),
      rating: cleanRating(r.rating),
      notes: cleanNotes(r.notes),
    });
  }

  // Nunca más de un libro en lectura: se queda el que empezó más tarde.
  const reading = books.filter((b) => b.status === 'leyendo');
  if (reading.length > 1) {
    reading.sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
    for (const b of reading.slice(1)) {
      b.status = 'pendiente';
      b.startedAt = null;
    }
  }
  return { version: 1, owner, books };
}
