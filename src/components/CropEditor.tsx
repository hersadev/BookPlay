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
  const [fit, setFit] = useState({ w: 0, h: 0 });
  const [state, setState] = useState<{ busy: boolean; error?: string }>({
    busy: false,
  });
  const pixels = useMemo(() => photoPixels(photo), [photo]);

  const stage = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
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

  /** Píxeles de la foto por cada píxel de pantalla. */
  const unit = fit.w ? photo.width / fit.w : 1;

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
    if (drag.current?.pointer === e.pointerId) drag.current = null;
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
