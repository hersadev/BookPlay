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
  /** Año de publicación, si se sabe. */
  year: number | null;
  /** De qué va, en texto plano (puede venir de Open Library o escribirse a mano). */
  synopsis: string;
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
  /** Etiquetas propias («Fantasía», «Regalos»…), con la grafía de la primera vez que se usó. */
  tags: string[];
  /** Si está prestado: a quién y desde cuándo. Un libro prestado no entra en el sorteo. */
  loan: Loan | null;
  /** Saga a la que pertenece, si es parte de una. */
  series: Series | null;
  /** Género («Fantasía», «Novela negra»…), con la grafía de la primera vez que se usó. */
  genre: string | null;
  /** Cómo se empezó la última lectura: con la ruleta o elegido a mano. `null` si nunca se empezó. */
  via: Via | null;
}

/** De dónde sale una lectura: la ruleta (solo una a la vez) o elegida por ti (las que quieras). */
export type Via = 'ruleta' | 'elegido';

export interface Series {
  /** Nombre de la saga, con la grafía de la primera vez que se usó. */
  name: string;
  /** Tomo (0 para precuelas, 1,5 para relatos intermedios); `null` si no se sabe. */
  number: number | null;
}

export interface Loan {
  to: string;
  /** Fecha en ISO. */
  since: string;
}

/** Un libro que todavía no se tiene: no está en la estantería ni entra en el sorteo. */
export interface Wish {
  id: string;
  title: string;
  author: string;
  cover: string | null;
  isbn: string | null;
  pages: number | null;
  year: number | null;
  synopsis: string;
  addedAt: string;
  /** Dónde lo viste, quién te lo recomendó, cuánto cuesta… */
  notes: string;
}

/** Cómo quiere que se le hable: «lectora», «lector» o sin marcar género. */
export type Trato = 'femenino' | 'masculino' | 'neutro';

export interface Library {
  version: 1;
  owner: string;
  /** `null` mientras no se haya preguntado (bibliotecas de antes de existir la opción). */
  trato: Trato | null;
  books: Book[];
  /** Reto de lectura: libros que quieres leer cada año (clave: el año, «2027»). */
  goals: Record<string, number>;
  wishes: Wish[];
  /** Diario de lectura: lo que se avanzó cada día, de lo más antiguo a lo más reciente. */
  log: ReadingDay[];
  /** Cronómetro en marcha, si lo hay: solo uno a la vez. */
  timer: Timer | null;
}

/** El cronómetro de lectura de un libro, desde que se le dio al play. */
export interface Timer {
  bookId: string;
  /** Fecha en ISO. */
  since: string;
}

/**
 * Lo leído de un libro en un día: páginas y tiempo con el cronómetro. Con esto se cuentan las
 * rachas, las páginas y horas de cada mes y el calendario de lecturas.
 */
export interface ReadingDay {
  /** Día en hora local, «2026-12-09». */
  date: string;
  bookId: string;
  /** Puede ser 0 si ese día solo se usó el cronómetro. */
  pages: number;
  /** Segundos con el cronómetro en marcha; no se guarda si es 0. */
  seconds?: number;
}

export interface Review {
  rating: number | null;
  notes: string;
}
