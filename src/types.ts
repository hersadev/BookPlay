/** En qué punto está cada libro de la estantería. */
export type Status = 'pendiente' | 'leyendo' | 'terminado' | 'abandonado';

/** Cómo se cierra una lectura. */
export type Outcome = 'terminado' | 'abandonado';

export interface Book {
  id: string;
  title: string;
  author: string;
  /** URL de la portada; `null` si no hay y se pinta una de mentira. */
  cover: string | null;
  /** ISBN-13 de la edición, si se escaneó o se escribió. */
  isbn: string | null;
  /** Páginas del libro, si se saben. */
  pages: number | null;
  /** Página por la que vas (o en la que lo dejaste, si lo abandonaste). */
  currentPage: number | null;
  status: Status;
  /** Fechas en ISO. */
  addedAt: string;
  startedAt: string | null;
  endedAt: string | null;
  /** De 1 a 5 estrellas, opcional. */
  rating: number | null;
  notes: string;
  /** Frases subrayadas, en el orden en que se guardaron. */
  quotes: string[];
}

export interface Library {
  version: 1;
  owner: string;
  books: Book[];
  /** Reto de lectura: libros que quieres leer cada año (clave: el año, «2027»). */
  goals: Record<string, number>;
}

export interface Review {
  rating: number | null;
  notes: string;
}
