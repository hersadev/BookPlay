/**
 * Apariencia: tema de color, modo claro/oscuro, vista de la estantería, cómo se agrupa y el orden
 * de las secciones del inicio. Es de cada dispositivo (como el brillo del móvil), así que va aparte
 * de la biblioteca y no viaja en las copias.
 *
 * `index.html` aplica el tema antes de pintar nada con un script en línea que lee la misma clave
 * (y, con el tema propio, el CSS ya hecho de THEME_CSS_KEY): si cambia el formato, hay que
 * cambiarlo allí también.
 */
import { useEffect, useState } from 'react';
import type { Grouping } from '../engine/library';
import { cleanHex, paletteCss } from './palette';

export type Theme = 'rosa' | 'lavanda' | 'melocoton' | 'menta' | 'propio';
export type Mode = 'auto' | 'claro' | 'oscuro';
export type ShelfView = 'portadas' | 'lomos';
/** Las secciones del inicio que se pueden ordenar (y esconder, salvo la estantería). */
export type HomeSection = 'lectura' | 'cita' | 'resumen' | 'estanteria';

export interface Look {
  theme: Theme;
  /** El color del tema propio (se guarda aunque se cambie a otro tema, para volver a él). */
  custom: string;
  mode: Mode;
  shelf: ShelfView;
  /** Estantería de corrido o repartida en bibliotecas por saga o por autor. */
  group: Grouping;
  /** Orden de las secciones del inicio, todas. */
  sections: HomeSection[];
  /** Las que no se enseñan. */
  hidden: HomeSection[];
  /**
   * Modo sencillo: solo apuntar libros y sortear el siguiente, sin progreso, cronómetro,
   * estadísticas, logros, deseos ni citas. `null` mientras no se haya elegido (quien ya tenía
   * biblioteca antes de existir la opción ve un aviso para decidirlo una vez).
   */
  simple: boolean | null;
}

export const THEMES: { id: Exclude<Theme, 'propio'>; label: string; swatch: [string, string] }[] = [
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

export const SECTIONS: { id: HomeSection; label: string; hint: string }[] = [
  { id: 'lectura', label: '📖 Lo que lees', hint: 'Tus lecturas, la ruleta y la racha' },
  { id: 'cita', label: '💬 Una cita al azar', hint: 'De las que has guardado en tus libros' },
  { id: 'resumen', label: '📊 Resumen y reto', hint: 'Cuántos tienes, leídos, el reto del año…' },
  { id: 'estanteria', label: '📚 La estantería', hint: 'Siempre se ve' },
];

const SECTION_IDS = SECTIONS.map((s) => s.id);

/** Las secciones del inicio que quedan en el modo sencillo. */
export const SIMPLE_SECTIONS: HomeSection[] = ['lectura', 'estanteria'];

const KEY = 'bookplay:look';
/** El CSS del tema propio ya generado, para que `index.html` lo ponga antes de pintar. */
export const THEME_CSS_KEY = 'bookplay:theme-css';
export const DEFAULT_CUSTOM = '#e0607e';
export const DEFAULT_LOOK: Look = {
  theme: 'rosa',
  custom: DEFAULT_CUSTOM,
  mode: 'auto',
  shelf: 'portadas',
  group: 'ninguno',
  sections: SECTION_IDS,
  hidden: [],
  simple: null,
};

/** Las secciones en el orden guardado; las que falten (de versiones nuevas) van en su sitio de siempre. */
function cleanSections(raw: unknown): HomeSection[] {
  const known = Array.isArray(raw) ? raw.filter((s, i): s is HomeSection => SECTION_IDS.includes(s) && raw.indexOf(s) === i) : [];
  const out = [...known];
  for (const id of SECTION_IDS) {
    if (out.includes(id)) continue;
    // Detrás de la que la precede en el orden de siempre (o al principio).
    const before = SECTION_IDS.slice(0, SECTION_IDS.indexOf(id)).reverse().find((p) => out.includes(p));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, id);
  }
  return out;
}

/** Lee lo guardado y descarta lo que no se entienda. */
export function parseLook(raw: unknown): Look {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const custom = cleanHex(r.custom) ?? DEFAULT_CUSTOM;
  return {
    theme: r.theme === 'propio' || THEMES.some((t) => t.id === r.theme) ? (r.theme as Theme) : DEFAULT_LOOK.theme,
    custom,
    mode: MODES.some((m) => m.id === r.mode) ? (r.mode as Mode) : DEFAULT_LOOK.mode,
    shelf: r.shelf === 'lomos' || r.shelf === 'portadas' ? r.shelf : DEFAULT_LOOK.shelf,
    group: r.group === 'sagas' || r.group === 'autores' || r.group === 'ninguno' ? r.group : DEFAULT_LOOK.group,
    sections: cleanSections(r.sections),
    hidden: Array.isArray(r.hidden) ? SECTION_IDS.filter((id) => id !== 'estanteria' && (r.hidden as unknown[]).includes(id)) : [],
    simple: typeof r.simple === 'boolean' ? r.simple : null,
  };
}

/** Sube (−1) o baja (+1) una sección del inicio. */
export function moveSection(sections: HomeSection[], id: HomeSection, by: -1 | 1): HomeSection[] {
  const i = sections.indexOf(id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= sections.length) return sections;
  const out = [...sections];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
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

/** La hoja de estilo del tema propio (la crea `index.html` si ya estaba puesto). */
function customStyle(): HTMLStyleElement {
  let el = document.getElementById('theme-propio') as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = 'theme-propio';
    document.head.append(el);
  }
  return el;
}

function apply(look: Look, systemDark: boolean) {
  const root = document.documentElement;
  const css = look.theme === 'propio' ? paletteCss(look.custom) : '';
  customStyle().textContent = css;
  try {
    if (css) localStorage.setItem(THEME_CSS_KEY, css);
    else localStorage.removeItem(THEME_CSS_KEY);
  } catch {
    /* da igual si no se recuerda */
  }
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
