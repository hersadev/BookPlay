/**
 * Reglas de la biblioteca, sin React ni almacenamiento (se prueban en scripts/verify.ts).
 *
 * La regla central: solo puede haber un libro «leyendo» a la vez, y solo se llega a ese
 * estado con un sorteo. Hasta que no se marca como terminado o abandonado no se sortea otro.
 */
import type { Book, Library, Loan, Outcome, Review, Status, Wish } from '../types';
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
export const MAX_TAG = 30;
export const MAX_TAGS = 12;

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
  return { version: 1, owner: name, books: [], goals: {}, wishes: [] };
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

type Findable = { id: string; title: string; author: string; isbn: string | null };

function findSame<T extends Findable>(items: T[], title: string, author = '', exceptId?: string, isbn?: string | null): T | undefined {
  const others = items.filter((b) => b.id !== exceptId);
  // Mismo ISBN: es la misma edición, aunque el título esté escrito distinto.
  const byIsbn = isbn ? others.find((b) => b.isbn === isbn) : undefined;
  if (byIsbn) return byIsbn;
  const t = fold(title);
  const a = fold(author);
  if (!t) return undefined;
  return others.find((b) => fold(b.title) === t && (!a || !b.author || fold(b.author) === a));
}

export function findDuplicate(lib: Library, title: string, author = '', exceptId?: string, isbn?: string | null): Book | undefined {
  return findSame(lib.books, title, author, exceptId, isbn);
}

/** Busca el mismo libro en la lista de deseos. */
export function findWish(lib: Library, title: string, author = '', exceptId?: string, isbn?: string | null): Wish | undefined {
  return findSame(lib.wishes, title, author, exceptId, isbn);
}

// ---------- Etiquetas ----------

/** Todas las etiquetas en uso, en orden alfabético y con cuántos libros tiene cada una. */
export function allTags(lib: Library): { tag: string; count: number }[] {
  const byKey = new Map<string, { tag: string; count: number }>();
  for (const b of lib.books) {
    for (const tag of b.tags) {
      const k = fold(tag);
      const entry = byKey.get(k);
      if (entry) entry.count++;
      else byKey.set(k, { tag, count: 1 });
    }
  }
  return [...byKey.values()].sort((a, b) => a.tag.localeCompare(b.tag, 'es', { sensitivity: 'base' }));
}

/**
 * Limpia una lista de etiquetas: sin vacías ni repetidas, y con la grafía que ya se usa en la
 * estantería («fantasía» se guarda como «Fantasía» si ya existía así).
 */
