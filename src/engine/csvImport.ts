/**
 * Importar libros desde un CSV: la exportación de Goodreads («My Books → Import and export») o
 * una hoja de cálculo propia con columnas como «Título», «Autor», «Páginas», «Estado»…
 *
 * Las columnas se reconocen por su nombre, en español o en inglés y sin fijarse en tildes ni
 * mayúsculas. Los libros que ya tienes no se repiten. Sin React ni DOM: se prueba en
 * scripts/verify.ts.
 */
import type { Library, Status } from '../types';
import { normalizeIsbn } from './isbn';
import {
  addBook,
  addWish,
  cleanRating,
  cleanText,
  cleanYear,
  findDuplicate,
  findWish,
  fold,
  GENRES,
  LibraryError,
  MAX_NOTES,
  MAX_SERIES_NUMBER,
  MAX_TITLE,
} from './library';

/** Más filas que esto no parece una estantería (y bloquearía el móvil). */
export const MAX_IMPORT_ROWS = 5000;

// ---------- CSV ----------

/** El separador del CSV: coma, punto y coma (Excel en español) o tabulador, el que más salga en la cabecera. */
function delimiterOf(text: string): string {
  const nl = text.search(/\r?\n/);
  const head = nl < 0 ? text : text.slice(0, nl);
  let best = ',';
  let most = -1;
  for (const d of [',', ';', '\t']) {
    let n = 0;
    let quoted = false;
    for (const c of head) {
      if (c === '"') quoted = !quoted;
      else if (c === d && !quoted) n++;
    }
    if (n > most) {
      most = n;
      best = d;
    }
  }
  return best;
}

/** Lee un CSV (con comillas, comillas dobladas y saltos de línea dentro de un campo). */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '');
  const d = delimiterOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === d) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim()));
}

// ---------- Columnas ----------

type Field =
  | 'title'
  | 'author'
  | 'isbn'
  | 'pages'
  | 'year'
  | 'rating'
  | 'status'
  | 'dateRead'
  | 'dateStarted'
  | 'dateAdded'
  | 'tags'
  | 'genre'
  | 'series'
  | 'seriesNumber'
  | 'notes'
  | 'privateNotes';

/** Nombres de columna de cada dato, ya «doblados» (sin tildes, en minúscula). El primero que esté gana. */
const ALIASES: Record<Field, string[]> = {
  title: ['title', 'titulo', 'libro', 'book title', 'book', 'nombre', 'obra'],
  author: ['author', 'autor', 'autora', 'autor a', 'autores', 'authors', 'escritor', 'escritora', 'author l f'],
  isbn: ['isbn13', 'isbn 13', 'isbn', 'ean', 'isbn10', 'isbn 10'],
  pages: ['number of pages', 'num pages', 'pages', 'paginas', 'numero de paginas', 'n de paginas', 'n paginas', 'no paginas', 'num paginas', 'n o paginas'],
  year: ['original publication year', 'year published', 'ano de publicacion', 'ano publicacion', 'ano', 'year', 'publicacion', 'publicado'],
  rating: ['my rating', 'rating', 'puntuacion', 'mi puntuacion', 'nota', 'mi nota', 'estrellas', 'valoracion', 'stars'],
  status: ['exclusive shelf', 'estado', 'status', 'read status', 'shelf', 'leido', 'leida'],
  dateRead: ['date read', 'fecha leido', 'fecha de lectura', 'fecha lectura', 'fecha fin', 'fecha de fin', 'fecha terminado', 'terminado el', 'leido el', 'finished', 'date finished'],
  dateStarted: ['date started', 'fecha inicio', 'fecha de inicio', 'empezado el', 'started'],
  dateAdded: ['date added', 'fecha anadido', 'fecha de alta', 'anadido', 'added', 'fecha compra'],
  tags: ['bookshelves', 'etiquetas', 'tags', 'estanterias', 'listas'],
  genre: ['genre', 'genero', 'genres', 'generos', 'categoria'],
  series: ['series', 'saga', 'serie', 'coleccion'],
  seriesNumber: ['tomo', 'numero de tomo', 'n tomo', 'volumen', 'volume', 'series number', 'numero en la saga', 'libro n'],
  notes: ['my review', 'notas', 'notes', 'opinion', 'resena', 'comentario', 'comentarios'],
  privateNotes: ['private notes', 'notas privadas'],
};

