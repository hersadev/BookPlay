import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  clampQuad,
  defaultQuad,
  isConvex,
  rotateQuad,
  type Point,
  type Quad,
} from "../engine/perspective";
import {
  COVER_H,
  COVER_W,
  coverFromQuad,
  photoPixels,
  rotatePhoto,
  warpToCanvas,
} from "../services/photoCover";

export interface Crop {
  /** La foto tal como quedó (girada si se giró), para poder volver a ajustarla. */
  photo: HTMLCanvasElement;
  quad: Quad;
  /** La portada ya recortada y comprimida. */
  cover: string;
}

interface Props {
  photo: HTMLCanvasElement;
  /** Recorte con el que empezar (el de la última vez); si no, uno centrado. */
  start?: Quad;
  onCancel: () => void;
  onDone: (crop: Crop) => void;
}

const RATIO = COVER_W / COVER_H;
const CORNERS = [
  "arriba a la izquierda",
  "arriba a la derecha",
  "abajo a la derecha",
  "abajo a la izquierda",
];
/** Distancia (en píxeles de pantalla) a la que se puede coger una esquina con el dedo. */
const GRAB = 40;
const PREVIEW_W = 60;
const PREVIEW_H = 90;
/** Diámetro de la lupa en pantalla y cuánto amplía respecto a la foto tal como se ve. */
const LOUPE = 128;
const ZOOM = 3;
/** Separación de la lupa con el borde del escenario y holgura alrededor del dedo. */
const LOUPE_MARGIN = 10;
const FINGER = 36;

type Drag = { pointer: number; corner: number; from: Point; quad: Quad };

/**
 * Editor para ajustar los bordes de la foto de una portada: cuatro esquinas que se arrastran
 * hasta las del libro (o el recorte entero, arrastrando por dentro). Lo marcado se endereza,
 * así que una foto hecha un poco de lado también sirve. Va en un portal porque el modal que
 * lo abre tiene `backdrop-filter`, que encerraría un `position: fixed`.
 */