export function cleanTags(tags: unknown, known: string[] = []): string[] {
  if (!Array.isArray(tags)) return [];
  const canonical = new Map(known.map((t) => [fold(t), t]));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    const tag = cleanText(raw, MAX_TAG).replace(/^#+/, '').trim();
    const k = fold(tag);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(canonical.get(k) ?? tag);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

export function hasTag(book: Book, tag: string): boolean {
  const k = fold(tag);
  return book.tags.some((t) => fold(t) === k);
}

/** Libros que llevan alguna de las etiquetas; sin etiquetas elegidas, todos. */
export function withAnyTag(books: Book[], tags: Iterable<string>): Book[] {
  const keys = new Set([...tags].map(fold));
  if (keys.size === 0) return books;
  return books.filter((b) => b.tags.some((t) => keys.has(fold(t))));
}

const knownTags = (lib: Library, exceptId?: string) =>
  allTags({ ...lib, books: lib.books.filter((b) => b.id !== exceptId) }).map((t) => t.tag);

export interface NewBook {
  title: string;
  author?: string;
  cover?: string | null;
  isbn?: string | null;
  pages?: number | null;
  /** Si ya lo había leído antes de meterlo en la app: entra como terminado y no se sortea. */
  alreadyRead?: boolean;
  tags?: string[];
}

/**
 * Mete un libro en la estantería. Si estaba en la lista de deseos, sale de ella
 * (se devuelve en `fulfilled` para poder contarlo).
 */
export function addBook(lib: Library, input: NewBook, now = new Date()): { library: Library; book: Book; fulfilled?: Wish } {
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
    tags: cleanTags(input.tags, knownTags(lib)),
    loan: null,
  };
  const fulfilled = findWish(lib, book.title, book.author, undefined, book.isbn);
  const wishes = fulfilled ? lib.wishes.filter((w) => w.id !== fulfilled.id) : lib.wishes;
  return { library: { ...lib, books: [book, ...lib.books], wishes }, book, fulfilled };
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
  tags?: string[];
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
  if (patch.tags !== undefined) next.tags = cleanTags(patch.tags, knownTags(lib, id));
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

/** Libros que pueden salir en el sorteo: los que están por leer y en casa (no prestados). */
export function drawCandidates(lib: Library): Book[] {
  return lib.books.filter((b) => b.status === 'pendiente' && !b.loan);
}

// ---------- Filtros rápidos y peso del sorteo ----------

/** Hasta cuántas páginas cuenta un libro como corto. */
export const SHORT_BOOK = 250;
/** Días en la estantería a partir de los cuales un libro «lleva mucho esperando». */
export const LONG_WAIT_DAYS = 365;
/** En el sorteo ponderado, cuántas veces más puede salir el que más espera que uno recién llegado. */
export const MAX_DRAW_WEIGHT = 3;

export const isShort = (b: Book) => b.pages !== null && b.pages <= SHORT_BOOK;
export const waitingLong = (b: Book, now = new Date()) => daysSince(b.addedAt, now) >= LONG_WAIT_DAYS;

export interface DrawFilters {
  /** Etiquetas: vale cualquiera de ellas. */
  tags?: Iterable<string>;
  /** Solo los de SHORT_BOOK páginas o menos (los que no tienen páginas apuntadas no entran). */
  short?: boolean;
  /** Solo los de este autor. */
  author?: string | null;
  /** Solo los que llevan LONG_WAIT_DAYS o más en la estantería. */
  waiting?: boolean;
}

/** Aplica los filtros rápidos del sorteo: tienen que cumplirse todos a la vez. */
export function filterDraw(books: Book[], f: DrawFilters, now = new Date()): Book[] {
  const author = f.author ? fold(f.author) : '';
  return withAnyTag(books, f.tags ?? []).filter(
    (b) => (!f.short || isShort(b)) && (!author || fold(b.author) === author) && (!f.waiting || waitingLong(b, now)),
  );
}

/** Autores de una lista de libros, en orden alfabético y con cuántos libros tiene cada uno. */
export function authorsOf(books: Book[]): { name: string; count: number }[] {
  const byKey = new Map<string, { name: string; count: number }>();
  for (const b of books) {
    const k = fold(b.author);
    if (!k) continue;
    const a = byKey.get(k) ?? { name: b.author, count: 0 };
    if (a.name === a.name.toLowerCase() && b.author !== b.author.toLowerCase()) a.name = b.author;
    a.count++;
    byKey.set(k, a);
  }
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
}

/**
 * Peso de un libro en el sorteo ponderado: 1 el recién llegado, 2 al año de esperar y
 * MAX_DRAW_WEIGHT como mucho, para que los nuevos sigan teniendo opciones.
 */
export function drawWeight(book: Book, now = new Date()): number {
  return Math.min(MAX_DRAW_WEIGHT, 1 + daysSince(book.addedAt, now) / LONG_WAIT_DAYS);
}

/** Posibilidades de salir de cada libro (de 0 a 1, suman 1). */
export function drawChances(books: Book[], weighted: boolean, now = new Date()): Map<string, number> {
  const weights = books.map((b) => (weighted ? drawWeight(b, now) : 1));
  const total = weights.reduce((a, w) => a + w, 0);
  return new Map(books.map((b, i) => [b.id, weights[i] / total]));
}

function pickIndex(weights: number[], r: number): number {
  const total = weights.reduce((a, w) => a + w, 0);
  let x = r * total;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i];
    if (x < 0) return i;
  }
  return weights.length - 1;
}

/**
 * Sortea el siguiente libro entre los pendientes, dejando fuera los excluidos esta vez.
 * El libro ganador pasa a «leyendo» en el mismo paso, así no se puede repetir el sorteo.
 * Con `weighted`, los que llevan más tiempo en la estantería tienen algo más de probabilidad.
 */
