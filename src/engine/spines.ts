/**
 * Medidas de los lomos para la vista de estantería «de canto». Sin React, para probarlas en verify.
 *
 * El grosor sale de las páginas (un libro gordo tiene el lomo ancho); sin páginas, de un valor
 * fijo por título para que cada libro tenga siempre el mismo. La altura varía un poco, como en
 * una estantería de verdad.
 */

export const SPINE_MIN = 22;
export const SPINE_MAX = 56;

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export interface SpineSize {
  /** Ancho en píxeles. */
  width: number;
  /** Alto, de 0.8 a 1 (fracción del hueco de la balda). */
  height: number;
}

export function spineSize(item: { id: string; title: string; pages?: number | null }): SpineSize {
  const h = hash(`${item.title}·${item.id}`);
  const width = item.pages ? Math.round(16 + item.pages / 22) : 24 + (h % 13);
  return {
    width: Math.min(SPINE_MAX, Math.max(SPINE_MIN, width)),
    height: 0.8 + ((h >> 4) % 21) / 100,
  };
}

/**
 * Reparte los lomos en baldas sin pasarse del ancho: devuelve los índices de cada balda.
 * Un lomo más ancho que la balda va solo en la suya (no se pierde ninguno).
 */
export function packRows(widths: number[], maxWidth: number, gap: number): number[][] {
  const rows: number[][] = [];
  let row: number[] = [];
  let used = 0;
  widths.forEach((w, i) => {
    const next = row.length ? used + gap + w : w;
    if (row.length && next > maxWidth) {
      rows.push(row);
      row = [i];
      used = w;
    } else {
      row.push(i);
      used = next;
    }
  });
  if (row.length) rows.push(row);
  return rows;
}