/** En qué columna está cada dato. */
function columnsOf(header: string[]): Partial<Record<Field, number>> {
  const names = header.map((h) => fold(h));
  const out: Partial<Record<Field, number>> = {};
  for (const field of Object.keys(ALIASES) as Field[]) {
    for (const alias of ALIASES[field]) {
      const i = names.indexOf(alias);
      if (i >= 0 && !Object.values(out).includes(i)) {
        out[field] = i;
        break;
      }
    }
  }
  return out;
}

// ---------- Valores ----------

/** Lo que va en una fila: un libro de la estantería (en un estado) o un deseo. */
export type ImportStatus = Status | 'deseo';

export interface ImportRow {
  title: string;
  author: string;
  isbn: string | null;
  pages: number | null;
  year: number | null;
  status: ImportStatus;
  /** Si viene de «Quiero leer» (to-read): puede ir a la estantería o a los deseos. */
  toRead: boolean;
  rating: number | null;
  startedAt: string | null;
  endedAt: string | null;
  addedAt: string | null;
  tags: string[];
  genre: string | null;
  series: { name: string; number: number | null } | null;
  notes: string;
}

/** Fechas «2023/05/14», «2023-05-14», «14/05/2023» o «14-5-2023», a mediodía local. */
export function parseImportDate(raw: string, now = new Date()): string | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let r = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (r) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/))) [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else return null;
  const date = new Date(y, m - 1, d, 12);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  if (y < 1900 || date.getTime() > now.getTime() + 86_400_000) return null;
  return date.toISOString();
}

/** El primer número entero del texto («352», «352 págs.»). */
function intOf(raw: string): number | null {
  const m = raw.replace(/\./g, '').match(/\d+/);
  return m ? Number(m[0]) : null;
}

