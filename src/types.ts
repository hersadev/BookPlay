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
  pages: number | null;
  status: Status;
  /** Fechas en ISO. */
  addedAt: string;
  startedAt: string | null;
  endedAt: string | null;
  /** De 1 a 5 estrellas, opcional. */
  rating: number | null;
  notes: string;
}

export interface Library {
  version: 1;
  owner: string;
  books: Book[];
}

export interface Review {
  rating: number | null;
  notes: string;
}
