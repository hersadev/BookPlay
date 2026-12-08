import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { daysSince } from '../engine/library';
import type { Book } from '../types';
import { Cover } from './Cover';
import { lentFor, LONG_LOAN_DAYS, STATUS_LABEL } from './format';
import { Stars } from './Stars';

const BOOK_MIN = 104;
const GAP = 18;

/** Cuántos libros caben por balda según el ancho disponible. */
function useColumns() {
  const ref = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(4);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth - 32; // padding lateral de la balda
      const min = w < 420 ? 92 : BOOK_MIN;
      setCols(Math.max(2, Math.floor((w + GAP) / (min + GAP))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, cols] as const;
}

export interface ShelfItem {
  id: string;
  title: string;
  author: string;
  cover: string | null;
}

interface Props<T extends ShelfItem> {
  items: T[];
  onOpen: (item: T) => void;
  /** Lo que se dice del libro además del título (estado, préstamo…), para lectores de pantalla. */
  describe?: (item: T) => string;
  /** Cintas y avisos que se pintan encima de la portada. */
  decorate?: (item: T) => ReactNode;
  itemClass?: (item: T) => string;
}

export function Shelf<T extends ShelfItem>({ items, onOpen, describe, decorate, itemClass }: Props<T>) {
  const [ref, cols] = useColumns();
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));

  return (
    <div className="shelf" ref={ref}>
      {rows.map((row, r) => (
        <div className="shelf-row" key={r}>
          <div className="shelf-books" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {row.map((b, i) => {
              const extra = describe?.(b);
              return (
                <button
                  key={b.id}
                  type="button"
                  className={`book ${itemClass?.(b) ?? ''}`}
                  onClick={() => onOpen(b)}
                  title={[b.title, b.author, extra].filter(Boolean).join(' · ')}
                  aria-label={`${b.title}${b.author ? `, de ${b.author}` : ''}${extra ? `. ${extra}` : ''}`}
                  style={{ animationDelay: `${Math.min(r * cols + i, 20) * 25}ms` }}
                >
                  <Cover title={b.title} author={b.author} cover={b.cover} />
                  {decorate?.(b)}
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
export function BookShelf({ books, onOpen }: { books: Book[]; onOpen: (book: Book) => void }) {
  return (
    <Shelf
      items={books}
      onOpen={onOpen}
      itemClass={(b) => `book--${b.status}${b.loan ? ' is-lent' : ''}`}
      describe={(b) => [STATUS_LABEL[b.status], b.loan && `Prestado a ${b.loan.to} ${lentFor(b.loan.since)}`].filter(Boolean).join('. ')}
      decorate={(b) => (
        <>
          {b.status === 'leyendo' && <span className="ribbon">Leyendo</span>}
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
    />
  );
}