/** Puntuación de 1 a 5; en Goodreads un 0 es «sin puntuar». */
function ratingOf(raw: string): number | null {
  const n = Number(raw.replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? cleanRating(Math.min(5, Math.round(n))) : null;
}

const READ = ['read', 'leido', 'leida', 'leidos', 'terminado', 'terminada', 'finished', 'completed', 'done', 'si', 'yes', 'x', 'true', '1'];
const READING = ['currently reading', 'reading', 'leyendo', 'empezado', 'empezada', 'en curso', 'en lectura'];
const DROPPED = ['abandonado', 'abandonada', 'abandoned', 'dnf', 'did not finish', 'dejado', 'dejada'];
const WISH = ['deseo', 'deseos', 'wishlist', 'wish list', 'lista de deseos', 'lo quiero'];
/** «Quiero leer»: puede que aún no lo tengas. «Por leer» y «pendiente», en cambio, son de tu estantería. */
const TO_READ = ['to read', 'want to read', 'quiero leer', 'tbr'];
const PENDING = ['por leer', 'pendiente', 'pending', 'sin leer', 'no', 'false', '0'];

/** Estado a partir del texto de la columna; `null` si no se entiende. */
function statusOf(raw: string): { status: ImportStatus; toRead: boolean } | null {
  const v = fold(raw);
  if (READ.includes(v)) return { status: 'terminado', toRead: false };
  if (READING.includes(v)) return { status: 'leyendo', toRead: false };
  if (DROPPED.includes(v)) return { status: 'abandonado', toRead: false };
  if (WISH.includes(v)) return { status: 'deseo', toRead: false };
  if (TO_READ.includes(v)) return { status: 'pendiente', toRead: true };
  if (PENDING.includes(v)) return { status: 'pendiente', toRead: false };
  return null;
}

/** «The Final Empire (Mistborn, #1)» → título y saga, como los escribe Goodreads. */
export function splitSeriesTitle(raw: string): { title: string; series: { name: string; number: number | null } | null } {
  const m = raw.match(/^(.+?)\s*\(([^()]+?),?\s*#\s*(\d+(?:[.,]\d+)?)\)\s*$/);
  if (!m) return { title: raw.trim(), series: null };
  const n = Number(m[3].replace(',', '.'));
  return { title: m[1].trim(), series: { name: m[2].trim(), number: Number.isFinite(n) && n <= MAX_SERIES_NUMBER ? n : null } };
}

/** «science-fiction» → «Science fiction». */
function prettyTag(raw: string): string {
  const t = raw.trim().replace(/[-_]+/g, ' ');
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

/** Las reseñas de Goodreads llevan algo de HTML. */
function plainText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

/** Las estanterías exclusivas de Goodreads ya van en el estado, no como etiquetas. */
const SHELF_KEYS = new Set(['to read', 'read', 'currently reading', ...DROPPED]);
const GENRE_KEYS = new Map(GENRES.map((g) => [fold(g), g]));

export interface CsvRead {
  source: 'goodreads' | 'csv';
  rows: ImportRow[];
  /** Filas sin título, que no se pueden importar. */
  skipped: number;
}

/** Lee el CSV y saca un libro de cada fila. Lanza LibraryError si no se parece a una lista de libros. */
export function readBooksCsv(text: string, now = new Date()): CsvRead {
  const table = parseCsv(text);
  if (table.length < 2) throw new LibraryError('El archivo está vacío o solo tiene la cabecera.');
  if (table.length - 1 > MAX_IMPORT_ROWS) throw new LibraryError(`Son demasiados libros de golpe (más de ${MAX_IMPORT_ROWS}).`);
  const [header, ...body] = table;
  const col = columnsOf(header);
  if (col.title === undefined) throw new LibraryError('No encuentro la columna del título. Llámala «Título» (o «Title»).');
  const goodreads = header.some((h) => fold(h) === 'exclusive shelf') && header.some((h) => fold(h) === 'book id');
  const get = (row: string[], f: Field) => (col[f] === undefined ? '' : (row[col[f]!] ?? '').trim());

  const rows: ImportRow[] = [];
  let skipped = 0;
  for (const row of body) {
    const rawTitle = get(row, 'title');
    const fromTitle = splitSeriesTitle(rawTitle);
    const title = cleanText(fromTitle.title, MAX_TITLE);
    if (!title) {
      skipped++;
      continue;
    }
    const shelves = get(row, 'tags')
      .split(/[,;|]/)
      .map((t) => t.trim())
      .filter(Boolean);
    const dateRead = parseImportDate(get(row, 'dateRead'), now);
    const rating = ratingOf(get(row, 'rating'));
    let state = statusOf(get(row, 'status'));
    if (shelves.some((t) => DROPPED.includes(fold(t)))) state = { status: 'abandonado', toRead: false };
    // Sin estado claro: leído si tiene fecha de lectura o nota; si no, por leer.
    if (!state) state = { status: dateRead || rating ? 'terminado' : 'pendiente', toRead: false };

    const seriesName = get(row, 'series');
    const seriesNumber = Number(get(row, 'seriesNumber').replace(',', '.').replace(/^#/, ''));
    const series = seriesName
      ? { name: seriesName, number: get(row, 'seriesNumber') && Number.isFinite(seriesNumber) && seriesNumber <= MAX_SERIES_NUMBER ? seriesNumber : null }
      : fromTitle.series;

    const tags = shelves.filter((t) => !SHELF_KEYS.has(fold(t))).map(goodreads ? prettyTag : (t) => t);
    // El género: su columna o, si no, la primera etiqueta que sea un género conocido.
    const genre = get(row, 'genre').split(/[,;|]/)[0]?.trim() || null;
    const genreFromTag = genre ? null : (tags.map((t) => GENRE_KEYS.get(fold(t))).find(Boolean) ?? null);

    const notes = [get(row, 'notes'), get(row, 'privateNotes')].map(plainText).filter(Boolean).join('\n\n').slice(0, MAX_NOTES);
    const pages = intOf(get(row, 'pages'));

    rows.push({
      title,
      author: cleanText(get(row, 'author'), MAX_TITLE),
      // Goodreads escribe el ISBN como fórmula de Excel: ="9788466658898".
      isbn: normalizeIsbn(get(row, 'isbn').replace(/[^0-9Xx]/g, '')),
      pages: pages && pages > 0 ? pages : null,
      year: cleanYear(intOf(get(row, 'year')), now),
      status: state.status,
      toRead: state.toRead,
      rating: state.status === 'terminado' || state.status === 'abandonado' ? rating : null,
      startedAt: parseImportDate(get(row, 'dateStarted'), now),
      endedAt: state.status === 'terminado' || state.status === 'abandonado' ? dateRead : null,
      addedAt: parseImportDate(get(row, 'dateAdded'), now),
      tags,
      genre: genre ?? genreFromTag,
      series,
      notes,
    });
  }
  return { source: goodreads ? 'goodreads' : 'csv', rows, skipped };
}

// ---------- Importar ----------

export interface ImportOptions {
  /** Adónde van los «Quiero leer»: a la estantería (por leer) o a la lista de deseos. */
  toRead: 'estanteria' | 'deseos';
}

export interface ImportResult {
  library: Library;
  /** Libros nuevos en la estantería, por estado. */
  added: Record<Status, number>;
  wishes: number;
  /** Ya estaban (en la estantería o en los deseos) y no se repiten. */
  repeated: number;
}

/** Portada de Open Library por ISBN (si no tiene, la app pinta una inventada). */
const coverFor = (isbn: string | null) => (isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : null);

/** Mete en la biblioteca los libros leídos del CSV, sin repetir los que ya hay. */
export function importBooks(lib: Library, rows: ImportRow[], opts: ImportOptions, now = new Date()): ImportResult {
  const added: Record<Status, number> = { pendiente: 0, leyendo: 0, terminado: 0, abandonado: 0 };
  let wishes = 0;
  let repeated = 0;
  let next = lib;
  const at = now.toISOString();
  for (const row of rows) {
    const toWishes = row.status === 'deseo' || (row.toRead && opts.toRead === 'deseos');
    if (findDuplicate(next, row.title, row.author, undefined, row.isbn) || (toWishes && findWish(next, row.title, row.author, undefined, row.isbn))) {
      repeated++;
      continue;
    }
    const input = { title: row.title, author: row.author, cover: coverFor(row.isbn), isbn: row.isbn, pages: row.pages, year: row.year };
    if (toWishes) {
      const { library, wish } = addWish(next, input, now);
      const patched = { ...wish, notes: row.notes, addedAt: row.addedAt ?? at };
      next = { ...library, wishes: library.wishes.map((w) => (w.id === wish.id ? patched : w)) };
      wishes++;
      continue;
    }
    const { library, book } = addBook(next, { ...input, tags: row.tags, series: row.series, genre: row.genre }, now);
    const status: Status = row.status === 'deseo' ? 'pendiente' : row.status;
    const closed = status === 'terminado' || status === 'abandonado';
    const patched = {
      ...book,
      status,
      rating: closed ? row.rating : null,
      notes: row.notes,
      addedAt: row.addedAt ?? at,
      // Sin fecha de lectura no se inventa una: así no cuenta en las estadísticas de este año.
      startedAt: status === 'leyendo' ? (row.startedAt ?? at) : closed ? row.startedAt : null,
      endedAt: closed ? row.endedAt : null,
      via: status === 'leyendo' ? ('elegido' as const) : null,
    };
    next = { ...library, books: library.books.map((b) => (b.id === book.id ? patched : b)) };
    added[status]++;
  }
  return { library: next, added, wishes, repeated };
}
