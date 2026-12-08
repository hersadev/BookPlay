import { daysSince } from '../engine/library';
import type { Status } from '../types';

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

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
