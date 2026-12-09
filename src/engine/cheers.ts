/**
 * Lo que se dice al terminar un libro, según las estrellas que se le ponen.
 * Cuantas más estrellas, más fiesta: más confeti y más estrellas y corazones entre él.
 */
import type { Trato } from '../types';

/** Una frase igual para todo el mundo, o con una forma para cada trato. */
export type Cheer = string | Record<Trato, string>;

/** Varias frases por puntuación para que no salga siempre la misma (0 = sin puntuar). */
export const CHEERS: Record<0 | 1 | 2 | 3 | 4 | 5, Cheer[]> = {
  0: [
    '¡Uno más para la estantería!',
    'Otra historia que ya llevas contigo.',
    'Página final superada. ¡Bien hecho!',
    {
      femenino: 'Eres toda una lectora: ¡a por el siguiente!',
      masculino: 'Eres todo un lector: ¡a por el siguiente!',
      neutro: 'Lo tuyo con los libros no tiene freno: ¡a por el siguiente!',
    },
  ],
  1: [
    'No era tu libro… ¡pero lo has terminado! Eso tiene mérito.',
    'Uf. Al menos el siguiente lo tiene fácil para gustarte más.',
    'Terminar uno que no te gusta también es leer. ¡Hecho!',
    {
      femenino: 'Ni el peor libro puede contigo, campeona.',
      masculino: 'Ni el peor libro puede contigo, campeón.',
      neutro: 'Ni el peor libro puede contigo.',
    },
  ],
  2: [
    'No ha sido amor, pero tampoco tiempo perdido.',
    'Ni fu ni fa… ¡y aun así hasta la última página!',
    'Tenía sus cosas. El siguiente, mejor.',
    {
      femenino: 'Cumplidora hasta la última página. ¡Así se hace!',
      masculino: 'Cumplidor hasta la última página. ¡Así se hace!',
      neutro: 'Hasta la última página, sin rendirte. ¡Así se hace!',
    },
  ],
  3: [
    'Un buen rato de lectura. ¡A por el siguiente!',
    'Entretenido y sin pegas: misión cumplida.',
    'Ha estado bien. ¿Qué toca ahora?',
    {
      femenino: 'Lectora constante, lectora feliz. ¡Bien hecho!',
      masculino: 'Lector constante, lector feliz. ¡Bien hecho!',
      neutro: 'Leer con constancia da gusto. ¡Bien hecho!',
    },
  ],
  4: [
    '¡Qué buena elección! De los que se recomiendan.',
    'Casi redondo. Este se queda en el recuerdo.',
    '¡Buenísimo! Ya sabes a quién prestárselo.',
    {
      femenino: 'Tienes buen ojo, lectora: este ha sido un acierto.',
      masculino: 'Tienes buen ojo, lector: este ha sido un acierto.',
      neutro: 'Tienes buen ojo: este ha sido un acierto.',
    },
  ],
  5: [
    '¡Una joya! De los que se releen.',
    'Cinco estrellas: este libro ya es parte de ti.',
    '¡Imprescindible! Ojalá poder leerlo otra vez por primera vez.',
    {
      femenino: '¡Qué afortunada! Libros así no se encuentran todos los días.',
      masculino: '¡Qué afortunado! Libros así no se encuentran todos los días.',
      neutro: '¡Qué suerte! Libros así no se encuentran todos los días.',
    },
  ],
};

/** El texto de una frase para ese trato; sin trato elegido, la forma neutra. */
export function say(cheer: Cheer, trato: Trato | null): string {
  return typeof cheer === 'string' ? cheer : cheer[trato ?? 'neutro'];
}

const level = (rating: number | null): 0 | 1 | 2 | 3 | 4 | 5 =>
  rating !== null && Number.isInteger(rating) && rating >= 1 && rating <= 5 ? (rating as 1 | 2 | 3 | 4 | 5) : 0;

export function cheerFor(rating: number | null, trato: Trato | null = null, random: () => number = Math.random): string {
  const list = CHEERS[level(rating)];
  return say(list[Math.min(list.length - 1, Math.floor(random() * list.length))], trato);
}

export interface PartySize {
  /** Trozos de confeti en total. */
  pieces: number;
  /** Parte (0–1) que son estrellas y corazones en vez de papelitos. */
  fancy: number;
  /** Si después de los cañones cae además una lluvia desde arriba. */
  rain: boolean;
}

/** Cuánta fiesta toca: sin puntuar cuenta como un libro normal, de tres estrellas. */
export function partySize(rating: number | null): PartySize {
  const n = level(rating) || 3;
  return { pieces: 110 + n * 40, fancy: [0, 0.04, 0.08, 0.14, 0.22, 0.32][n], rain: n >= 4 };
}
