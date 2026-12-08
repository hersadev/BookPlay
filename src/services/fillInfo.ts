/**
 * Busca los datos que le faltan a un libro que ya está en la estantería: por su ISBN si lo
 * tiene y, si no, por título y autor (el primer resultado de Open Library que se parezca).
 */
import { fold } from '../engine/library';
import { workSynopsis } from './bookInfo';
import { searchCovers } from './covers';
import { lookupIsbn } from './isbnLookup';

export interface FoundInfo {
  pages: number | null;
  year: number | null;
  synopsis: string;
  cover: string | null;
}

interface Query {
  title: string;
  author: string;
  isbn: string | null;
}

/** `null` si no se encuentra nada; lanza si no hay conexión. */
export async function findInfo({ title, author, isbn }: Query, signal?: AbortSignal): Promise<FoundInfo | null> {
  if (isbn) {
    const ed = await lookupIsbn(isbn, signal).catch(() => null);
    if (ed && ed.pages && ed.year && ed.synopsis) return ed;
    // Con la edición a medias, se prueba también por el título para rellenar el resto.
    const byTitle = await findByTitle(title, author, signal).catch(() => null);
    if (!ed) return byTitle;
    return {
      cover: ed.cover ?? byTitle?.cover ?? null,
      pages: ed.pages ?? byTitle?.pages ?? null,
      year: ed.year ?? byTitle?.year ?? null,
      synopsis: ed.synopsis || byTitle?.synopsis || '',
    };
  }
  return findByTitle(title, author, signal);
}

async function findByTitle(title: string, author: string, signal?: AbortSignal): Promise<FoundInfo | null> {
  const results = await searchCovers(title, author, signal);
  const t = fold(title);
  // Mejor uno con el mismo título; si no, el primero.
  const same = results.filter((r) => fold(r.title) === t);
  const pool = same.length ? same : results;
  const first = pool[0];
  if (!first) return null;
  const pages = first.pages ?? pool.find((r) => r.pages)?.pages ?? null;
  const year = first.year ?? pool.find((r) => r.year)?.year ?? null;
  let synopsis = pool.find((r) => r.synopsis)?.synopsis ?? '';
  const work = pool.find((r) => r.workKey)?.workKey;
  if (!synopsis && work) synopsis = await workSynopsis(work, signal).catch(() => '');
  return { cover: first.cover, pages, year, synopsis };
}
