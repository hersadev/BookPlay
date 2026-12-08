/**
 * Datos de más de un libro (páginas, año y sinopsis), sobre todo de Open Library.
 * La sinopsis está en la ficha de la obra (`/works/…json`), así que se pide aparte.
 */
import { cleanSynopsis } from '../engine/library';

const TIMEOUT_MS = 9000;

export async function getJson(url: string, signal?: AbortSignal, timeout = TIMEOUT_MS): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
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

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/** Cambia `&amp;`, `&#233;`, `&#xE9;`… por sus caracteres. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    const k = e.toLowerCase();
    if (k in ENTITIES) return ENTITIES[k];
    const code = k.startsWith('#x') ? Number.parseInt(k.slice(2), 16) : k.startsWith('#') ? Number(k.slice(1)) : NaN;
    return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
  });
}

/**
 * Deja en texto plano una descripción de Open Library o Google Books: quita el HTML,
 * los enlaces en Markdown, las notas de fuente («([fuente][1])») y lo que va tras una raya
 * de separación (suelen ser índices, listas de ediciones o enlaces).
 */
export function tidyDescription(raw: unknown): string {
  let s = typeof raw === 'string' ? raw : raw && typeof raw === 'object' && 'value' in raw ? String((raw as { value: unknown }).value ?? '') : '';
  if (!s) return '';
  s = s
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  s = decodeEntities(s);
  // Todo lo que sigue a una línea de rayas («----------») es apéndice.
  s = s.split(/\n\s*[-_*=]{3,}\s*(\n|$)/)[0];
  s = s
    .replace(/^\s*\[\d+\]:\s*\S+.*$/gm, '') // [1]: https://…
    .replace(/\(\s*\[(?:source|fuente)\]\[\d+\]\s*\)/gi, '') // ([source][1])
    .replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/g, '$1') // [texto](url)
    .replace(/\[([^\]]+)\]\[\d+\]/g, '$1') // [texto][1]
    .replace(/(\*\*|__)(.+?)\1/g, '$2');
  return cleanSynopsis(s);
}

interface OlEdition {
  description?: unknown;
  works?: { key?: string }[];
}

/** Sinopsis de una obra de Open Library («/works/OL…W»). Vacía si no tiene. */
export async function workSynopsis(workKey: string, signal?: AbortSignal): Promise<string> {
  if (!/^\/works\/OL\d+W$/.test(workKey)) return '';
  const data = (await getJson(`https://openlibrary.org${workKey}.json`, signal)) as { description?: unknown };
  return tidyDescription(data.description);
}

/** Sinopsis de una edición por su ISBN: la de la edición si la tiene; si no, la de la obra. */
export async function editionSynopsis(isbn: string, signal?: AbortSignal): Promise<string> {
  const data = (await getJson(`https://openlibrary.org/isbn/${isbn}.json`, signal)) as OlEdition;
  const own = tidyDescription(data.description);
  if (own) return own;
  const work = data.works?.[0]?.key;
  return work ? workSynopsis(work, signal) : '';
}
