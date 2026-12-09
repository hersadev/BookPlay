import { useState } from 'react';
import { fold } from '../engine/library';
import type { Book } from '../types';
import { Cover } from './Cover';
import { formatTomo, seriesLabel } from './format';
import { Modal } from './Modal';

interface Props {
  /** Libros por leer y en casa. */
  books: Book[];
  /** Tomo anterior sin leer de cada libro de saga, para avisar (aquí no impide nada). */
  waitingFor: (book: Book) => Book | undefined;
  onPick: (book: Book) => void;
  onClose: () => void;
}

/** A partir de cuántos libros merece la pena el buscador. */
const SEARCH_FROM = 8;

/** Elegir sin sorteo un libro para empezarlo, aunque ya se lean otros. */
export function PickModal({ books, waitingFor, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  const q = fold(query.trim());
  const shown = q ? books.filter((b) => fold(`${b.title} ${b.author} ${b.series?.name ?? ''}`).includes(q)) : books;
  const sorted = [...shown].sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base' }));

  return (
    <Modal title="Elegir un libro" onClose={onClose}>
      <div className="draw">
        <p className="muted small">Sin sorteo: toca el libro que te apetece y empiezas a leerlo ya, a la vez que los demás. Queda marcado como elegido por ti, aparte del de la ruleta.</p>
        {books.length >= SEARCH_FROM && (
          <input className="search search--full" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar título, autor o saga…" aria-label="Buscar" />
        )}
        {sorted.length === 0 ? (
          <p className="muted">No hay libros por leer que coincidan.</p>
        ) : (
          <ul className="draw-list pick-list">
            {sorted.map((b) => {
              const saga = seriesLabel(b.series);
              const before = waitingFor(b);
              return (
                <li key={b.id}>
                  <button type="button" className="draw-item" onClick={() => onPick(b)}>
                    <Cover title={b.title} author={b.author} cover={b.cover} className="cover--xs" />
                    <span className="draw-text">
                      <strong>{b.title}</strong>
                      {(b.author || saga) && <span className="muted">{[b.author, saga].filter(Boolean).join(' · ')}</span>}
                      {before?.series?.number != null && (
                        <span className="pick-note small">
                          Aún no has leído el tomo {formatTomo(before.series.number)}, «{before.title}»
                        </span>
                      )}
                    </span>
                    <span className="pick-go" aria-hidden="true">
                      📖
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
