/**
 * Reglas de la biblioteca, sin React ni almacenamiento (se prueban en scripts/verify.ts).
 *
 * La regla central: se pueden leer varios libros a la vez, pero la ruleta solo da uno cada vez.
 * Hasta que el de la ruleta no se marca como terminado o abandonado no se gira otra vez; los
 * que eliges tú se empiezan cuando quieras. Cada libro en lectura recuerda de dónde salió.
 */
import type { Book, Library, Loan, Outcome, ReadingDay, Review, Series, Status, Timer, Trato, Via, Wish } from '../types';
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
export const MAX_SYNOPSIS = 3000;
export const MAX_SERIES_NUMBER = 999;
export const MAX_GENRE = 40;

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

/** Sinopsis en texto plano: sin espacios de sobra ni más de una línea en blanco seguida. */
export function cleanSynopsis(s: unknown): string {
  if (typeof s !== 'string') return '';
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_SYNOPSIS)
    .trim();
}

/** Año de publicación razonable (de 1 al año que viene) o `null`. */
export function cleanYear(y: unknown, now = new Date()): number | null {
  return typeof y === 'number' && Number.isInteger(y) && y > 0 && y <= now.getFullYear() + 1 ? y : null;
}

export function cleanRating(r: unknown): number | null {
  if (typeof r !== 'number' || !Number.isFinite(r)) return null;
  const n = Math.round(r);
  return n >= 1 && n <= 5 ? n : null;
}

export const TRATOS: Trato[] = ['femenino', 'masculino', 'neutro'];

export function cleanTrato(t: unknown): Trato | null {
  return TRATOS.includes(t as Trato) ? (t as Trato) : null;
}

/** Elige la frase según el trato; si aún no se sabe, la neutra. */
export function segun<T>(trato: Trato | null, forms: Record<Trato, T>): T {
  return forms[trato ?? 'neutro'];
}

export function emptyLibrary(owner: string, trato: Trato | null = null): Library {
  const name = cleanName(owner);
  if (!name) throw new LibraryError('Dime cómo te llamas para ponerle nombre a tu biblioteca.');
  return { version: 1, owner: name, trato: cleanTrato(trato), books: [], goals: {}, wishes: [], log: [], timer: null };
}

/** Cambia el nombre y, si se da, el trato. */
export function rename(lib: Library, owner: string, trato: Trato | null = lib.trato): Library {
  const name = cleanName(owner);
  if (!name) throw new LibraryError('El nombre no puede quedar vacío.');
  return { ...lib, owner: name, trato: cleanTrato(trato) };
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

// ---------- Sagas ----------

/** Tomo válido (de 0 a MAX_SERIES_NUMBER, con un decimal como mucho) o `null`. */
export function cleanSeriesNumber(n: unknown): number | null {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > MAX_SERIES_NUMBER) return null;
  return Math.round(n * 10) / 10;
}

/**
 * Limpia la saga de un libro. Sin nombre no hay saga; el nombre se escribe como ya
 * estuviera en la estantería («el señor de los anillos» se guarda como «El Señor de los Anillos»).
 */
export function cleanSeries(s: unknown, known: string[] = []): Series | null {
  if (!s || typeof s !== 'object') return null;
  const r = s as Record<string, unknown>;
  const name = cleanText(r.name, MAX_TITLE);
  if (!fold(name)) return null;
  const canonical = known.find((k) => fold(k) === fold(name));
  return { name: canonical ?? name, number: cleanSeriesNumber(r.number) };
}

