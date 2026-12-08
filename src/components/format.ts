import { daysSince } from '../engine/library';
import type { Series, Status } from '../types';

const dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

export const formatDate = (iso: string | null) => (iso ? dateFmt.format(new Date(iso)) : '');

export const STATUS_LABEL: Record<Status, string> = {
  pendiente: 'Por leer',
  leyendo: 'Leyendo',
  terminado: 'Leído',
  abandonado: 'Abandonado',
};

export function readingFor(iso: string | null): string {
  if (!iso) return '';
  const d = daysSince(iso);
  if (d === 0) return 'Empezado hoy';
  if (d === 1) return 'Empezado ayer';
  return `Desde hace ${d} días`;
}

/** Número de tomo a la española: «2», «1,5». */
export const formatTomo = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

/** «Mistborn, 2» o solo «Mistborn» si no se sabe el tomo. */
export function seriesLabel(series: Series | null): string {
  if (!series) return '';
  return series.number === null ? series.name : `${series.name}, ${formatTomo(series.number)}`;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Cuánto lleva prestado un libro: «hoy», «hace 5 días», «hace 2 meses»… */
export function lentFor(iso: string): string {
  const d = daysSince(iso);
  if (d === 0) return 'desde hoy';
  if (d === 1) return 'desde ayer';
  if (d < 60) return `hace ${d} días`;
  const months = Math.floor(d / 30);
  return months < 24 ? `hace ${months} meses` : `hace ${Math.floor(d / 365)} años`;
}

/** A partir de este tiempo fuera, el aviso de préstamo se pone más llamativo. */
export const LONG_LOAN_DAYS = 30;

/** Fecha de hoy como la quiere un <input type="date"> (en hora local). */
export function todayInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** El valor de un <input type="date"> a mediodía local, para no cambiar de día por la zona horaria. */
export function fromDateInput(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}
