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
export const MAX_QUOTE = 1000;
export const MAX_QUOTES = 200;
export const MAX_PAGES = 99_999;
export const MAX_GOAL = 999;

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
  return { version: 1, owner: name, books: [], goals: {} };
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
    currentPage: null,
    status: input.alreadyRead ? 'terminado' : 'pendiente',
    addedAt: at,
    startedAt: null,
    endedAt: input.alreadyRead ? at : null,
    rating: null,
    notes: '',
    quotes: [],
  };
  return { library: { ...lib, books: [book, ...lib.books] }, book };
}

/** Número de páginas válido (entero entre 1 y MAX_PAGES) o `null`. */
export function cleanPages(p: unknown): number | null {
  return typeof p === 'number' && Number.isInteger(p) && p > 0 && p <= MAX_PAGES ? p : null;
}

/** La página actual nunca pasa del total; la 0 es «aún no he empezado». */
function cleanCurrentPage(p: unknown, pages: number | null): number | null {
  const n = cleanPages(p);
  return n !== null && pages !== null ? Math.min(n, pages) : n;
}

function cleanQuote(q: unknown): string {
  return typeof q === 'string' ? q.trim().slice(0, MAX_QUOTE) : '';
}

function cleanQuotes(list: unknown): string[] {
  return Array.isArray(list) ? list.map(cleanQuote).filter(Boolean).slice(0, MAX_QUOTES) : [];
}

function cleanGoals(g: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!g || typeof g !== 'object') return out;
  for (const [year, n] of Object.entries(g)) {
    if (/^\d{4}$/.test(year) && typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= MAX_GOAL) out[year] = n;
  }
  return out;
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
  pages?: number | null;
  currentPage?: number | null;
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
  if (patch.pages !== undefined) next.pages = cleanPages(patch.pages);
  if (patch.currentPage !== undefined) next.currentPage = patch.currentPage;
  next.currentPage = cleanCurrentPage(next.currentPage, next.pages);
  return replace(lib, next);
}

/**
 * Apunta la página por la que vas. Si aún no se sabía cuántas páginas tiene el libro,
 * se puede decir a la vez.
 */
export function setProgress(lib: Library, id: string, page: number, pages?: number | null): Library {
  const book = getBook(lib, id);
  const total = pages === undefined ? book.pages : cleanPages(pages);
  if (pages !== undefined && pages !== null && total === null) throw new LibraryError('Escribe cuántas páginas tiene el libro.');
  if (!Number.isInteger(page) || page < 0) throw new LibraryError('Escribe la página por la que vas.');
  if (total !== null && page > total) throw new LibraryError(`Ese libro tiene ${total} páginas.`);
  return replace(lib, { ...book, pages: total, currentPage: page === 0 ? null : page });
}

export interface Progress {
  page: number;
  pages: number;
  /** De 0 a 100, entero. */
  percent: number;
}

/** Cuánto llevas leído, si se sabe el total de páginas. */
export function progress(book: Book): Progress | null {
  if (!book.pages) return null;
  const page = Math.min(book.currentPage ?? 0, book.pages);
  return { page, pages: book.pages, percent: Math.floor((page / book.pages) * 100) };
}

/** Guarda una frase subrayada al final de la lista del libro. */
export function addQuote(lib: Library, id: string, text: string): Library {
  const book = getBook(lib, id);
  const quote = cleanQuote(text);
  if (!quote) throw new LibraryError('Escribe la frase que quieres guardar.');
  if (book.quotes.length >= MAX_QUOTES) throw new LibraryError(`Caben ${MAX_QUOTES} citas por libro.`);
  return replace(lib, { ...book, quotes: [...book.quotes, quote] });
}

export function removeQuote(lib: Library, id: string, index: number): Library {
  const book = getBook(lib, id);
  if (!(index in book.quotes)) throw new LibraryError('Esa cita ya no está.');
  return replace(lib, { ...book, quotes: book.quotes.filter((_, i) => i !== index) });
}