/** Nombres de las sagas que hay en la estantería, en orden alfabético. */
export function allSeries(lib: Library, exceptId?: string): string[] {
  const byKey = new Map<string, string>();
  for (const b of lib.books) {
    if (b.series && b.id !== exceptId && !byKey.has(fold(b.series.name))) byKey.set(fold(b.series.name), b.series.name);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

/** Mismo nombre de saga, sin fijarse en tildes ni mayúsculas. */
export function sameSeries(a: Book, b: Book): boolean {
  return Boolean(a.series && b.series && fold(a.series.name) === fold(b.series.name));
}

/**
 * El tomo anterior de la saga que todavía no has leído (el primero de ellos), si lo tienes.
 * Mientras exista, este libro no entra en el sorteo. Un tomo abandonado cuenta como pasado.
 */
export function waitingFor(lib: Library, book: Book): Book | undefined {
  const n = book.series?.number;
  if (n === null || n === undefined) return undefined;
  return lib.books
    .filter(
      (b) =>
        b.id !== book.id &&
        sameSeries(b, book) &&
        b.series!.number !== null &&
        b.series!.number < n &&
        (b.status === 'pendiente' || b.status === 'leyendo'),
    )
    .sort((a, b) => a.series!.number! - b.series!.number!)[0];
}

// ---------- Géneros ----------

/** Géneros que se sugieren al escribir. Se puede poner cualquier otro. */
export const GENRES = [
  'Aventuras',
  'Biografía',
  'Ciencia ficción',
  'Clásico',
  'Cómic',
  'Contemporánea',
  'Cuentos',
  'Divulgación',
  'Distopía',
  'Ensayo',
  'Fantasía',
  'Histórica',
  'Humor',
  'Infantil',
  'Juvenil',
  'Memorias',
  'Misterio',
  'Novela negra',
  'Poesía',
  'Romántica',
  'Teatro',
  'Terror',
  'Thriller',
  'Viajes',
];

/**
 * Limpia un género. Se escribe como ya estuviera en la estantería o, si no, como en la lista
 * de sugeridos («ciencia ficcion» se guarda como «Ciencia ficción»).
 */
export function cleanGenre(g: unknown, known: string[] = []): string | null {
  const name = cleanText(g, MAX_GENRE);
  const k = fold(name);
  if (!k) return null;
  return known.find((x) => fold(x) === k) ?? GENRES.find((x) => fold(x) === k) ?? name;
}

/** Géneros que hay en la estantería, en orden alfabético. */
export function allGenres(lib: Library, exceptId?: string): string[] {
  const byKey = new Map<string, string>();
  for (const b of lib.books) {
    if (b.genre && b.id !== exceptId && !byKey.has(fold(b.genre))) byKey.set(fold(b.genre), b.genre);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

/** Para el desplegable: los de la estantería y los sugeridos, sin repetir. */
export function genreSuggestions(lib: Library, exceptId?: string): string[] {
  const used = allGenres(lib, exceptId);
  const keys = new Set(used.map(fold));
  return [...used, ...GENRES.filter((g) => !keys.has(fold(g)))].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

const GENRE_KEYS = new Set(GENRES.map(fold));

/**
 * El género de un libro para las estadísticas. Si no tiene, vale la primera etiqueta que sea
 * un género conocido: así cuentan los libros que ya llevaban «Fantasía» como etiqueta.
 */
export function genreOf(book: Book): string | null {
  return book.genre ?? book.tags.find((t) => GENRE_KEYS.has(fold(t))) ?? null;
}

export interface NewBook {
  title: string;
  author?: string;
  cover?: string | null;
  isbn?: string | null;
  pages?: number | null;
  year?: number | null;
  synopsis?: string;
  /** Si ya lo había leído antes de meterlo en la app: entra como terminado y no se sortea. */
  alreadyRead?: boolean;
  tags?: string[];
  series?: { name: string; number: number | null } | null;
  genre?: string | null;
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
    year: cleanYear(input.year, now),
    synopsis: cleanSynopsis(input.synopsis),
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
    series: cleanSeries(input.series, allSeries(lib)),
    genre: cleanGenre(input.genre, allGenres(lib)),
    via: null,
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

/** Tope de una foto de portada propia ya reducida (en caracteres del data URL, ~110 KB). */
export const MAX_PHOTO = 150_000;

/** Una portada vale si es un enlace http(s) o una foto propia en JPEG, PNG o WebP no muy grande. */
function cleanCover(c: unknown): string | null {
  if (typeof c !== 'string') return null;
  if (/^https?:\/\//.test(c)) return c;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(c) && c.length <= MAX_PHOTO) return c;
  return null;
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
  year?: number | null;
  synopsis?: string;
  currentPage?: number | null;
  rating?: number | null;
  notes?: string;
  tags?: string[];
  series?: { name: string; number: number | null } | null;
  genre?: string | null;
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
  if (patch.year !== undefined) next.year = cleanYear(patch.year);
  if (patch.synopsis !== undefined) next.synopsis = cleanSynopsis(patch.synopsis);
  if (patch.currentPage !== undefined) next.currentPage = patch.currentPage;
  next.currentPage = cleanCurrentPage(next.currentPage, next.pages);
  if (patch.tags !== undefined) next.tags = cleanTags(patch.tags, knownTags(lib, id));
  if (patch.series !== undefined) next.series = cleanSeries(patch.series, allSeries(lib, id));
  if (patch.genre !== undefined) next.genre = cleanGenre(patch.genre, allGenres(lib, id));
  return replace(lib, next);
}

/** El total de páginas tras cambiarlo (`undefined`: no se toca). */
function totalFor(book: Book, pages: number | null | undefined): number | null {
  if (pages === undefined) return book.pages;
  const total = cleanPages(pages);
  if (pages !== null && total === null) throw new LibraryError('Escribe cuántas páginas tiene el libro.');
  return total;
}

/**
 * Apunta la página por la que vas. A la vez se puede decir (o corregir, si tu edición no tiene
 * las mismas que la de internet) cuántas páginas tiene el libro. Lo avanzado queda apuntado
 * en el diario del día `now`; si la página va hacia atrás, se descuenta de ese día.
 */
export function setProgress(lib: Library, id: string, page: number, pages?: number | null, now = new Date()): Library {
  const book = getBook(lib, id);
  const total = totalFor(book, pages);
  if (!Number.isInteger(page) || page < 0) throw new LibraryError('Escribe la página por la que vas.');
  if (total !== null && page > total) throw new LibraryError(`Ese libro tiene ${total} páginas.`);
  const lib2 = replace(lib, { ...book, pages: total, currentPage: page === 0 ? null : page });
  return { ...lib2, log: logPages(lib.log, id, page - (book.currentPage ?? 0), dayKey(now)) };
}

/** Apunta cuántas páginas has leído (desde la página en la que ibas). */
export function advance(lib: Library, id: string, read: number, pages?: number | null, now = new Date()): Library {
  const book = getBook(lib, id);
  const total = totalFor(book, pages);
  if (!Number.isInteger(read) || read < 1 || read > MAX_PAGES) throw new LibraryError('Escribe cuántas páginas has leído.');
  const from = book.currentPage ?? 0;
  if (total !== null && from + read > total) {
    const left = total - from;
    throw new LibraryError(
      left > 0
        ? `Solo te ${left === 1 ? 'queda 1 página' : `quedan ${left} páginas`}. Si tu edición tiene más, cambia el total.`
        : 'Ya estás en la última página: ¡márcalo como terminado!',
    );
  }
  return setProgress(lib, id, from + read, pages, now);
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

export interface QuoteRef {
  book: Book;
  /** Posición de la cita en las del libro. */
  index: number;
  text: string;
}

/** Todas las citas guardadas, libro a libro. */
export function allQuotes(lib: Library): QuoteRef[] {
  return lib.books.flatMap((book) => book.quotes.map((text, index) => ({ book, index, text })));
}

/** Una cita al azar distinta de la que se ve (si hay más de una). */
export function randomQuote(quotes: QuoteRef[], current: QuoteRef | null = null, rnd = fairRandom): QuoteRef | null {
  if (!quotes.length) return null;
  const others = current && quotes.length > 1 ? quotes.filter((q) => q.book.id !== current.book.id || q.index !== current.index) : quotes;
  return others[Math.floor(rnd() * others.length)] ?? null;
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
  return { ...lib, books: lib.books.filter((b) => b.id !== id), timer: lib.timer?.bookId === id ? null : lib.timer };
}

export const VIAS: Via[] = ['ruleta', 'elegido'];

function cleanVia(v: unknown): Via | null {
  return VIAS.includes(v as Via) ? (v as Via) : null;
}

/** Los libros que estás leyendo: el de la ruleta primero y luego del último que empezaste al primero. */
export function readingBooks(lib: Library): Book[] {
  return lib.books
    .filter((b) => b.status === 'leyendo')
    .sort((a, b) => Number(a.via === 'elegido') - Number(b.via === 'elegido') || (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
}

/** El libro que te dio la ruleta y aún estás leyendo. Mientras lo haya, no se gira otra vez. */
export function drawnBook(lib: Library): Book | undefined {
  return lib.books.find((b) => b.status === 'leyendo' && b.via !== 'elegido');
}

/**
 * Libros que pueden salir en el sorteo: los que están por leer y en casa (no prestados),
 * sin saltarse tomos de una saga.
 */
export function drawCandidates(lib: Library): Book[] {
  return lib.books.filter((b) => b.status === 'pendiente' && !b.loan && !waitingFor(lib, b));
}

/** Por leer y en casa, pero esperando a que leas un tomo anterior de su saga. */
export function waitingInSeries(lib: Library): Book[] {
  return lib.books.filter((b) => b.status === 'pendiente' && !b.loan && waitingFor(lib, b));
}

// ---------- Largo del libro ----------

export type Length = 'corto' | 'medio' | 'largo';

/** Páginas de cada largo, con los dos extremos dentro. */
export const LENGTHS: Record<Length, { min: number; max: number }> = {
  corto: { min: 1, max: 249 },
  medio: { min: 250, max: 450 },
  largo: { min: 451, max: MAX_PAGES },
};

/** Libros de ese largo; sin largo elegido, todos. Los que no tienen páginas solo entran sin filtro. */
export function withLength(books: Book[], length: Length | null): Book[] {
  if (!length) return books;
  const { min, max } = LENGTHS[length];
  return books.filter((b) => b.pages !== null && b.pages >= min && b.pages <= max);
}

// ---------- Papeletas ----------

/** Cada medio año en la estantería suma una papeleta, hasta MAX_TICKETS. */
export const TICKET_DAYS = 182;
export const MAX_TICKETS = 5;

/** Papeletas de un libro en el sorteo para los olvidados: 1 al añadirlo, más cuanto más espera. */
export function tickets(book: Book, now = new Date()): number {
  return Math.min(MAX_TICKETS, 1 + Math.floor(daysSince(book.addedAt, now) / TICKET_DAYS));
}

/** Elige un índice con probabilidad proporcional a su peso. */
function pickWeighted(weights: number[], r: number): number {
  const total = weights.reduce((a, b) => a + b, 0);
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
 * Con `weighted`, los que llevan más tiempo en la estantería tienen más papeletas.
 */
export function draw(
  lib: Library,
  excluded: Iterable<string> = [],
  rand: () => number = fairRandom,
  now = new Date(),
  weighted = false,
): { library: Library; book: Book } {
  const reading = drawnBook(lib);
  if (reading) {
    throw new LibraryError(`La ruleta ya te dio «${reading.title}». Márcalo como terminado o abandonado antes de girarla otra vez.`);
  }
  const out = new Set(excluded);
  const pool = drawCandidates(lib).filter((b) => !out.has(b.id));
  if (pool.length === 0) throw new LibraryError('No queda ningún libro en el sorteo. Deja entrar al menos uno.');
  const i = weighted ? pickWeighted(pool.map((b) => tickets(b, now)), rand()) : Math.min(pool.length - 1, Math.floor(rand() * pool.length));
  const book: Book = { ...pool[i], status: 'leyendo', startedAt: now.toISOString(), endedAt: null, via: 'ruleta' };
  return { library: replace(lib, book), book };
}

/**
 * Sin sorteo: empieza a leer el libro que elijas tú, aunque ya estés leyendo otros. Tiene
 * que estar por leer y en casa, pero no se mira el orden de las sagas: si lo eliges a mano,
 * sabrás por qué. Queda marcado como elegido, aparte del de la ruleta.
 */
export function start(lib: Library, id: string, now = new Date()): { library: Library; book: Book } {
  const book = getBook(lib, id);
  if (book.status === 'leyendo') throw new LibraryError(`Ya estás leyendo «${book.title}».`);
  if (book.status !== 'pendiente') throw new LibraryError('Solo se puede empezar un libro que esté por leer.');
  if (book.loan) throw new LibraryError(`«${book.title}» está prestado a ${book.loan.to}. Apunta que ha vuelto antes de empezarlo.`);
  const next: Book = { ...book, status: 'leyendo', startedAt: now.toISOString(), endedAt: null, via: 'elegido' };
  return { library: replace(lib, next), book: next };
}

/** Libros que se pueden empezar a mano: por leer y en casa, también los tomos que esperan a otro. */
export function startable(lib: Library): Book[] {
  return lib.books.filter((b) => b.status === 'pendiente' && !b.loan);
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
  const reading = drawnBook(lib);
  if (!reading) throw new LibraryError('No hay ningún libro sorteado que cambiar.');
  const back: Book = { ...reading, status: 'pendiente', startedAt: null, endedAt: null, via: null };
  // Acaba de salir: si se le dio al cronómetro, ese rato no era de lectura.
  const rest = lib.timer?.bookId === reading.id ? { ...lib, timer: null } : lib;
  return draw(replace(rest, back), [...excluded, reading.id], rand, now, weighted);
}

/** Cierra la lectura en curso. La puntuación y las notas son opcionales. */
export function finish(lib: Library, id: string, outcome: Outcome, review: Partial<Review> = {}, now = new Date()): Library {
  const book = getBook(lib, id);
  if (book.status !== 'leyendo') throw new LibraryError('Solo se puede cerrar un libro que estés leyendo.');
  const closed = close(book, outcome, review, now);
  // Si el cronómetro de este libro iba en marcha, se para y se apunta ese rato.
  const timed = lib.timer?.bookId === id ? stopTimer(lib, now) : lib;
  // Si ibas apuntando las páginas, las que faltaban se cuentan como leídas hoy.
  // Si no, no: sería meter el libro entero en un solo día.
  const tracked = lib.log.some((e) => e.bookId === id && e.pages > 0);
  const rest = tracked ? (closed.currentPage ?? 0) - (book.currentPage ?? 0) : 0;
  return { ...replace(timed, closed), log: logPages(timed.log, id, rest, dayKey(now)) };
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
  return replace(lib, { ...book, status: 'pendiente', startedAt: null, endedAt: null, currentPage: null, via: null });
}

// ---------- Diario de lectura y rachas ----------

const pad = (n: number) => String(n).padStart(2, '0');

/** El día en hora local, «2026-12-09». */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Un día de `dayKey`, a mediodía local (así sumar días no tropieza con los cambios de hora). */
export function fromDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** El día `n` días después (o antes, con `n` negativo). */
export function shiftDay(key: string, n: number): string {
  const d = fromDayKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const byDate = (a: ReadingDay, b: ReadingDay) => a.date.localeCompare(b.date);

/** Segundos que caben en un día del diario. */
const DAY_SECONDS = 86_400;

const clamp = (n: number, max: number) => Math.min(Math.max(n, 0), max);

/** Una entrada del diario; los segundos solo se escriben si los hay (así las copias no cambian). */
const entry = (date: string, bookId: string, pages: number, seconds: number): ReadingDay =>
  seconds ? { date, bookId, pages, seconds } : { date, bookId, pages };

/**
 * Suma (o resta, al corregir) páginas y segundos de un libro en un día. Nada se queda en
 * negativo, y un día sin páginas ni tiempo sale del diario.
 */
function logEntry(log: ReadingDay[], bookId: string, date: string, pages: number, seconds = 0): ReadingDay[] {
  if (!pages && !seconds) return log;
  const i = log.findIndex((e) => e.date === date && e.bookId === bookId);
  const old = i < 0 ? { pages: 0, seconds: 0 } : { pages: log[i].pages, seconds: log[i].seconds ?? 0 };
  const p = clamp(old.pages + pages, MAX_PAGES);
  const sec = clamp(old.seconds + seconds, DAY_SECONDS);
  if (i < 0) return p || sec ? [...log, entry(date, bookId, p, sec)].sort(byDate) : log;
  return p || sec ? log.map((e, j) => (j === i ? entry(date, bookId, p, sec) : e)) : log.filter((_, j) => j !== i);
}

const logPages = (log: ReadingDay[], bookId: string, delta: number, date: string) => logEntry(log, bookId, date, delta);

/** Apunta `seconds` de lectura desde `from`, repartidos entre los días que abarquen (si se pasó la medianoche). */
function logTime(log: ReadingDay[], bookId: string, from: Date, seconds: number): ReadingDay[] {
  let next = log;
  let at = from.getTime();
  let left = seconds;
  while (left > 0) {
    const d = new Date(at);
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const piece = Math.min(left, Math.max(1, Math.ceil((midnight - at) / 1000)));
    next = logEntry(next, bookId, dayKey(d), 0, piece);
    left -= piece;
    at += piece * 1000;
  }
  return next;
}

/**
 * Páginas leídas cada día (de todos los libros juntos). Un día en el que solo se usó el
 * cronómetro sale con 0 páginas: también es un día de lectura y cuenta para la racha.
 */
export function pagesByDay(lib: Library): Map<string, number> {
  const days = new Map<string, number>();
  for (const e of lib.log) days.set(e.date, (days.get(e.date) ?? 0) + e.pages);
  return days;
}

/** Segundos leídos cada día con el cronómetro (de todos los libros juntos). */
export function secondsByDay(lib: Library): Map<string, number> {
  const days = new Map<string, number>();
  for (const e of lib.log) if (e.seconds) days.set(e.date, (days.get(e.date) ?? 0) + e.seconds);
  return days;
}

/** Cuánto pesa lo leído un día, para saber qué libro fue «el del día»: un minuto cuenta como una página. */
const weight = (e: ReadingDay) => e.pages + (e.seconds ?? 0) / 60;

/** Lo leído cada día, libro a libro, del que más se leyó al que menos: para el calendario de portadas. */
export function booksByDay(lib: Library): Map<string, ReadingDay[]> {
  const days = new Map<string, ReadingDay[]>();
  for (const e of lib.log) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  for (const list of days.values()) list.sort((a, b) => weight(b) - weight(a));
  return days;
}

/** Segundos que has leído un libro con el cronómetro (sin contar el que está en marcha). */
export function timeOf(lib: Library, bookId: string): number {
  return lib.log.reduce((n, e) => (e.bookId === bookId ? n + (e.seconds ?? 0) : n), 0);
}

/** Páginas leídas de un libro en un día. */
export function pagesOn(lib: Library, bookId: string, date: string): number {
  return lib.log.find((e) => e.bookId === bookId && e.date === date)?.pages ?? 0;
}

export interface Streak {
  /** Días seguidos leyendo hasta hoy. Si hoy aún no has leído, cuenta hasta ayer: la racha sigue viva. */
  current: number;
  /** La racha más larga que has tenido. */
  best: number;
  /** Si hoy ya has apuntado páginas. */
  today: boolean;
}

/** Cuentan los días con páginas apuntadas o con tiempo de cronómetro. */
export function streak(lib: Library, now = new Date()): Streak {
  const today = dayKey(now);
  const days = [...pagesByDay(lib).keys()].filter((d) => d <= today).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const alive = prev === today || prev === shiftDay(today, -1);
  return { current: alive ? run : 0, best, today: prev === today };
}

function parseLog(data: unknown): ReadingDay[] {
  if (!Array.isArray(data)) return [];
  const merged = new Map<string, ReadingDay>();
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const date = typeof r.date === 'string' && DAY_RE.test(r.date) && dayKey(fromDayKey(r.date)) === r.date ? r.date : null;
    const bookId = typeof r.bookId === 'string' && r.bookId ? r.bookId : null;
    const pages = cleanPages(r.pages) ?? 0;
    const seconds = cleanSeconds(r.seconds);
    if (!date || !bookId || (!pages && !seconds)) continue;
    const k = `${date} ${bookId}`;
    const e = merged.get(k);
    merged.set(k, e ? entry(date, bookId, clamp(e.pages + pages, MAX_PAGES), clamp((e.seconds ?? 0) + seconds, DAY_SECONDS)) : entry(date, bookId, pages, seconds));
  }
  return [...merged.values()].sort(byDate);
}

function cleanSeconds(s: unknown): number {
  return typeof s === 'number' && Number.isInteger(s) && s > 0 && s <= DAY_SECONDS ? s : 0;
}

// ---------- Cronómetro ----------

/** Una sesión más corta no se apunta: sería un toque sin querer. */
export const MIN_SESSION = 60;
/** Ni se apunta más de esto de una vez: si se olvidó pararlo, no cuenta un día entero. */
export const MAX_SESSION = 12 * 3600;

/** Segundos que lleva en marcha el cronómetro. */
export function timerSeconds(timer: Timer | null, now = new Date()): number {
  if (!timer) return 0;
  return Math.max(0, Math.floor((now.getTime() - Date.parse(timer.since)) / 1000));
}

/**
 * Pone en marcha el cronómetro de un libro que estás leyendo. Solo hay uno: si iba el de
 * otro libro, se para y se apunta lo que llevaba.
 */
export function startTimer(lib: Library, id: string, now = new Date()): Library {
  const book = getBook(lib, id);
  if (book.status !== 'leyendo') throw new LibraryError('Solo se cuenta el tiempo de un libro que estés leyendo.');
  if (lib.timer?.bookId === id) return lib;
  const settled = stopTimer(lib, now);
  return { ...settled, timer: { bookId: id, since: now.toISOString() } };
}

/**
 * Para el cronómetro y apunta el tiempo en el diario (repartido entre días si pasó la
 * medianoche). Con `seconds` se apunta otra cantidad, por si se olvidó pararlo; con 0, nada.
 * Menos de un minuto no se apunta, y nunca más de MAX_SESSION.
 */
export function stopTimer(lib: Library, now = new Date(), seconds?: number): Library {
  const timer = lib.timer;
  if (!timer) return lib;
  const total = Math.min(MAX_SESSION, Math.max(0, Math.floor(seconds ?? timerSeconds(timer, now))));
  const rest = { ...lib, timer: null };
  if (total < MIN_SESSION || !lib.books.some((b) => b.id === timer.bookId)) return rest;
  return { ...rest, log: logTime(lib.log, timer.bookId, new Date(timer.since), total) };
}

// ---------- Velocidad de lectura ----------

/** Hace falta al menos este tiempo cronometrado (con páginas apuntadas) para dar una velocidad. */
export const MIN_SPEED_SECONDS = 15 * 60;
/** Un día con más páginas por hora que esto es un error al apuntar (o un libro de fotos): no cuenta. */
const MAX_PAGES_PER_HOUR = 600;

export interface Speed {
  /** Páginas por hora, redondeadas. */
  pagesPerHour: number;
  /** Lo que se ha usado para calcularla. */
  pages: number;
  seconds: number;
}

/**
 * Velocidad de lectura con los días en los que se apuntaron páginas y se usó el cronómetro
 * con el mismo libro. Sin tiempo suficiente, `null`.
 */
export function readingSpeed(entries: ReadingDay[]): Speed | null {
  let pages = 0;
  let seconds = 0;
  for (const e of entries) {
    if (!e.pages || !e.seconds || (e.pages / e.seconds) * 3600 > MAX_PAGES_PER_HOUR) continue;
    pages += e.pages;
    seconds += e.seconds;
  }
  if (seconds < MIN_SPEED_SECONDS || !pages) return null;
  return { pagesPerHour: Math.max(1, Math.round((pages / seconds) * 3600)), pages, seconds };
}

/** Velocidad con un libro o, sin `bookId`, con todos. */
export function speedOf(lib: Library, bookId?: string): Speed | null {
  return readingSpeed(bookId ? lib.log.filter((e) => e.bookId === bookId) : lib.log);
}

export interface Pace {
  pagesPerHour: number;
  /** Si la velocidad es la de este libro (si no, la de todos). */
  own: boolean;
  /** Páginas que le quedan, si se sabe el total. */
  pagesLeft: number | null;
  /** Tiempo que le queda a esa velocidad, en segundos. */
  secondsLeft: number | null;
}

/**
 * A qué velocidad lees un libro y cuánto te queda. Usa la del propio libro si ya hay datos
 * (cada libro se lee a su ritmo); si no, la de todos tus libros.
 */
export function pace(lib: Library, book: Book): Pace | null {
  const own = speedOf(lib, book.id);
  const speed = own ?? speedOf(lib);
  if (!speed) return null;
  const pagesLeft = book.pages && book.status === 'leyendo' ? Math.max(0, book.pages - (book.currentPage ?? 0)) : null;
  return {
    pagesPerHour: speed.pagesPerHour,
    own: own !== null,
    pagesLeft,
    secondsLeft: pagesLeft === null ? null : Math.round((pagesLeft * speed.seconds) / speed.pages),
  };
}

function parseTimer(t: unknown, books: Book[], now = new Date()): Timer | null {
  if (!t || typeof t !== 'object') return null;
  const r = t as Record<string, unknown>;
  const since = typeof r.since === 'string' ? Date.parse(r.since) : NaN;
  const reading = books.some((b) => b.id === r.bookId && b.status === 'leyendo');
  // Un minuto de margen por si el reloj de otro dispositivo va algo adelantado.
  return reading && Number.isFinite(since) && since <= now.getTime() + 60_000 ? { bookId: r.bookId as string, since: r.since as string } : null;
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
    year: cleanYear(input.year, now),
    synopsis: cleanSynopsis(input.synopsis),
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

export type WishPatch = Pick<BookPatch, 'title' | 'author' | 'cover' | 'notes' | 'pages' | 'year' | 'synopsis'>;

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
  if (patch.pages !== undefined) next.pages = cleanPages(patch.pages);
  if (patch.year !== undefined) next.year = cleanYear(patch.year);
  if (patch.synopsis !== undefined) next.synopsis = cleanSynopsis(patch.synopsis);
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

export interface NameCount {
  name: string;
  books: number;
}

export type AuthorCount = NameCount;

export interface YearStats {
  year: number;
  /** Mes elegido (enero = 0) o `null` para el año entero. Todo lo de abajo es de ese periodo… */
  month: number | null;
  /** Terminados, del más reciente al más antiguo. */
  finished: Book[];
  abandoned: Book[];
  /** …salvo esto, que siempre es del año entero: libros terminados en cada mes (enero = 0). */
  perMonth: number[];
  /** Páginas apuntadas en el diario cada mes del año. */
  pagesPerMonth: number[];
  /** El género que más has terminado cada mes del año, si hay alguno. */
  monthGenres: (string | null)[];
  /** Páginas de los terminados más las leídas de los abandonados. */
  pages: number;
  /** Terminados de los que no se sabe cuántas páginas tienen (no suman). */
  withoutPages: number;
  /** Páginas apuntadas en el diario (lo que avanzaste de verdad en el periodo). */
  pagesRead: number;
  /** Días en los que apuntaste páginas o usaste el cronómetro. */
  readingDays: number;
  /** Segundos leídos con el cronómetro en el periodo. */
  secondsRead: number;
  /** Velocidad de lectura en el periodo, si hubo tiempo cronometrado con páginas. */
  speed: Speed | null;
  average: number | null;
  /** Los autores de los que más has terminado (con al menos dos libros si hay de dónde elegir). */
  authors: AuthorCount[];
  /** Géneros de los terminados, del más leído al menos. */
  genres: NameCount[];
  /** Terminados sin género (ni etiqueta que lo sea). */
  withoutGenre: number;
  /** El mejor puntuado; si empatan, el último que terminaste. */
  best: Book | null;
  goal: number | null;
}

/**
 * Cuenta libros por un nombre (autor, género) sin fijarse en tildes ni mayúsculas, del que más
 * tiene al que menos; si empatan, el de más estrellas y luego en orden alfabético.
 */
function rank(books: Book[], nameOf: (b: Book) => string | null): NameCount[] {
  const byKey = new Map<string, NameCount & { stars: number }>();
  for (const b of books) {
    const name = nameOf(b)?.trim();
    const key = name ? fold(name) : '';
    if (!name || !key) continue;
    const a = byKey.get(key) ?? { name, books: 0, stars: 0 };
    // Si lo escribiste de varias formas, se queda la que lleva mayúsculas («Le Guin» mejor que «le guin»).
    if (a.name === a.name.toLowerCase() && name !== name.toLowerCase()) a.name = name;
    a.books++;
    a.stars += b.rating ?? 0;
    byKey.set(key, a);
  }
  return [...byKey.values()]
    .sort((a, b) => b.books - a.books || b.stars - a.stars || a.name.localeCompare(b.name, 'es'))
    .map(({ name, books }) => ({ name, books }));
}

const monthOf = (iso: string) => new Date(iso).getMonth();

/**
 * Estadísticas de un año (o de un mes de ese año): cuenta cada libro en el mes en que se
 * terminó o se dejó, y las páginas según el diario de lectura.
 */
export function yearStats(lib: Library, year: number, month: number | null = null): YearStats {
  const closedIn = (status: Status) =>
    lib.books.filter((b) => b.status === status && yearOf(b.endedAt) === year).sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? ''));
  const inPeriod = (b: Book) => month === null || monthOf(b.endedAt!) === month;
  const finishedYear = closedIn('terminado');
  const finished = finishedYear.filter(inPeriod);
  const abandoned = closedIn('abandonado').filter(inPeriod);

  const perMonth = Array<number>(12).fill(0);
  for (const b of finishedYear) perMonth[monthOf(b.endedAt!)]++;
  const monthGenres = perMonth.map((_, m) => rank(finishedYear.filter((b) => monthOf(b.endedAt!) === m), genreOf)[0]?.name ?? null);

  const pagesPerMonth = Array<number>(12).fill(0);
  const days = new Set<string>();
  let pagesRead = 0;
  let secondsRead = 0;
  const periodLog: ReadingDay[] = [];
  const prefix = `${year}-`;
  for (const e of lib.log) {
    if (!e.date.startsWith(prefix)) continue;
    const m = Number(e.date.slice(5, 7)) - 1;
    pagesPerMonth[m] += e.pages;
    if (month !== null && m !== month) continue;
    pagesRead += e.pages;
    secondsRead += e.seconds ?? 0;
    periodLog.push(e);
    days.add(e.date);
  }

  let pages = 0;
  let withoutPages = 0;
  let sum = 0;
  let rated = 0;
  let best: Book | null = null;
  for (const b of finished) {
    if (b.pages) pages += b.pages;
    else withoutPages++;
    if (b.rating) {
      sum += b.rating;
      rated++;
      if (!best || b.rating > (best.rating ?? 0)) best = b;
    }
  }
  for (const b of abandoned) pages += b.currentPage ?? 0;

  const ranked = rank(finished, (b) => b.author);
  const repeated = ranked.filter((a) => a.books > 1);
  const genres = rank(finished, genreOf);
  return {
    year,
    month,
    finished,
    abandoned,
    perMonth,
    pagesPerMonth,
    monthGenres,
    pages,
    withoutPages,
    pagesRead,
    readingDays: days.size,
    secondsRead,
    speed: readingSpeed(periodLog),
    average: rated ? Math.round((sum / rated) * 10) / 10 : null,
    authors: (repeated.length ? repeated : ranked).slice(0, 3),
    genres,
    withoutGenre: finished.length - genres.reduce((n, g) => n + g.books, 0),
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
  for (const e of lib.log) years.add(Number(e.date.slice(0, 4)));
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
      (!q || fold(`${b.title} ${b.author} ${b.series?.name ?? ''} ${b.genre ?? ''} ${b.tags.join(' ')}`).includes(q)),
  );
  const byText = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });
  switch (sort) {
    case 'titulo':
      return list.sort((a, b) => byText(a.title, b.title));
    case 'autor':
      // Dentro de cada autor, los tomos de una saga van seguidos y en orden.
      return list.sort((a, b) => byText(a.author || '￿', b.author || '￿') || bySeries(a, b) || byText(a.title, b.title));
    case 'puntuacion':
      return list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byText(a.title, b.title));
    default:
      return list.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }
}

// ---------- Bibliotecas por saga o por autor ----------

export type Grouping = 'ninguno' | 'sagas' | 'autores';

export interface BookGroup {
  /** Clave estable para React: el nombre plegado, o una fija para los que no tienen grupo. */
  key: string;
  name: string;
  /** Libros del grupo que se ven ahora (con los filtros y la búsqueda aplicados). */
  books: Book[];
  /** Cuántos libros del grupo hay en toda la estantería y cuántos están leídos. */
  total: number;
  read: number;
  /** Solo en sagas: el primer tomo que falta por leer. */
  next?: Book;
}

/** Clave del grupo «sin saga» / «otros autores»: no puede chocar con un nombre plegado. */
export const LOOSE_GROUP = '~sueltos';

const groupKey = (b: Book, by: Exclude<Grouping, 'ninguno'>) => (by === 'sagas' ? (b.series ? fold(b.series.name) : '') : fold(b.author));

const byTomo = (a: Book, b: Book) => (a.series?.number ?? MAX_SERIES_NUMBER + 1) - (b.series?.number ?? MAX_SERIES_NUMBER + 1);

/**
 * Reparte los libros visibles en bibliotecas, una por saga o por autor, en orden alfabético.
 * Dentro de una saga los tomos van en orden; dentro de un autor, sus sagas primero y en orden,
 * y el resto como venía. Los libros sin saga (o sin autor) van al final en un grupo aparte, y
 * por autores también los de autores con un único libro, para no llenar la estantería de
 * baldas con un solo libro (salvo que no haya más que uno así).
 */
export function groupBooks(lib: Library, books: Book[], by: Exclude<Grouping, 'ninguno'>): BookGroup[] {
  const all = new Map<string, Book[]>();
  for (const b of lib.books) {
    const k = groupKey(b, by);
    if (k) all.set(k, [...(all.get(k) ?? []), b]);
  }
  const visible = new Map<string, Book[]>();
  const loose: Book[] = [];
  for (const b of books) {
    const k = groupKey(b, by);
    if (!k) loose.push(b);
    else visible.set(k, [...(visible.get(k) ?? []), b]);
  }

  const groups: BookGroup[] = [];
  const singles: Book[] = [];
  const singleKeys = by === 'autores' ? [...visible.keys()].filter((k) => all.get(k)!.length === 1) : [];
  const bundled = new Set(singleKeys.length > 1 ? singleKeys : []);
  for (const [k, list] of visible) {
    if (bundled.has(k)) {
      singles.push(...list);
      continue;
    }
    const whole = all.get(k)!;
    // El nombre, con la grafía del primer libro que se añadió (los nuevos van delante).
    const first = whole.reduceRight((a, b) => (b.addedAt < a.addedAt ? b : a));
    const group: BookGroup = {
      key: k,
      name: by === 'sagas' ? first.series!.name : first.author.trim(),
      books: [...list].sort(by === 'sagas' ? byTomo : bySeries),
      total: whole.length,
      read: whole.filter((b) => b.status === 'terminado').length,
    };
    if (by === 'sagas') group.next = [...whole].sort(byTomo).find((b) => b.status === 'pendiente' || b.status === 'leyendo');
    groups.push(group);
  }
  groups.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));

  const rest = [...singles, ...loose];
  if (rest.length) {
    const name = by === 'sagas' ? 'Libros sueltos' : loose.length && !singles.length ? 'Sin autor' : 'Otros autores';
    // Es un cajón de sastre: se cuenta solo lo que se ve.
    groups.push({ key: LOOSE_GROUP, name, books: rest, total: rest.length, read: rest.filter((b) => b.status === 'terminado').length });
  }
  return groups;
}

/** Agrupa las sagas por nombre y ordena sus tomos; los libros sueltos van detrás. */
function bySeries(a: Book, b: Book): number {
  if (!a.series || !b.series) return Number(!a.series) - Number(!b.series);
  return (
    a.series.name.localeCompare(b.series.name, 'es', { sensitivity: 'base' }) ||
    (a.series.number ?? MAX_SERIES_NUMBER + 1) - (b.series.number ?? MAX_SERIES_NUMBER + 1)
  );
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
  const seriesSpelling: string[] = [];
  const genreSpelling: string[] = [];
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
      year: cleanYear(r.year),
      synopsis: cleanSynopsis(r.synopsis),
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
      series: cleanSeries(r.series, seriesSpelling),
      genre: cleanGenre(r.genre, genreSpelling),
      // Las copias de antes no lo dicen: lo que se estaba leyendo venía casi siempre de la ruleta.
      via: status === 'pendiente' ? null : (cleanVia(r.via) ?? (status === 'leyendo' ? 'ruleta' : null)),
    });
    const added = books.at(-1)!;
    tagSpelling.push(...added.tags);
    if (added.series) seriesSpelling.push(added.series.name);
    if (added.genre) genreSpelling.push(added.genre);
  }

  // Nunca más de un libro de la ruleta: se queda el que empezó más tarde y los demás
  // siguen en lectura, como elegidos.
  const drawn = books.filter((b) => b.status === 'leyendo' && b.via === 'ruleta');
  if (drawn.length > 1) {
    drawn.sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
    for (const b of drawn.slice(1)) b.via = 'elegido';
  }
  return {
    version: 1,
    owner,
    trato: cleanTrato(raw.trato),
    books,
    goals: cleanGoals(raw.goals),
    wishes: parseWishes(raw.wishes, seen),
    log: parseLog(raw.log),
    timer: parseTimer(raw.timer, books),
  };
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
      year: cleanYear(r.year),
      synopsis: cleanSynopsis(r.synopsis),
      addedAt: typeof r.addedAt === 'string' && !Number.isNaN(Date.parse(r.addedAt)) ? r.addedAt : new Date().toISOString(),
      notes: cleanNotes(r.notes),
    });
  }
  return wishes;
}
