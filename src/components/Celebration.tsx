import { useEffect, useRef, useState } from 'react';
import { cheerFor, partySize, type PartySize } from '../engine/cheers';
import { Cover } from './Cover';
import { formatDuration } from './format';
import { Stars } from './Stars';
import type { Trato } from '../types';

interface Props {
  title: string;
  author: string;
  cover: string | null;
  rating: number | null;
  /** Para la frase: «campeona», «campeón» o sin género. */
  trato: Trato | null;
  /** Qué toca ahora: girar la ruleta, seguir con otra lectura… */
  next: string;
  /** Segundos que se leyó con el cronómetro, si se usó. */
  time?: number;
  onDone: () => void;
}

/** Cuánto se queda la tarjeta si no se toca. */
const SHOW_MS = 6000;

/**
 * Fiesta al terminar un libro: confeti con los colores del tema (cañones desde las esquinas,
 * un estallido detrás de la tarjeta y, con 4 o 5 estrellas, lluvia desde arriba) y una tarjeta
 * con el libro, sus estrellas y una frase. No tapa la app: se puede seguir tocando por debajo.
 */
export function Celebration({ title, author, cover, rating, trato, next, time, onDone }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [cheer] = useState(() => cheerFor(rating, trato));
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const t = setTimeout(() => done.current(), SHOW_MS);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && done.current();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    return launch(el, partySize(rating));
  }, [rating]);

  return (
    <div className="party">
      <canvas ref={canvas} className="party-canvas" aria-hidden="true" />
      <div className={`party-card party-card--${rating ?? 0}`} role="status" onClick={() => done.current()} title="Toca para cerrar">
        <div className="party-cover">
          <Cover title={title} author={author} cover={cover} className="cover--sm" />
        </div>
        <p className="party-kicker">¡Libro terminado!</p>
        <p className="party-title">{title}</p>
        {rating !== null && <Stars value={rating} size="lg" />}
        <p className="party-cheer">{cheer}</p>
        {time ? <p className="party-next">⏱ Lo has leído en {formatDuration(time)}</p> : null}
        <p className="party-next">{next}</p>
      </div>
    </div>
  );
}

/* ---------- Confeti ---------- */

type Shape = 'paper' | 'ribbon' | 'dot' | 'star' | 'heart';

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  shape: Shape;
  color: string;
  rot: number;
  spin: number;
  /** Fase del volteo (el papelito gira sobre sí mismo y se ve más estrecho). */
  flip: number;
  flipSpeed: number;
  /** Fase del vaivén lateral al caer. */
  sway: number;
  age: number;
  life: number;
}

const GRAVITY = 0.22;
const DRAG = 0.986;