/** Fija (o quita, con `null`) el reto de libros de un año. */
export function setGoal(lib: Library, year: number, books: number | null): Library {
  const goals = { ...lib.goals };
  if (books === null) {
    delete goals[year];
    return { ...lib, goals };
  }
  if (!Number.isInteger(books) || books < 1 || books > MAX_GOAL) throw new LibraryError(`El reto tiene que ser de 1 a ${MAX_GOAL} libros.`);
  goals[year] = books;
  return { ...lib, goals };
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
    // Al terminarlo se da por leído entero; si se abandona, queda la página en la que se dejó.
    currentPage: outcome === 'terminado' && book.pages ? book.pages : book.currentPage,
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
  return replace(lib, { ...book, status: 'pendiente', startedAt: null, endedAt: null, currentPage: null });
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

const yearOf = (iso: string | null) => (iso ? new Date(iso).getFullYear() : null);

export interface AuthorCount {
  name: string;
  books: number;
}

export interface YearStats {
  year: number;
  /** Terminados ese año, del más reciente al más antiguo. */
  finished: Book[];
  abandoned: Book[];
  /** Libros terminados en cada mes (enero = 0). */
  perMonth: number[];
  /** Páginas de los terminados más las leídas de los abandonados. */
  pages: number;
  /** Terminados de los que no se sabe cuántas páginas tienen (no suman). */
  withoutPages: number;
  average: number | null;
  /** Los autores de los que más has terminado (con al menos dos libros si hay de dónde elegir). */
  authors: AuthorCount[];
  /** El mejor puntuado; si empatan, el último que terminaste. */
  best: Book | null;
  goal: number | null;
}

/** Estadísticas de un año: cuenta cada libro en el año en que se terminó o se dejó. */
export function yearStats(lib: Library, year: number): YearStats {
  const closedIn = (status: Status) =>
    lib.books.filter((b) => b.status === status && yearOf(b.endedAt) === year).sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? ''));
  const finished = closedIn('terminado');
  const abandoned = closedIn('abandonado');

  const perMonth = Array<number>(12).fill(0);
  const authors = new Map<string, AuthorCount & { stars: number }>();
  let pages = 0;
  let withoutPages = 0;
  let sum = 0;
  let rated = 0;
  let best: Book | null = null;
  for (const b of finished) {
    perMonth[new Date(b.endedAt!).getMonth()]++;
    if (b.pages) pages += b.pages;
    else withoutPages++;
    if (b.rating) {
      sum += b.rating;
      rated++;
      if (!best || b.rating > (best.rating ?? 0)) best = b;
    }
    const key = fold(b.author);
    if (key) {
      const a = authors.get(key) ?? { name: b.author, books: 0, stars: 0 };
      // Si lo escribiste de varias formas, se queda la que lleva mayúsculas («Le Guin» mejor que «le guin»).
      if (a.name === a.name.toLowerCase() && b.author !== b.author.toLowerCase()) a.name = b.author;
      a.books++;
      a.stars += b.rating ?? 0;
      authors.set(key, a);
    }
  }
  for (const b of abandoned) pages += b.currentPage ?? 0;

  const ranked = [...authors.values()].sort((a, b) => b.books - a.books || b.stars - a.stars || a.name.localeCompare(b.name, 'es'));
  const repeated = ranked.filter((a) => a.books > 1);
  return {
    year,
    finished,
    abandoned,
    perMonth,
    pages,
    withoutPages,
    average: rated ? Math.round((sum / rated) * 10) / 10 : null,
    authors: (repeated.length ? repeated : ranked).slice(0, 3).map(({ name, books }) => ({ name, books })),
    best,
    goal: lib.goals[year] ?? null,
  };
}

/** Años con lecturas cerradas o con reto, más el actual, del más reciente al más antiguo. */
export function readingYears(lib: Library, now = new Date()): number[] {
  const years = new Set<number>([now.getFullYear()]);
  for (const b of lib.books) {
    const y = b.status === 'terminado' || b.status === 'abandonado' ? yearOf(b.endedAt) : null;
    if (y) years.add(y);
  }
  for (const y of Object.keys(lib.goals)) years.add(Number(y));
  return [...years].sort((a, b) => b - a);
}

/**
 * Cuántos libros por delante (+) o por detrás (−) del ritmo del reto vas, contando
 * los días que han pasado del año. `null` si el año aún no ha empezado.
 */
export function goalPace(goal: number, done: number, year: number, now = new Date()): number | null {
  if (year > now.getFullYear()) return null;
  if (year < now.getFullYear()) return done - goal;
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const today = Date.UTC(year, now.getMonth(), now.getDate() + 1);
  return Math.round((done - (goal * (today - start)) / (end - start)) * 10) / 10;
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
      currentPage: cleanCurrentPage(r.currentPage, cleanPages(r.pages)),
      status,
      addedAt: date(r.addedAt) ?? new Date().toISOString(),
      startedAt: date(r.startedAt),
      endedAt: date(r.endedAt),
      rating: cleanRating(r.rating),
      notes: cleanNotes(r.notes),
      quotes: cleanQuotes(r.quotes),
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
  return { version: 1, owner, books, goals: cleanGoals(raw.goals) };
}
