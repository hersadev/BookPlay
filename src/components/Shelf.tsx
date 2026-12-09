import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { daysSince } from '../engine/library';
import { packRows, spineSize } from '../engine/spines';
import type { ShelfView } from '../services/look';
import type { Book } from '../types';
import { Cover, fakePalette } from './Cover';
import { lentFor, LONG_LOAN_DAYS, seriesLabel, STATUS_LABEL } from './format';
import { Stars } from './Stars';

const BOOK_MIN = 104;
const GAP = 18;
const SPINE_GAP = 3;
/** Padding lateral de la fila de lomos (12px por lado en styles.css). */
const SPINE_PAD = 24;

/** Ancho útil de la balda, medido en vivo. */
function useShelfWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Cuántas portadas caben por balda. */
function columnsFor(width: number) {
  const w = width - 32;
  const min = w < 420 ? 92 : BOOK_MIN;
  return Math.max(2, Math.floor((w + GAP) / (min + GAP)));
}

export interface ShelfItem {
  id: string;
  title: string;
  author: string;
  cover: string | null;
  pages?: number | null;
}

interface Props<T extends ShelfItem> {
  items: T[];
  onOpen: (item: T) => void;
  /** Portadas de frente o lomos de canto. */
  view?: ShelfView;
  /** Lo que se dice del libro además del título (estado, préstamo…), para lectores de pantalla. */
  describe?: (item: T) => string;
  /** Cintas y avisos que se pintan encima de la portada. */
  decorate?: (item: T) => ReactNode;
  /** Lo mismo en pequeño, para el lomo. */
  spineMark?: (item: T) => ReactNode;
  itemClass?: (item: T) => string;
}

export function Shelf<T extends ShelfItem>({ items, onOpen, view = 'portadas', describe, decorate, spineMark, itemClass }: Props<T>) {
  const [ref, width] = useShelfWidth();
  const spines = view === 'lomos';

  let rows: T[][];
  if (spines) {
    // En el móvil los lomos son un poco más finos para que quepan más por balda.
    const scale = width < 420 ? 0.85 : 1;
    const widths = items.map((b) => Math.round(spineSize(b).width * scale));
    rows = packRows(widths, width - SPINE_PAD, SPINE_GAP).map((r) => r.map((i) => items[i]));
  } else {
    const cols = columnsFor(width);
    rows = [];
    for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  }
  const cols = spines ? 0 : columnsFor(width);
  let n = 0;

  return (
    <div className={`shelf${spines ? ' shelf--spines' : ''}`} ref={ref}>
      {rows.map((row, r) => (
        <div className="shelf-row" key={r}>
          <div className={spines ? 'spines' : 'shelf-books'} style={spines ? undefined : { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {row.map((b) => {
              const extra = describe?.(b);
              const common = {
                type: 'button' as const,
                onClick: () => onOpen(b),
                title: [b.title, b.author, extra].filter(Boolean).join(' · '),
                'aria-label': `${b.title}${b.author ? `, de ${b.author}` : ''}${extra ? `. ${extra}` : ''}`,
              };
              const delay = `${Math.min(n++, 20) * 25}ms`;
              if (!spines) {
                return (
                  <button key={b.id} {...common} className={`book ${itemClass?.(b) ?? ''}`} style={{ animationDelay: delay }}>
                    <Cover title={b.title} author={b.author} cover={b.cover} />
                    {decorate?.(b)}
                  </button>
                );
              }
              const size = spineSize(b);
              const [a, c] = fakePalette(b.title);
              const style = {
                animationDelay: delay,
                width: `${Math.round(size.width * (width < 420 ? 0.85 : 1))}px`,
                height: `${Math.round(size.height * 100)}%`,
                '--spine-a': a,
                '--spine-b': c,
              } as CSSProperties;
              return (
                <button key={b.id} {...common} className={`book spine ${itemClass?.(b) ?? ''}`} style={style}>
                  <span className="spine-text" aria-hidden="true">
                    <span className="spine-title">{b.title}</span>
                    {b.author && size.width >= 32 && <span className="spine-author">{b.author}</span>}
                  </span>
                  {spineMark?.(b)}
                </button>
              );
            })}
          </div>
          <div className="shelf-plank" aria-hidden="true" />
        </div>
      ))}
    </div>
  );
}

/** La estantería de libros que se tienen, con su estado y el aviso de préstamo. */
export function BookShelf({ books, onOpen, view }: { books: Book[]; onOpen: (book: Book) => void; view?: ShelfView }) {
  return (
    <Shelf
      items={books}
      onOpen={onOpen}
      view={view}
      itemClass={(b) => `book--${b.status}${b.loan ? ' is-lent' : ''}`}
      describe={(b) =>
        [seriesLabel(b.series), STATUS_LABEL[b.status], b.loan && `Prestado a ${b.loan.to} ${lentFor(b.loan.since)}`].filter(Boolean).join('. ')
      }
      decorate={(b) => (
        <>
          {b.status === 'leyendo' && (
            <span className={`ribbon${b.via === 'elegido' ? ' ribbon--chosen' : ''}`} title={b.via === 'elegido' ? 'Elegido por ti' : 'De la ruleta'}>
              {b.via === 'elegido' ? '✋' : '🎲'} Leyendo
            </span>
          )}
          {b.loan && (
            <span className={`loan${daysSince(b.loan.since) >= LONG_LOAN_DAYS ? ' loan--long' : ''}`} aria-hidden="true">
              <small>Prestado</small>
              {b.loan.to}
            </span>
          )}
          {b.status === 'abandonado' && <span className="tag">Abandonado</span>}
          {b.status === 'terminado' && <span className="tag tag--read">{b.rating ? <Stars value={b.rating} /> : 'Leído'}</span>}
        </>
      )}
      spineMark={(b) =>
        b.loan ? (
          <span className={`spine-mark spine-mark--loan${daysSince(b.loan.since) >= LONG_LOAN_DAYS ? ' loan--long' : ''}`} aria-hidden="true">
            🤝
          </span>
        ) : b.status === 'terminado' ? (
          <span className="spine-mark" aria-hidden="true">
            {b.rating ? `${b.rating}★` : '✓'}
          </span>
        ) : null
      }
    />
  );
}
