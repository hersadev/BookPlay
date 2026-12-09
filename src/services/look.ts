/**
 * Apariencia: tema de color, modo claro/oscuro, vista de la estantería y cómo se agrupa. Es de cada
 * dispositivo (como el brillo del móvil), así que va aparte de la biblioteca y no viaja en las copias.
 *
 * `index.html` aplica el tema antes de pintar nada con un script en línea que lee la misma clave:
 * si cambia el formato, hay que cambiarlo allí también.
 */
import { useEffect, useState } from 'react';
import type { Grouping } from '../engine/library';

export type Theme = 'rosa' | 'lavanda' | 'melocoton' | 'menta';
export type Mode = 'auto' | 'claro' | 'oscuro';
export type ShelfView = 'portadas' | 'lomos';

export interface Look {
  theme: Theme;
  mode: Mode;
  shelf: ShelfView;
  /** Estantería de corrido o repartida en bibliotecas por saga o por autor. */
  group: Grouping;
}

export const THEMES: { id: Theme; label: string; swatch: [string, string] }[] = [
  { id: 'rosa', label: 'Rosa', swatch: ['#f472b6', '#a78bfa'] },
  { id: 'lavanda', label: 'Lavanda', swatch: ['#a78bfa', '#f472b6'] },
  { id: 'melocoton', label: 'Melocotón', swatch: ['#fb9a7c', '#f472b6'] },
  { id: 'menta', label: 'Verde menta', swatch: ['#4fd1a5', '#a78bfa'] },
];

export const MODES: { id: Mode; label: string }[] = [
  { id: 'claro', label: '☀️ Claro' },
  { id: 'oscuro', label: '🌙 Noche' },
  { id: 'auto', label: '🌓 Como el móvil' },
];

const KEY = 'bookplay:look';
export const DEFAULT_LOOK: Look = { theme: 'rosa', mode: 'auto', shelf: 'portadas', group: 'ninguno' };

/** Lee lo guardado y descarta lo que no se entienda. */
export function parseLook(raw: unknown): Look {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    theme: THEMES.some((t) => t.id === r.theme) ? (r.theme as Theme) : DEFAULT_LOOK.theme,
    mode: MODES.some((m) => m.id === r.mode) ? (r.mode as Mode) : DEFAULT_LOOK.mode,
    shelf: r.shelf === 'lomos' || r.shelf === 'portadas' ? r.shelf : DEFAULT_LOOK.shelf,
    group: r.group === 'sagas' || r.group === 'autores' || r.group === 'ninguno' ? r.group : DEFAULT_LOOK.group,
  };
}

function loadLook(): Look {
  try {
    return parseLook(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return DEFAULT_LOOK;
  }
}

const darkQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);

export const isDark = (mode: Mode, systemDark: boolean) => mode === 'oscuro' || (mode === 'auto' && systemDark);

function apply(look: Look, systemDark: boolean) {
  const root = document.documentElement;
  if (look.theme === 'rosa') delete root.dataset.theme;
  else root.dataset.theme = look.theme;
  if (isDark(look.mode, systemDark)) root.dataset.mode = 'dark';
  else delete root.dataset.mode;
  // La barra del sistema (Android, Safari) toma el color del fondo.
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
}

/** La apariencia guardada, aplicada al documento y al día con el modo del sistema. */
export function useLook() {
  const [look, setLook] = useState(loadLook);
  const [systemDark, setSystemDark] = useState(() => darkQuery()?.matches ?? false);

  useEffect(() => {
    const q = darkQuery();
    if (!q) return;
    const on = () => setSystemDark(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    apply(look, systemDark);
    try {
      localStorage.setItem(KEY, JSON.stringify(look));
    } catch {
      /* da igual si no se recuerda */
    }
  }, [look, systemDark]);

  const update = (patch: Partial<Look>) => setLook((l) => ({ ...l, ...patch }));
  return { look, dark: isDark(look.mode, systemDark), update };
}
