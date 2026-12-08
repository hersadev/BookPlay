/**
 * Datos de una edición a partir de su ISBN: Open Library primero (sin clave, con CORS)
 * y Google Books de apoyo.
 */

export interface Edition {
  isbn: string;
  title: string;
  author: string;
  cover: string | null;
  pages: number | null;
  year: number | null;
}

const TIMEOUT_MS = 9000;

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

const yearOf = (s: unknown) => {
  const m = typeof s === 'string' ? s.match(/\d{4}/) : null;
  return m ? Number(m[0]) : null;
};

interface OlData {
  title?: string;
  subtitle?: string;
  authors?: { name?: string }[];
  cover?: { large?: string; medium?: string };
  number_of_pages?: number;
  publish_date?: string;
}

async function openLibrary(isbn: string, signal?: AbortSignal): Promise<Edition | null> {
  const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`;
  const data = (await getJson(url, signal)) as Record<string, OlData>;
  const d = data[`ISBN:${isbn}`];
  if (!d?.title) return null;
  const cover = d.cover?.large ?? d.cover?.medium;
  return {
    isbn,
    title: d.title,
    author: (d.authors ?? []).map((a) => a.name).filter(Boolean).slice(0, 2).join(', '),
    // Sin portada en los datos, se prueba la del ISBN: si no existe, la app pinta una propia.
    cover: cover ? `${cover}?default=false` : `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`,
    pages: typeof d.number_of_pages === 'number' && d.number_of_pages > 0 ? d.number_of_pages : null,
    year: yearOf(d.publish_date),
  };
}

interface GVolume {
  volumeInfo?: {
    title?: string;
    authors?: string[];
    pageCount?: number;
    publishedDate?: string;
    imageLinks?: { thumbnail?: string };
  };
}

async function googleBooks(isbn: string, signal?: AbortSignal): Promise<Edition | null> {
  const data = (await getJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`, signal)) as { items?: GVolume[] };
  const v = data.items?.[0]?.volumeInfo;
  if (!v?.title) return null;
  return {
    isbn,
    title: v.title,
    author: v.authors?.slice(0, 2).join(', ') ?? '',
    cover: v.imageLinks?.thumbnail?.replace(/^http:/, 'https:').replace('&edge=curl', '') ?? null,
    pages: v.pageCount && v.pageCount > 0 ? v.pageCount : null,
    year: yearOf(v.publishedDate),
  };
}

/** Busca la edición. Devuelve null si nadie la conoce; lanza si no hay conexión con ninguno. */
export async function lookupIsbn(isbn: string, signal?: AbortSignal): Promise<Edition | null> {
  let failures = 0;
  for (const source of [openLibrary, googleBooks]) {
    try {
      const found = await source(isbn, signal);
      if (found) return found;
    } catch {
      if (signal?.aborted) return null;
      failures++;
    }
  }
  if (failures === 2) throw new Error('No se ha podido conectar para buscar el ISBN.');
  return null;
}