function themeColors(): string[] {
  const css = getComputedStyle(document.documentElement);
  const vars = ['--accent', '--accent-2', '--accent-deep', '--second', '--second-mid', '--brand-end', '--gold', '--star-hover'];
  const colors = vars.map((v) => css.getPropertyValue(v).trim()).filter(Boolean);
  return colors.length ? colors : ['#ec4899', '#f472b6', '#a78bfa', '#a855f7', '#f6b93b'];
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

/** Lanza el confeti en el lienzo; devuelve con qué pararlo. */
function launch(el: HTMLCanvasElement, size: PartySize): () => void {
  const ctx = el.getContext('2d');
  if (!ctx) return () => {};
  const colors = themeColors();
  const gold = colors.filter((_, i) => i >= colors.length - 2);
  let w = 0;
  let h = 0;
  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth;
    h = window.innerHeight;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const pieces: Piece[] = [];
  // Más pequeño el móvil, menos confeti (y algo más lento para que dé tiempo a verlo).
  const small = w < 600;
  const scale = small ? 0.75 : 1;

  const make = (x: number, y: number, angle: number, speed: number, life = rnd(150, 230)): Piece => {
    const fancy = Math.random() < size.fancy;
    const shape: Shape = fancy ? (Math.random() < 0.55 ? 'star' : 'heart') : pick<Shape>(['paper', 'paper', 'paper', 'ribbon', 'dot']);
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: (shape === 'star' || shape === 'heart' ? rnd(7, 11) : rnd(5, 9)) * (small ? 0.9 : 1),
      shape,
      color: shape === 'star' && gold.length ? pick(gold) : pick(colors),
      rot: rnd(0, Math.PI * 2),
      spin: rnd(-0.18, 0.18),
      flip: rnd(0, Math.PI * 2),
      flipSpeed: rnd(0.08, 0.2),
      sway: rnd(0, Math.PI * 2),
      age: 0,
      life,
    };
  };

  /** Ráfagas programadas: [cuándo (ms), qué soltar]. */
  const total = Math.round(size.pieces * scale);
  const waves: [number, () => void][] = [
    // Dos cañones desde las esquinas de abajo, hacia el centro.
    [
      0,
      () => {
        for (let i = 0; i < total * 0.45; i++) {
          const left = i % 2 === 0;
          const angle = left ? rnd(-1.35, -0.85) : rnd(-2.29, -1.79);
          pieces.push(make(left ? -10 : w + 10, h + 10, angle, rnd(13, 22) * Math.sqrt(h / 800)));
        }
      },
    ],
    // Un estallido detrás de la tarjeta.
    [
      260,
      () => {
        for (let i = 0; i < total * 0.3; i++) {
          pieces.push(make(w / 2 + rnd(-20, 20), h * 0.42 + rnd(-20, 20), rnd(0, Math.PI * 2), rnd(4, 13)));
        }
      },
    ],
  ];
  if (size.rain) {
    // Lluvia desde arriba, en dos tandas.
    for (const at of [700, 1300]) {
      waves.push([
        at,
        () => {
          for (let i = 0; i < total * 0.15; i++) pieces.push(make(rnd(0, w), rnd(-60, -10), Math.PI / 2 + rnd(-0.3, 0.3), rnd(1, 3), rnd(260, 340)));
        },
      ]);
    }
  }

  const start = performance.now();
  let last = start;
  let frame = 0;

  const tick = (now: number) => {
    const dt = Math.min(2, (now - last) / 16.67);
    last = now;
    while (waves.length && now - start >= waves[0][0]) waves.shift()![1]();

    ctx.clearRect(0, 0, w, h);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      p.age += dt;
      p.vx *= DRAG ** dt;
      p.vy = p.vy * DRAG ** dt + GRAVITY * dt * (p.shape === 'ribbon' ? 0.7 : 1);
      // Una vez cayendo, no pasa de cierta velocidad (como el papel de verdad).
      if (p.vy > 4.5) p.vy = 4.5;
      p.sway += 0.05 * dt;
      p.x += (p.vx + Math.sin(p.sway) * 0.8) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.flip += p.flipSpeed * dt;
      if (p.age > p.life || p.y > h + 40) {
        pieces.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, (p.life - p.age) / 40);
      draw(ctx, p, fade);
    }

    if (waves.length || pieces.length) frame = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, w, h);
  };
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', resize);
  };
}

function draw(ctx: CanvasRenderingContext2D, p: Piece, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.fillStyle = p.color;
  const s = p.size;
  const flip = Math.cos(p.flip);
  switch (p.shape) {
    case 'paper':
      ctx.scale(1, flip);
      ctx.fillRect(-s / 2, -s * 0.35, s, s * 0.7);
      break;
    case 'ribbon':
      ctx.scale(flip, 1);
      ctx.fillRect(-s * 0.18, -s, s * 0.36, s * 2);
      break;
    case 'dot':
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.4, s * 0.4 * Math.max(0.25, Math.abs(flip)), 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'star':
      ctx.scale(0.75 + 0.25 * flip, 1);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? s * 0.6 : s * 0.25;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      break;
    case 'heart': {
      ctx.scale((0.75 + 0.25 * flip) * (s / 10), s / 10);
      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.bezierCurveTo(-6, -1, -4, -7, 0, -4);
      ctx.bezierCurveTo(4, -7, 6, -1, 0, 3);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}
