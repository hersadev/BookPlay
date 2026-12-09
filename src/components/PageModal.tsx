import { useState, type FormEvent } from 'react';
import { cleanPages } from '../engine/library';
import type { Book } from '../types';
import { Cover } from './Cover';
import { formatDuration } from './format';
import { Modal } from './Modal';

interface Props {
  book: Book;
  /** Lo que se acaba de leer con el cronómetro, en segundos. */
  seconds: number;
  /** Página por la que vas y total nuevo (`undefined` si no cambia). Devuelve `true` si se ha guardado. */
  onSave: (page: number, pages?: number | null) => boolean;
  onClose: () => void;
}

const fmt = (n: number) => n.toLocaleString('es-ES');

/** Al parar el cronómetro: «¿Por qué página vas?», para que el progreso no se quede atrás. */
export function PageModal({ book, seconds, onSave, onClose }: Props) {
  const [value, setValue] = useState(book.currentPage ? String(book.currentPage) : '');
  const [pages, setPages] = useState(book.pages ? String(book.pages) : '');

  const typedTotal = pages.trim() ? Number(pages) : null;
  const newTotal = typedTotal === null || typedTotal === book.pages ? undefined : typedTotal;
  const total = newTotal === undefined ? book.pages : cleanPages(newTotal);
  const n = value.trim() ? Number(value) : null;
  const page = n !== null && Number.isInteger(n) && n >= 0 ? n : null;
  const read = page === null ? 0 : page - (book.currentPage ?? 0);
  // La barra sigue a lo que escribes; vacío, la página en la que ibas.
  const shown = page ?? book.currentPage ?? 0;
  const unchanged = (page === null || page === (book.currentPage ?? 0)) && newTotal === undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (unchanged) return onClose();
    if (page === null) return;
    if (onSave(page, newTotal)) onClose();
  };

  return (
    <Modal title="¿Por qué página vas?" onClose={onClose}>
      <form className="review" onSubmit={submit}>
        <div className="review-book">
          <Cover title={book.title} author={book.author} cover={book.cover} className="cover--sm" />
          <div>
            <strong>{book.title}</strong>
            <span className="muted">⏱ {formatDuration(seconds)} leyendo</span>
          </div>
        </div>
        <div className="progress-fields">
          <label>
            <span>Voy por la página</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={total ?? undefined}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={book.currentPage ? String(book.currentPage) : '0'}
              data-autofocus
            />
          </label>
          <label>
            <span>De un total de</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={pages}
              onChange={(e) => setPages(e.target.value)}
              placeholder="páginas"
              aria-label="Páginas que tiene tu edición"
            />
          </label>
        </div>
        {total ? (
          <div
            className="progress-bar"
            role="progressbar"
            aria-label="Progreso de lectura"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={Math.min(shown, total)}
            aria-valuetext={`Página ${shown} de ${total}`}
          >
            <span style={{ width: `${Math.min(100, (shown / total) * 100)}%` }} />
          </div>
        ) : null}
        <p className="muted small progress-hint">
          {page !== null && total && page > total ? (
            <>Te pasas: el libro tiene {fmt(total)} páginas. Si tu edición tiene más, cambia el total.</>
          ) : page !== null && read > 0 ? (
            <>
              +{fmt(read)} {read === 1 ? 'página' : 'páginas'} en esta sesión
              {total ? (
                <>
                  {' '}
                  · irás por el <strong>{Math.floor((page / total) * 100)} %</strong>
                </>
              ) : null}
            </>
          ) : book.currentPage ? (
            <>La última vez ibas por la página {fmt(book.currentPage)}.</>
          ) : (
            'Apúntala y verás cuánto llevas.'
          )}
        </p>
        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Ahora no
          </button>
          <button type="submit" className="btn btn--primary" disabled={!unchanged && page === null}>
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}