export function CropEditor({ photo: initial, start, onCancel, onDone }: Props) {
  const [photo, setPhoto] = useState(initial);
  const [quad, setQuad] = useState<Quad>(
    () => start ?? defaultQuad(initial.width, initial.height, RATIO),
  );
  /** Tamaño de la foto en pantalla (`w`, `h`) y del escenario que la contiene (`sw`, `sh`). */
  const [fit, setFit] = useState({ w: 0, h: 0, sw: 0, sh: 0 });
  /** Esquina que se está arrastrando con el dedo o el ratón: mientras tanto se ve la lupa. */
  const [lens, setLens] = useState<number | null>(null);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({
    busy: false,
  });
  const pixels = useMemo(() => photoPixels(photo), [photo]);

  const stage = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;

  // La foto se pinta una vez en el lienzo visible; el tamaño en pantalla lo da `fit`.
  useLayoutEffect(() => {
    const c = view.current;
    if (!c) return;
    c.width = photo.width;
    c.height = photo.height;
    c.getContext("2d")?.drawImage(photo, 0, 0);
  }, [photo]);

  // Cabe entera en el escenario, sin agrandarse más de lo que mide.
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => {
      const k = Math.min(
        el.clientWidth / photo.width,
        el.clientHeight / photo.height,
        1.5,
      );
      setFit({
        w: Math.floor(photo.width * k),
        h: Math.floor(photo.height * k),
        sw: el.clientWidth,
        sh: el.clientHeight,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [photo]);

  // Vista previa de cómo quedará, como mucho una vez por fotograma.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (preview.current)
        warpToCanvas(
          pixels,
          quad,
          PREVIEW_W * 2,
          PREVIEW_H * 2,
          preview.current,
        );
    });
    return () => cancelAnimationFrame(id);
  }, [pixels, quad]);

  /** Píxeles de la foto por cada píxel de pantalla. */
  const unit = fit.w ? photo.width / fit.w : 1;

  // La lupa se repinta con la esquina, como mucho una vez por fotograma.
  useEffect(() => {
    if (lens === null) return;
    const id = requestAnimationFrame(() => {
      if (loupe.current) drawLoupe(loupe.current, photo, quad, lens, unit);
    });
    return () => cancelAnimationFrame(id);
  }, [lens, quad, photo, unit]);

  useEffect(() => box.current?.focus(), []);

  // Escape cierra solo el editor, no el modal de debajo (que escucha en document).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      cancel.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const move = (next: Quad) => {
    const q = clampQuad(next, photo.width, photo.height);
    if (isConvex(q)) setQuad(q);
  };

  const toPhoto = (e: PointerEvent): Point => {
    const r = svg.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * photo.width,
      y: ((e.clientY - r.top) / r.height) * photo.height,
    };
  };

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (drag.current || state.busy) return;
    const p = toPhoto(e);
    let corner = -1;
    let best = GRAB * unit;
    quad.forEach((c, i) => {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d <= best) {
        best = d;
        corner = i;
      }
    });
    // Lejos de las esquinas pero dentro del recorte: se mueve entero.
    if (corner === -1 && !inside(quad, p)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, corner, from: p, quad };
    if (corner >= 0) setLens(corner);
  };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const p = toPhoto(e);
    let dx = p.x - d.from.x;
    let dy = p.y - d.from.y;
    if (d.corner >= 0) {
      // Se mueve lo mismo que el dedo, sin saltar debajo de él: así la esquina se sigue viendo.
      move(
        d.quad.map((c, i) =>
          i === d.corner ? { x: c.x + dx, y: c.y + dy } : c,
        ) as Quad,
      );
      return;
    }
    // El recorte entero no se sale de la foto: se frena en el borde.
    const xs = d.quad.map((c) => c.x);
    const ys = d.quad.map((c) => c.y);
    dx = Math.min(
      photo.width - Math.max(...xs),
      Math.max(-Math.min(...xs), dx),
    );
    dy = Math.min(
      photo.height - Math.max(...ys),
      Math.max(-Math.min(...ys), dy),
    );
    setQuad(d.quad.map((c) => ({ x: c.x + dx, y: c.y + dy })) as Quad);
  };

  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    if (drag.current?.pointer !== e.pointerId) return;
    drag.current = null;
    setLens(null);
  };

  // Con el teclado: flechas para mover la esquina enfocada (con mayúsculas, más deprisa).
  const onKey = (i: number) => (e: KeyboardEvent<SVGCircleElement>) => {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const s = steps[e.key];
    if (!s) return;
    e.preventDefault();
    const step = (e.shiftKey ? 20 : 4) * unit;
    move(
      quad.map((c, j) =>
        j === i ? { x: c.x + s[0] * step, y: c.y + s[1] * step } : c,
      ) as Quad,
    );
  };

  const rotate = () => {
    setQuad(rotateQuad(quad, photo.height));
    setPhoto(rotatePhoto(photo));
  };

  const done = () => {
    setState({ busy: true });
    // Se deja pintar el «Preparando…» antes del cálculo, que en un móvil lento se nota.
    requestAnimationFrame(() =>
      setTimeout(() => {
        try {
          onDone({ photo, quad, cover: coverFromQuad(pixels, quad) });
        } catch (err) {
          setState({
            busy: false,
            error:
              err instanceof Error
                ? err.message
                : "No he podido usar esa foto.",
          });
        }
      }),
    );
  };

  const outline = quad.map((p) => `${p.x},${p.y}`).join(" ");
  const r = 11 * unit;
  const lensAt =
    lens === null || !fit.w
      ? null
      : placeLoupe(
          {
            // La foto va centrada en el escenario.
            x: (fit.sw - fit.w) / 2 + quad[lens].x / unit,
            y: (fit.sh - fit.h) / 2 + quad[lens].y / unit,
          },
          fit.sw,
          fit.sh,
        );

  return createPortal(
    <div
      className="crop"
      role="dialog"
      aria-modal="true"
      aria-label="Ajusta los bordes de la portada"
    >
      <div className="crop-box" ref={box} tabIndex={-1}>
        <header className="modal-head">
          <h2>Ajusta los bordes</h2>
          <button
            type="button"
            className="modal-x"
            onClick={onCancel}
            aria-label="Cancelar"
          >
            ×
          </button>
        </header>
        <p className="crop-hint">
          Lleva cada esquina a la de la portada. Si la foto ha salido de lado,
          la enderezo yo.
        </p>
        <div className="crop-stage" ref={stage}>
          <div className="crop-frame" style={{ width: fit.w, height: fit.h }}>
            <canvas ref={view} className="crop-photo" />
            <svg
              ref={svg}
              className="crop-overlay"
              viewBox={`0 0 ${photo.width} ${photo.height}`}
              preserveAspectRatio="none"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <path
                className="crop-shade"
                fillRule="evenodd"
                d={`M0 0H${photo.width}V${photo.height}H0Z M${quad.map((p) => `${p.x} ${p.y}`).join(" L")}Z`}
              />
              <polygon
                className="crop-edge"
                points={outline}
                style={{ strokeWidth: 2.5 * unit }}
              />
              {quad.map((p, i) => (
                <circle
                  key={i}
                  className="crop-handle"
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  style={{ strokeWidth: 3 * unit }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Esquina de ${CORNERS[i]} (muévela con las flechas)`}
                  onKeyDown={onKey(i)}
                />
              ))}
            </svg>
          </div>
          {lensAt && (
            <canvas
              ref={loupe}
              className="crop-loupe"
              aria-hidden="true"
              style={{ left: lensAt.x, top: lensAt.y, width: LOUPE, height: LOUPE }}
            />
          )}
        </div>
        <div className="crop-tools">
          <figure className="crop-result">
            <canvas
              ref={preview}
              className="crop-preview"
              style={{ width: PREVIEW_W, height: PREVIEW_H }}
            />
            <figcaption>Así quedará</figcaption>
          </figure>
          <div className="crop-tool-buttons">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={rotate}
              disabled={state.busy}
            >
              ↻ Girar
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() =>
                setQuad(defaultQuad(photo.width, photo.height, RATIO))
              }
              disabled={state.busy}
            >
              Volver a empezar
            </button>
          </div>
        </div>
        {state.error && (
          <p className="picker-status picker-status--error">{state.error}</p>
        )}
        <div className="crop-actions">
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={done}
            disabled={state.busy}
          >
            {state.busy ? "Preparando…" : "Usar esta portada"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Si el punto cae dentro del cuadrilátero (convexo, en el sentido de las agujas del reloj). */
function inside(q: Quad, p: Point): boolean {
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) < 0) return false;
  }
  return true;
}

/**
 * Dónde poner la lupa (esquina de arriba a la izquierda, en el escenario) para que el dedo no la
 * tape: arriba y en el lado contrario al dedo; si aun así quedaría debajo, abajo o en el mismo lado.
 */
function placeLoupe(finger: Point, width: number, height: number): Point {
  const left = LOUPE_MARGIN;
  const right = Math.max(LOUPE_MARGIN, width - LOUPE - LOUPE_MARGIN);
  const top = LOUPE_MARGIN;
  const bottom = Math.max(LOUPE_MARGIN, height - LOUPE - LOUPE_MARGIN);
  const far = finger.x < width / 2 ? right : left;
  const near = far === right ? left : right;
  const candidates: Point[] = [
    { x: far, y: top },
    { x: far, y: bottom },
    { x: near, y: top },
    { x: near, y: bottom },
  ];
  const clear = (c: Point) =>
    finger.x < c.x - FINGER ||
    finger.x > c.x + LOUPE + FINGER ||
    finger.y < c.y - FINGER ||
    finger.y > c.y + LOUPE + FINGER;
  return candidates.find(clear) ?? candidates[0];
}

/**
 * Pinta en la lupa la zona de la foto alrededor de la esquina `corner`, ampliada `ZOOM` veces
 * respecto a como se ve en pantalla. La esquina queda siempre en el centro, marcada con una cruz
 * con el centro libre para ver justo el punto. Se pinta desde la foto de trabajo, que tiene más
 * detalle del que cabe en pantalla, así que al ampliar se ve nítida.
 */
function drawLoupe(
  canvas: HTMLCanvasElement,
  photo: HTMLCanvasElement,
  quad: Quad,
  corner: number,
  unit: number,
) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const size = Math.round(LOUPE * dpr);
  if (canvas.width !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  /** Píxeles de la foto que caben de lado a lado de la lupa, y píxeles de lupa por cada uno. */
  const span = (LOUPE / ZOOM) * unit;
  const k = size / span;
  const c = quad[corner];
  const sx = c.x - span / 2;
  const sy = c.y - span / 2;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#2b2230";
  ctx.fillRect(0, 0, size, size);
  // Solo el trozo que cae dentro de la foto: algunos Safari no pintan nada si el origen se sale.
  const x0 = Math.max(0, sx);
  const y0 = Math.max(0, sy);
  const x1 = Math.min(photo.width, sx + span);
  const y1 = Math.min(photo.height, sy + span);
  ctx.imageSmoothingQuality = "high";
  if (x1 > x0 && y1 > y0) {
    ctx.drawImage(
      photo,
      x0,
      y0,
      x1 - x0,
      y1 - y0,
      (x0 - sx) * k,
      (y0 - sy) * k,
      (x1 - x0) * k,
      (y1 - y0) * k,
    );
  }

  // Lo que queda fuera del recorte, oscurecido, y los bordes, como en el editor.
  ctx.setTransform(k, 0, 0, k, -sx * k, -sy * k);
  const polygon = () => {
    quad.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  };
  ctx.beginPath();
  ctx.rect(sx, sy, span, span);
  polygon();
  ctx.fillStyle = "rgb(0 0 0 / 0.35)";
  ctx.fill("evenodd");
  ctx.beginPath();
  polygon();
  ctx.lineWidth = (1.5 * dpr) / k;
  ctx.strokeStyle = "#fff";
  ctx.stroke();

  // Cruz en el centro, con un hueco para no tapar el punto exacto.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const m = size / 2;
  const gap = 4 * dpr;
  const arm = 14 * dpr;
  const accent = getComputedStyle(canvas).getPropertyValue("--accent").trim() || "#e84393";
  ctx.beginPath();
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    ctx.moveTo(m + dx * gap, m + dy * gap);
    ctx.lineTo(m + dx * arm, m + dy * arm);
  }
  ctx.lineCap = "round";
  ctx.lineWidth = 4 * dpr;
  ctx.strokeStyle = "rgb(255 255 255 / 0.9)";
  ctx.stroke();
  ctx.lineWidth = 2 * dpr;
  ctx.strokeStyle = accent;
  ctx.stroke();
}
