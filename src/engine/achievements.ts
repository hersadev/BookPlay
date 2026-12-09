import { fold, genreOf, streak } from './library';
import type { Library } from '../types';

/**
 * Logros: cada familia (horas, libros leídos, páginas…) tiene varios escalones y se mide con
 * lo que ya hay en la biblioteca, así que no se guarda nada aparte: si borras un libro, el
 * logro que dependía de él vuelve a quedar por conseguir.
 */
interface Family {
  id: string;
  icon: string;
  title: string;
  /** De qué va la familia, en una línea. */
  hint: string;
  /** Escalones, de menor a mayor. */
  tiers: number[];
  /** Lo que llevas, en la misma unidad que los escalones. */
  measure: (lib: Library, now: Date) => number;
  /** «10 libros leídos». */
  text: (n: number) => string;
}

const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const count = (one: string, many: string) => (n: number) => `${fmt(n)} ${n === 1 ? one : many}`;

const finished = (lib: Library) => lib.books.filter((b) => b.status === 'terminado');
const distinct = (names: (string | null)[]) => new Set(names.map((n) => (n ? fold(n) : '')).filter(Boolean)).size;
const yearOf = (iso: string | null) => (iso ? new Date(iso).getFullYear() : null);

/** Un tocho, a partir de estas páginas. */
export const LONG_BOOK = 500;

const FAMILIES: Family[] = [
  {
    id: 'leidos',
    icon: '📚',
    title: 'Libros leídos',
    hint: 'Los que has terminado.',
    tiers: [1, 5, 10, 25, 50, 100, 250],
    measure: (lib) => finished(lib).length,
    text: count('libro leído', 'libros leídos'),
  },
  {
    id: 'horas',
    icon: '⏱️',
    title: 'Horas de lectura',
    hint: 'El tiempo apuntado con el cronómetro.',
    tiers: [1, 5, 10, 25, 50, 100, 250, 500],
    measure: (lib) => Math.floor(lib.log.reduce((n, e) => n + (e.seconds ?? 0), 0) / 360) / 10,
    text: count('hora leída', 'horas leídas'),
  },
  {
    id: 'paginas',
    icon: '📄',
    title: 'Páginas',
    hint: 'Las de los libros terminados y lo que leíste de los abandonados.',
    tiers: [100, 1000, 5000, 10000, 25000, 50000, 100000],
    measure: (lib) =>
      lib.books.reduce((n, b) => n + (b.status === 'terminado' ? (b.pages ?? 0) : b.status === 'abandonado' ? (b.currentPage ?? 0) : 0), 0),
    text: count('página leída', 'páginas leídas'),
  },
  {
    id: 'anadidos',
    icon: '🗂️',
    title: 'Libros añadidos',
    hint: 'Todos los de tu estantería, leídos o no.',
    tiers: [1, 10, 25, 50, 100, 250, 500],
    measure: (lib) => lib.books.length,
    text: count('libro añadido', 'libros añadidos'),
  },
  {
    id: 'racha',
    icon: '🔥',
    title: 'Rachas',
    hint: 'Tu racha más larga de días seguidos leyendo.',
    tiers: [3, 7, 14, 30, 60, 100, 365],
    measure: (lib, now) => streak(lib, now).best,
    text: (n) => `Racha de ${fmt(n)} ${n === 1 ? 'día' : 'días'}`,
  },
  {
    id: 'dias',
    icon: '📅',
    title: 'Días de lectura',
    hint: 'Días con páginas apuntadas o con cronómetro.',
    tiers: [1, 10, 30, 100, 200, 365, 1000],
    measure: (lib) => new Set(lib.log.map((e) => e.date)).size,
    text: count('día de lectura', 'días de lectura'),
  },
  {
    id: 'retos',
    icon: '🎯',
    title: 'Retos anuales',
    hint: 'Años en los que cumpliste tu reto de lectura.',
    tiers: [1, 2, 3, 5, 10],
    measure: (lib) =>
      Object.entries(lib.goals).filter(([year, goal]) => goal > 0 && finished(lib).filter((b) => yearOf(b.endedAt) === Number(year)).length >= goal).length,
    text: count('reto cumplido', 'retos cumplidos'),
  },
  {
    id: 'tochos',
    icon: '🧱',
    title: 'Tochos',
    hint: `Libros de ${LONG_BOOK} páginas o más terminados.`,
    tiers: [1, 5, 10, 25],
    measure: (lib) => finished(lib).filter((b) => (b.pages ?? 0) >= LONG_BOOK).length,
    text: count('tocho terminado', 'tochos terminados'),
  },
  {
    id: 'autores',
    icon: '✍️',
    title: 'Autores',
    hint: 'Autores distintos de los libros que has terminado.',
    tiers: [5, 10, 25, 50, 100],
    measure: (lib) => distinct(finished(lib).map((b) => b.author)),
    text: count('autor distinto', 'autores distintos'),
  },
  {
    id: 'generos',
    icon: '🧭',
    title: 'Géneros',
    hint: 'Géneros distintos de los libros que has terminado.',
    tiers: [3, 5, 10, 15],
    measure: (lib) => distinct(finished(lib).map(genreOf)),
    text: count('género distinto', 'géneros distintos'),
  },
  {
    id: 'ruleta',
    icon: '🎡',
    title: 'La ruleta manda',
    hint: 'Libros que te tocaron en la ruleta y terminaste.',
    tiers: [1, 5, 10, 25, 50],
    measure: (lib) => finished(lib).filter((b) => b.via === 'ruleta').length,
    text: count('libro de la ruleta', 'libros de la ruleta'),
  },
  {
    id: 'resenas',
    icon: '⭐',
    title: 'Puntuaciones',
    hint: 'Libros terminados a los que has puesto estrellas.',
    tiers: [1, 10, 25, 50, 100],
    measure: (lib) => finished(lib).filter((b) => b.rating).length,
    text: count('libro puntuado', 'libros puntuados'),
  },
  {
    id: 'citas',
    icon: '💬',
    title: 'Citas',
    hint: 'Frases subrayadas que has guardado.',
    tiers: [1, 10, 25, 50, 100],
    measure: (lib) => lib.books.reduce((n, b) => n + b.quotes.length, 0),
    text: count('cita guardada', 'citas guardadas'),
  },
];

