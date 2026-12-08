/**
 * Lo que se dice al terminar un libro, según las estrellas que se le ponen.
 * Cuantas más estrellas, más fiesta: más confeti y más estrellas y corazones entre él.
 */

/** Varias frases por puntuación para que no salga siempre la misma (0 = sin puntuar). */
export const CHEERS: Record<0 | 1 | 2 | 3 | 4 | 5, string[]> = {
  0: ['¡Uno más para la estantería!', 'Otra historia que ya llevas contigo.', 'Página final superada. ¡Bien hecho!'],
  1: [
    'No era tu libro… ¡pero lo has terminado! Eso tiene mérito.',
    'Uf. Al menos el siguiente lo tiene fácil para gustarte más.',
    'Terminar uno que no te gusta también es leer. ¡Hecho!',
  ],
  2: ['No ha sido amor, pero tampoco tiempo perdido.', 'Ni fu ni fa… ¡y aun así hasta la última página!', 'Tenía sus cosas. El siguiente, mejor.'],
  3: ['Un buen rato de lectura. ¡A por el siguiente!', 'Entretenido y sin pegas: misión cumplida.', 'Ha estado bien. ¿Qué toca ahora?'],
  4: ['¡Qué buena elección! De los que se recomiendan.', 'Casi redondo. Este se queda en el recuerdo.', '¡Buenísimo! Ya sabes a quién prestárselo.'],
  5: [
    '¡Una joya! De los que se releen.',
    'Cinco estrellas: este libro ya es parte de ti.',
    '¡Imprescindible! Ojalá poder leerlo otra vez por primera vez.',
  ],
};

const level = (rating: number | null): 0 | 1 | 2 | 3 | 4 | 5 =>
  rating !== null && Number.isInteger(rating) && rating >= 1 && rating <= 5 ? (rating as 1 | 2 | 3 | 4 | 5) : 0;

export function cheerFor(rating: number | null, random: () => number = Math.random): string {
  const list = CHEERS[level(rating)];
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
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