export function draw(
  lib: Library,
  excluded: Iterable<string> = [],
  rand: () => number = fairRandom,
  now = new Date(),
  weighted = false,
): { library: Library; book: Book } {
  const reading = currentBook(lib);
  if (reading) {
    throw new LibraryError(`Ya estás leyendo «${reading.title}». Márcalo como terminado o abandonado antes de elegir otro.`);
  }
  const out = new Set(excluded);
  const pool = drawCandidates(lib).filter((b) => !out.has(b.id));
  if (pool.length === 0) throw new LibraryError('No queda ningún libro en el sorteo. Deja entrar al menos uno.');
  const i = weighted ? pickIndex(pool.map((b) => drawWeight(b, now)), rand()) : Math.min(pool.length - 1, Math.floor(rand() * pool.length));
  const book: Book = { ...pool[i], status: 'leyendo', startedAt: now.toISOString(), endedAt: null };
  return { library: replace(lib, book), book };
}

/** Veces que se puede girar la ruleta en un sorteo: con la última, el libro se queda sí o sí. */
export const DRAW_CHANCES = 3;

/**
 * Otra oportunidad: el libro que acaba de salir vuelve a «por leer» (con su página) y se
 * sortea otro entre los demás. Lo de contar las oportunidades lo lleva la ruleta.
 */
