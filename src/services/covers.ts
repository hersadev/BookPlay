/**
 * Búsqueda de portadas por título (y autor si lo hay).
 * Fuente principal: Open Library (abierta, sin clave, con CORS). Prefiere ediciones en español.
 * De apoyo: Google Books, que sin clave a veces agota su cupo; si falla se ignora.
 */

export interface CoverResult {
  key: string;
  title: string;
  author: string;
  year: number | null;
  cover: string;
}

const TIMEOUT_MS = 8000;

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

const olCover = (id: number) => `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`;

interface OlDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  editions?: { docs?: { title?: string; cover_i?: number }[] };
}

async function openLibrary(q: string, signal?: AbortSignal): Promise<CoverResult[]> {
  const params = new URLSearchParams({
    q,
    lang: 'es',
    limit: '16',
    fields: 'key,title,author_name,cover_i,first_publish_year,editions,editions.title,editions.cover_i',
  });
  const data = (await getJson(`https://openlibrary.org/search.json?${params}`, signal)) as { docs?: OlDoc[] };
  const out: CoverResult[] = [];
  for (const d of data.docs ?? []) {
    const author = d.author_name?.slice(0, 2).join(', ') ?? '';
    const year = d.first_publish_year ?? null;
    const edition = d.editions?.docs?.[0];
    // Primero la edición (con lang=es suele ser la española), luego la portada de la obra.
    if (edition?.cover_i) {
      out.push({ key: `ol-e${edition.cover_i}`, title: edition.title || d.title || '', author, year, cover: olCover(edition.cover_i) });
    }
    if (d.cover_i && d.cover_i !== edition?.cover_i) {
      out.push({ key: `ol-w${d.cover_i}`, title: d.title || '', author, year, cover: olCover(d.cover_i) });
    }
  }
  return out;
}

interface GVolume {
  id: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    publishedDate?: string;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
  };
}

async function googleBooks(q: string, signal?: AbortSignal): Promise<CoverResult[]> {
  const params = new URLSearchParams({ q, maxResults: '12', printType: 'books' });
  const data = (await getJson(`https://www.googleapis.com/books/v1/volumes?${params}`, signal)) as { items?: GVolume[] };
  const out: CoverResult[] = [];
  for (const v of data.items ?? []) {
    const info = v.volumeInfo ?? {};
    const thumb = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
    if (!thumb) continue;
    const cover = thumb.replace(/^http:/, 'https:').replace('&edge=curl', '');
    const year = Number.parseInt(info.publishedDate ?? '', 10);
    out.push({
      key: `g-${v.id}`,
      title: info.title ?? '',
      author: info.authors?.slice(0, 2).join(', ') ?? '',
      year: Number.isFinite(year) ? year : null,
      cover,
    });
  }
  return out;
}

export async function searchCovers(title: string, author = '', signal?: AbortSignal): Promise<CoverResult[]> {
  const q = `${title} ${author}`.trim();
  if (!q) return [];
  const [ol, g] = await Promise.allSettled([openLibrary(q, signal), googleBooks(q, signal)]);
  if (signal?.aborted) return [];
  if (ol.status === 'rejected' && g.status === 'rejected') {
    throw new Error('No se ha podido conectar con los buscadores de portadas.');
  }
  const all = [...(ol.status === 'fulfilled' ? ol.value : []), ...(g.status === 'fulfilled' ? g.value : [])];
  const seen = new Set<string>();
  return all.filter((r) => !seen.has(r.cover) && seen.add(r.cover)).slice(0, 18);
}
