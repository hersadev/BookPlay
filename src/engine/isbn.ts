/**
 * ISBN: validación y normalización. Todo se guarda como ISBN-13 (solo dígitos).
 * El código de barras de un libro es un EAN-13 que empieza por 978 o 979.
 */

const digitsOf = (s: string) => s.replace(/[\s-]/g, '').toUpperCase();

export function isValidIsbn13(d: string): boolean {
  if (!/^97[89]\d{10}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(d[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === Number(d[12]);
}

export function isValidIsbn10(d: string): boolean {
  if (!/^\d{9}[\dX]$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (d[i] === 'X' ? 10 : Number(d[i])) * (10 - i);
  return sum % 11 === 0;
}

export function isbn10to13(d: string): string {
  const core = `978${d.slice(0, 9)}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 ? 3 : 1);
  return core + ((10 - (sum % 10)) % 10);
}

/** Devuelve el ISBN-13 si el texto es un ISBN válido (10 o 13, con o sin guiones); si no, null. */
export function normalizeIsbn(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const d = digitsOf(raw);
  if (isValidIsbn13(d)) return d;
  if (isValidIsbn10(d)) return isbn10to13(d);
  return null;
}

/** ¿Parece que han escrito un ISBN (solo números, guiones y espacios, 10 o 13 cifras)? */
export function looksLikeIsbn(raw: string): boolean {
  const d = digitsOf(raw);
  return /^[\d\s-]+X?$/i.test(raw.trim()) && (d.length === 10 || d.length === 13);
}

/** 978-84-08-17645-9 → «978-8408176459»: separa el prefijo para que se lea mejor. */
export const formatIsbn = (isbn: string) => (isbn.length === 13 ? `${isbn.slice(0, 3)}-${isbn.slice(3)}` : isbn);