export function redraw(
  lib: Library,
  excluded: Iterable<string> = [],
  rand: () => number = fairRandom,
  now = new Date(),
  weighted = false,
): { library: Library; book: Book } {
  const reading = currentBook(lib);
  if (!reading) throw new LibraryError('No hay ningún libro sorteado que cambiar.');
  const back: Book = { ...reading, status: 'pendiente', startedAt: null, endedAt: null };
  return draw(replace(lib, back), [...excluded, reading.id], rand, now, weighted);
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

// ---------- Préstamos ----------

/** Apunta a quién se ha dejado el libro y desde cuándo. */
export function lend(lib: Library, id: string, to: string, since = new Date()): Library {
  const book = getBook(lib, id);
  if (book.status === 'leyendo') throw new LibraryError('No puedes prestar el libro que estás leyendo. Termínalo o déjalo antes.');
  const name = cleanName(to);
  if (!name) throw new LibraryError('Escribe a quién se lo has dejado.');
  if (Number.isNaN(since.getTime())) throw new LibraryError('La fecha del préstamo no es válida.');
  return replace(lib, { ...book, loan: { to: name, since: since.toISOString() } });
}

/** Te lo han devuelto: vuelve a estar en casa (y, si estaba por leer, en el sorteo). */
export function giveBack(lib: Library, id: string): Library {
  const book = getBook(lib, id);
  if (!book.loan) throw new LibraryError('Ese libro no está prestado.');
  return replace(lib, { ...book, loan: null });
}

/** Libros prestados, del que lleva más tiempo fuera al más reciente. */
export function lentBooks(lib: Library): Book[] {
  return lib.books.filter((b) => b.loan).sort((a, b) => a.loan!.since.localeCompare(b.loan!.since));
}

function cleanLoan(l: unknown): Loan | null {
  if (!l || typeof l !== 'object') return null;
  const r = l as Record<string, unknown>;
  const to = cleanName(r.to);
  const since = typeof r.since === 'string' && !Number.isNaN(Date.parse(r.since)) ? r.since : null;
  return to && since ? { to, since } : null;
}

// ---------- Lista de deseos ----------

export function addWish(lib: Library, input: NewBook, now = new Date()): { library: Library; wish: Wish } {
  const title = cleanText(input.title, MAX_TITLE);
  if (!title) throw new LibraryError('Escribe el título del libro.');
  const author = cleanText(input.author, MAX_TITLE);
  const isbn = normalizeIsbn(input.isbn);
  const owned = findDuplicate(lib, title, author, undefined, isbn);
  if (owned) throw new LibraryError(`«${owned.title}» ya está en tu estantería.`);
  const repeated = findWish(lib, title, author, undefined, isbn);
  if (repeated) throw new LibraryError(`«${repeated.title}» ya está en tu lista de deseos.`);
  const wish: Wish = {
    id: newId(),
    title,
    author,
    cover: cleanCover(input.cover),
    isbn,
    pages: cleanPages(input.pages),
    addedAt: now.toISOString(),
    notes: '',
  };
  return { library: { ...lib, wishes: [wish, ...lib.wishes] }, wish };
}

function getWish(lib: Library, id: string): Wish {
  const wish = lib.wishes.find((w) => w.id === id);
  if (!wish) throw new LibraryError('Ese libro ya no está en tu lista de deseos.');
  return wish;
}

export type WishPatch = Pick<BookPatch, 'title' | 'author' | 'cover' | 'notes'>;

export function updateWish(lib: Library, id: string, patch: WishPatch): Library {
  const next: Wish = { ...getWish(lib, id) };
  if (patch.title !== undefined) {
    const title = cleanText(patch.title, MAX_TITLE);
    if (!title) throw new LibraryError('El título no puede quedar vacío.');
    next.title = title;
  }
  if (patch.author !== undefined) next.author = cleanText(patch.author, MAX_TITLE);
  if (patch.cover !== undefined) next.cover = cleanCover(patch.cover);
  if (patch.notes !== undefined) next.notes = cleanNotes(patch.notes);
  return { ...lib, wishes: lib.wishes.map((w) => (w.id === id ? next : w)) };
}

export function removeWish(lib: Library, id: string): Library {
  getWish(lib, id);
  return { ...lib, wishes: lib.wishes.filter((w) => w.id !== id) };
}

/** ¡Ya lo tienes! Sale de la lista de deseos y entra en la estantería como «por leer». */
export function gotWish(lib: Library, id: string, now = new Date()): { library: Library; book: Book } {
  const wish = getWish(lib, id);
  const rest = { ...lib, wishes: lib.wishes.filter((w) => w.id !== id) };
  const { library, book } = addBook(rest, wish, now);
  return { library, book };
}

export function visibleWishes(lib: Library, query: string): Wish[] {
  const q = fold(query);
  return lib.wishes.filter((w) => !q || fold(`${w.title} ${w.author}`).includes(q));
}

export interface Stats {
  total: number;
  pendiente: number;
  leyendo: number;
  terminado: number;
  abandonado: number;
  /** Prestados ahora mismo. */
  lent: number;
  average: number | null;
}

export function stats(lib: Library): Stats {
  const s: Stats = { total: lib.books.length, pendiente: 0, leyendo: 0, terminado: 0, abandonado: 0, lent: 0, average: null };
  let sum = 0;
  let rated = 0;
  for (const b of lib.books) {
    s[b.status]++;
    if (b.loan) s.lent++;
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

export type Filter = 'todos' | Status | 'prestados';
export type Sort = 'recientes' | 'titulo' | 'autor' | 'puntuacion';

function passes(b: Book, filter: Filter): boolean {
  if (filter === 'todos') return true;
  if (filter === 'prestados') return b.loan !== null;
  return b.status === filter;
}

export function visibleBooks(lib: Library, filter: Filter, query: string, sort: Sort, tag: string | null = null): Book[] {
  const q = fold(query);
  const list = lib.books.filter(
    (b) =>
      passes(b, filter) &&
      (!tag || hasTag(b, tag)) &&
      (!q || fold(`${b.title} ${b.author} ${b.tags.join(' ')}`).includes(q)),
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
  const tagSpelling: string[] = [];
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
      tags: cleanTags(r.tags, tagSpelling),
      loan: status === 'leyendo' ? null : cleanLoan(r.loan),
    });
    tagSpelling.push(...books.at(-1)!.tags);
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
  return { version: 1, owner, books, goals: cleanGoals(raw.goals), wishes: parseWishes(raw.wishes, seen) };
}

function parseWishes(data: unknown, seen: Set<string>): Wish[] {
  if (!Array.isArray(data)) return [];
  const wishes: Wish[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const title = cleanText(r.title, MAX_TITLE);
    if (!title) continue;
    let id = typeof r.id === 'string' && r.id ? r.id : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    wishes.push({
      id,
      title,
      author: cleanText(r.author, MAX_TITLE),
      cover: cleanCover(r.cover),
      isbn: normalizeIsbn(r.isbn),
      pages: cleanPages(r.pages),
      addedAt: typeof r.addedAt === 'string' && !Number.isNaN(Date.parse(r.addedAt)) ? r.addedAt : new Date().toISOString(),
      notes: cleanNotes(r.notes),
    });
  }
  return wishes;
}
