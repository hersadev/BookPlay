/**
 * Recorte con perspectiva para las fotos de portada: las cuatro esquinas que marca el
 * lector sobre la foto se estiran a un rectángulo, así una portada hecha un poco de lado
 * o torcida sale derecha. Funciones puras (sin DOM) para poder comprobarlas en verify.
 */

export interface Point {
  x: number;
  y: number;
}

/** Esquinas en orden: arriba-izquierda, arriba-derecha, abajo-derecha, abajo-izquierda. */
export type Quad = [Point, Point, Point, Point];

/** Coeficientes de la transformación que lleva el cuadrado unidad (u, v) al cuadrilátero. */
export interface Homography {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  g: number;
  h: number;
}

/** Transformación del cuadrado unidad al cuadrilátero (método de Heckbert). */
export function squareToQuad([p0, p1, p2, p3]: Quad): Homography {
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const dy3 = p0.y - p1.y + p2.y - p3.y;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    // Paralelogramo: basta una transformación afín.
    return { a: p1.x - p0.x, b: p2.x - p1.x, c: p0.x, d: p1.y - p0.y, e: p2.y - p1.y, f: p0.y, g: 0, h: 0 };
  }
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const h = (dx1 * dy3 - dx3 * dy1) / den;
  return {
    a: p1.x - p0.x + g * p1.x,
    b: p3.x - p0.x + h * p3.x,
    c: p0.x,
    d: p1.y - p0.y + g * p1.y,
    e: p3.y - p0.y + h * p3.y,
    f: p0.y,
    g,
    h,
  };
}

/** Punto del cuadrilátero que corresponde a (u, v) del cuadrado unidad. */
export function mapPoint(m: Homography, u: number, v: number): Point {
  const w = m.g * u + m.h * v + 1;
  return { x: (m.a * u + m.b * v + m.c) / w, y: (m.d * u + m.e * v + m.f) / w };
}

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

/** Ancho y alto medios del cuadrilátero, en píxeles de la foto. */
export function quadSize([p0, p1, p2, p3]: Quad): { width: number; height: number } {
  return { width: (dist(p0, p1) + dist(p3, p2)) / 2, height: (dist(p0, p3) + dist(p1, p2)) / 2 };
}

/**
 * Si las esquinas forman un cuadrilátero convexo en el orden de las agujas del reloj
 * (con la y hacia abajo, como en la pantalla). Evita recortes cruzados o del revés.
 */
export function isConvex(q: Quad): boolean {
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const c = q[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross <= 0) return false;
  }
  return true;
}

/**
 * Recorte de partida: el mayor rectángulo con la forma de la portada (ancho/alto = `ratio`)
 * centrado en la foto, un poco metido hacia dentro para que las esquinas se puedan coger.
 */
export function defaultQuad(width: number, height: number, ratio: number, inset = 0.06): Quad {
  let w = width;
  let h = w / ratio;
  if (h > height) {
    h = height;
    w = h * ratio;
  }
  w *= 1 - inset * 2;
  h *= 1 - inset * 2;
  const x0 = (width - w) / 2;
  const y0 = (height - h) / 2;
  return [
    { x: x0, y: y0 },
    { x: x0 + w, y: y0 },
    { x: x0 + w, y: y0 + h },
    { x: x0, y: y0 + h },
  ];
}

/** Gira el recorte 90° a la derecha junto con la foto (de ancho `width`). */
export function rotateQuad(q: Quad, height: number): Quad {
  // Un punto (x, y) de la foto pasa a (alto − y, x); la esquina de arriba-izquierda es ahora la de abajo-izquierda.
  const r = q.map((p) => ({ x: height - p.y, y: p.x })) as Quad;
  return [r[3], r[0], r[1], r[2]];
}

/** Lleva cada esquina dentro de la foto. */
export function clampQuad(q: Quad, width: number, height: number): Quad {
  return q.map((p) => ({ x: Math.min(width, Math.max(0, p.x)), y: Math.min(height, Math.max(0, p.y)) })) as Quad;
}

export interface Pixels {
  width: number;
  height: number;
  /** RGBA, cuatro bytes por píxel, fila a fila (como ImageData). */
  data: Uint8ClampedArray;
}

/**
 * Endereza el cuadrilátero `q` de la foto en un rectángulo de `outW` × `outH` píxeles.
 * Cada píxel de salida promedia varias muestras bilineales cuando la foto es mucho más
 * grande que el resultado, para que la letra pequeña de la portada no salga con dientes.
 */
export function warpQuad(src: Pixels, q: Quad, outW: number, outH: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(outW * outH * 4);
  const m = squareToQuad(q);
  const size = quadSize(q);
  const ss = Math.min(3, Math.max(1, Math.ceil(Math.max(size.width / outW, size.height / outH))));
  const n = ss * ss;
  const { width: sw, height: sh, data } = src;
  const maxX = sw - 1;
  const maxY = sh - 1;
  const acc = [0, 0, 0, 0];

  for (let j = 0; j < outH; j++) {
    for (let i = 0; i < outW; i++) {
      acc[0] = acc[1] = acc[2] = acc[3] = 0;
      for (let sj = 0; sj < ss; sj++) {
        const v = (j + (sj + 0.5) / ss) / outH;
        for (let si = 0; si < ss; si++) {
          const u = (i + (si + 0.5) / ss) / outW;
          const w = m.g * u + m.h * v + 1;
          // Centro de píxel: el píxel (0, 0) de la foto cubre de 0 a 1.
          let x = (m.a * u + m.b * v + m.c) / w - 0.5;
          let y = (m.d * u + m.e * v + m.f) / w - 0.5;
          x = x < 0 ? 0 : x > maxX ? maxX : x;
          y = y < 0 ? 0 : y > maxY ? maxY : y;
          const x0 = Math.floor(x);
          const y0 = Math.floor(y);
          const x1 = x0 < maxX ? x0 + 1 : x0;
          const y1 = y0 < maxY ? y0 + 1 : y0;
          const fx = x - x0;
          const fy = y - y0;
          const i00 = (y0 * sw + x0) * 4;
          const i10 = (y0 * sw + x1) * 4;
          const i01 = (y1 * sw + x0) * 4;
          const i11 = (y1 * sw + x1) * 4;
          for (let c = 0; c < 4; c++) {
            const top = data[i00 + c] + (data[i10 + c] - data[i00 + c]) * fx;
            const bottom = data[i01 + c] + (data[i11 + c] - data[i01 + c]) * fx;
            acc[c] += top + (bottom - top) * fy;
          }
        }
      }
      const o = (j * outW + i) * 4;
      out[o] = acc[0] / n;
      out[o + 1] = acc[1] / n;
      out[o + 2] = acc[2] / n;
      out[o + 3] = acc[3] / n;
    }
  }
  return out;
}