export interface Tier {
  at: number;
  text: string;
  done: boolean;
}

export interface Achievement {
  id: string;
  icon: string;
  title: string;
  hint: string;
  /** Lo que llevas («12 libros leídos»). */
  value: number;
  valueText: string;
  tiers: Tier[];
  /** Escalones conseguidos. */
  level: number;
  /** El siguiente escalón, o `null` si ya los tienes todos. */
  next: Tier | null;
  /** Cuánto llevas del escalón anterior al siguiente, de 0 a 1 (1 si están todos). */
  progress: number;
}

export function achievements(lib: Library, now = new Date()): Achievement[] {
  return FAMILIES.map((f) => {
    const value = f.measure(lib, now);
    const tiers = f.tiers.map((at) => ({ at, text: f.text(at), done: value >= at }));
    const level = tiers.filter((t) => t.done).length;
    const next = tiers[level] ?? null;
    const from = level ? tiers[level - 1].at : 0;
    const progress = next ? Math.min(1, Math.max(0, (value - from) / (next.at - from))) : 1;
    return { id: f.id, icon: f.icon, title: f.title, hint: f.hint, value, valueText: f.text(value), tiers, level, next, progress };
  });
}

export interface Unlock {
  /** «leidos:10», para comparar antes y después. */
  key: string;
  icon: string;
  text: string;
}

/** Todos los logros conseguidos. */
export function unlocked(lib: Library, now = new Date()): Unlock[] {
  return achievements(lib, now).flatMap((a) => a.tiers.filter((t) => t.done).map((t) => ({ key: `${a.id}:${t.at}`, icon: a.icon, text: t.text })));
}

/** Los logros que se consiguen al pasar de una biblioteca a otra, del más importante de cada familia. */
export function newUnlocks(before: Library, after: Library, now = new Date()): Unlock[] {
  const had = new Set(unlocked(before, now).map((u) => u.key));
  const fresh = unlocked(after, now).filter((u) => !had.has(u.key));
  // De cada familia, solo el escalón más alto: si importas 30 libros no salen 1, 5, 10 y 25.
  const top = new Map<string, Unlock>();
  for (const u of fresh) top.set(u.key.split(':')[0], u);
  return [...top.values()];
}
