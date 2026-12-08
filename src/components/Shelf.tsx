import { useLayoutEffect, useRef, useState } from 'react';
import type { Book } from '../types';
import { Cover } from './Cover';
import { STATUS_LABEL } from './format';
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

interface Props {
  books: Book[];
  onOpen: (book: Book) => void;
}

export function Shelf({ books, onOpen }: Props) {
  const [ref, cols] = useColumns();
  const rows: Book[][] = [];
  for (let i = 0; i < books.length; i += cols) rows.push(books.slice(i, i + cols));

  return (
    <div className="shelf" ref={ref}>
      {rows.map((row, r) => (
        <div className="shelf-row" key={r}>
          <div className="shelf-books" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {row.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`book book--${b.status}`}
                onClick={() => onOpen(b)}
                title={[b.title, b.author].filter(Boolean).join(' · ')}
                aria-label={`${b.title}${b.author ? `, de ${b.author}` : ''}. ${STATUS_LABEL[b.status]}`}
                style={{ animationDelay: `${Math.min(r * cols + row.indexOf(b), 20) * 25}ms` }}
              >
                <Cover title={b.title} author={b.author} cover={b.cover} />
                {b.status === 'leyendo' && <span className="ribbon">Leyendo</span>}
                {b.status === 'abandonado' && <span className="tag">Abandonado</span>}
                {b.status === 'terminado' && (
                  <span className="tag tag--read">{b.rating ? <Stars value={b.rating} /> : 'Leído'}</span>
                )}
              </button>
            ))}
          </div>
          <div className="shelf-plank" aria-hidden="true" />
        </div>
      ))}
    </div>
  );
}
