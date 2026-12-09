/**
 * Tema propio: a partir de un solo color sale la paleta entera (las mismas variables que los
 * temas de `src/styles.css`). El color secundario es el mismo tono girado, como en los temas
 * de serie (rosa con lavanda, lavanda con rosa…).
 *
 * Sin DOM: se prueba en scripts/verify.ts.
 */

type Hsl = [h: number, s: number, l: number];

const HEX_RE = /^#[0-9a-f]{6}$/i;

/** «#Ec4899» → «#ec4899»; lo que no sea un color de 6 cifras, `null`. */
export function cleanHex(c: unknown): string | null {
  return typeof c === 'string' && HEX_RE.test(c.trim()) ? c.trim().toLowerCase() : null;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl([r, g, b]: [number, number, number]): Hsl {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb([h, s, l]: Hsl): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)) as [number, number, number];
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const wrapHue = (h: number) => ((h % 360) + 360) % 360;

function hex(c: Hsl): string {
  return `#${hslToRgb([wrapHue(c[0]), clamp(c[1], 0, 1), clamp(c[2], 0, 1)])
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
}

const channels = (c: Hsl) => hslToRgb([wrapHue(c[0]), clamp(c[1], 0, 1), clamp(c[2], 0, 1)]).join(' ');

/** Contraste WCAG entre dos colores en hex. */
export function contrast(a: string, b: string): number {
  const lum = (c: string) => {
    const [r, g, bl] = hexToRgb(c).map((v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

export interface Palette {
  /** Variables que valen también en el modo noche (los acentos). */
  both: Record<string, string>;
  /** Las del modo claro: el modo noche pone sus propias superficies. */
  light: Record<string, string>;
}

/**
 * La paleta de un color. Se respeta su tono, pero la saturación y la luz se acotan para que
 * los botones sigan leyéndose (un gris o un negro también dan un tema usable).
 */
export function paletteFor(color: string): Palette {
  const [h, s0, l0] = rgbToHsl(hexToRgb(cleanHex(color) ?? '#ec4899'));
  const s = clamp(s0, 0.35, 0.92);
  const l = clamp(l0, 0.42, 0.66);
  // El secundario, 70° hacia atrás (del rosa sale el lavanda).
  const h2 = h - 70;
  const sec: Hsl = [h2, 0.85, 0.74];

  // El texto con acento tiene que leerse sobre blanco: se oscurece hasta llegar a 4,5:1.
  let textL = Math.min(l, 0.5);
  while (contrast(hex([h, s, textL]), '#ffffff') < 4.5 && textL > 0.2) textL -= 0.02;

  const both: Record<string, string> = {
    '--accent': hex([h, s, l]),
    '--accent-2': hex([h, s, l + 0.1]),
    '--accent-deep': hex([h, s, l - 0.07]),
    '--accent-rgb': channels([h, s, l]),
    '--accent-2-rgb': channels([h, s, l + 0.1]),
    '--second': hex(sec),
    '--second-mid': hex([h2, 0.8, 0.64]),
    '--second-strong': hex([h2, 0.75, 0.55]),
    '--second-rgb': channels([h2, 0.75, 0.48]),
    '--brand-end': hex([h2, 0.8, 0.6]),
  };
  const light: Record<string, string> = {
    '--bg': hex([h, 0.75, 0.97]),
    '--bg-2': hex([h, 0.75, 0.93]),
    '--card-soft': hex([h, 1, 0.995]),
    '--card-hover': hex([h, 1, 0.985]),
    '--ink': hex([h, 0.35, 0.22]),
    '--ink-soft': hex([h, 0.2, 0.46]),
    '--line': hex([h, 0.7, 0.88]),
    '--accent-soft': hex([h, s * 0.9, 0.87]),
    '--accent-ink': hex([h, s, Math.min(textL, 0.36)]),
    '--accent-text': hex([h, s, textL]),
    '--second-soft': hex([h2, 0.9, 0.95]),
    '--second-ink': hex([h2, 0.65, 0.4]),
    '--second-line': hex([h2, 0.85, 0.9]),
    '--second-bg': hex([h2, 1, 0.985]),
    '--plum': hex([h, 0.4, 0.34]),
    '--plum-deep': hex([h, 0.42, 0.3]),
    '--plank-light': hex([h, 0.6, 0.87]),
    '--plank': hex([h, 0.55, 0.79]),
    '--plank-dark': hex([h, 0.45, 0.68]),
    '--plank-rgb': channels([h, 0.45, 0.35]),
    '--glow-1': hex([h, s * 0.9, 0.87]),
    '--glow-2': hex([h2, 0.85, 0.9]),
    '--hero-reading': `linear-gradient(120deg, #fff 0%, ${hex([h, 1, 0.97])} 45%, ${hex([h2, 1, 0.96])} 100%)`,
    '--hero-draw': `linear-gradient(120deg, ${hex([h, s * 0.9, 0.87])} 0%, ${hex([h - 35, 0.85, 0.9])} 50%, ${hex([h2, 0.85, 0.9])} 100%)`,
    '--goal-bg': `linear-gradient(120deg, ${hex([h, 1, 0.97])}, ${hex([h2, 1, 0.96])})`,
    '--backdrop': `rgb(${channels([h, 0.35, 0.22])} / 0.35)`,
    '--star-off': hex([h, 0.4, 0.87]),
    '--shadow-rgb': channels([h, 0.5, 0.5]),
    '--shadow-deep-rgb': channels([h, 0.5, 0.25]),
  };
  return { both, light };
}

/**
 * El CSS del tema propio. Los acentos valen con y sin modo noche; el resto solo en claro
 * (con más especificidad que `[data-mode='dark']`, pero sin aplicarse cuando está puesto).
 */
export function paletteCss(color: string): string {
  const { both, light } = paletteFor(color);
  const block = (vars: Record<string, string>) =>
    Object.entries(vars)
      .map(([k, v]) => `${k}:${v};`)
      .join('');
  return `:root[data-theme='propio']{${block(both)}}:root[data-theme='propio']:not([data-mode='dark']){${block(light)}}`;
}
