import { useState, type FormEvent } from 'react';
import { progress } from '../engine/library';
import type { Book } from '../types';

interface Props {
  book: Book;
  /** Devuelve `true` si se ha guardado (si no, el aviso ya cuenta por qué). */
  onSave: (page: number, pages?: number | null) => boolean;
}

const fmt = (n: number) => n.toLocaleString('es-ES');

/** Barra de progreso del libro que estás leyendo, con un formulario corto para apuntar la página. */
export function ReadingProgress({ book, onSave }: Props) {
  const [editing, setEditing] = useState(false);
  const [page, setPage] = useState('');
  const [pages, setPages] = useState('');
  const p = progress(book);

  const open = () => {
    setPage(book.currentPage ? String(book.currentPage) : '');
    setPages(book.pages ? String(book.pages) : '');
    setEditing(true);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = page.trim() ? Number(page) : 0;
    const total = book.pages ? undefined : pages.trim() ? Number(pages) : null;
    if (onSave(n, total)) setEditing(false);
  };

  if (editing) {
    return (
      <form className="progress-form" onSubmit={submit}>
        <label>
          <span>Voy por la página</span>
          <input type="number" inputMode="numeric" min={0} max={book.pages ?? undefined} value={page} onChange={(e) => setPage(e.target.value)} autoFocus />
        </label>
        {book.pages ? (
          <span className="muted">de {fmt(book.pages)}</span>
        ) : (
          <label>
            <span>de</span>
            <input type="number" inputMode="numeric" min={1} value={pages} onChange={(e) => setPages(e.target.value)} placeholder="total" aria-label="Páginas que tiene el libro" />
          </label>
        )}
        <button type="submit" className="btn btn--primary btn--sm">
          Guardar
        </button>
        <button type="button" className="btn btn--link" onClick={() => setEditing(false)}>
          Cancelar
        </button>
      </form>
    );
  }

  if (!p) {
    return (
      <div className="progress progress--empty">
        <span className="muted">{book.currentPage ? `Vas por la página ${fmt(book.currentPage)}.` : '¿Por qué página vas?'}</span>
        <button type="button" className="btn btn--soft btn--sm" onClick={open}>
          Apuntar página
        </button>
      </div>
    );
  }

  return (
    <div className="progress">
      <div
        className="progress-bar"
        role="progressbar"
        aria-label="Progreso de lectura"
        aria-valuemin={0}
        aria-valuemax={p.pages}
        aria-valuenow={p.page}
        aria-valuetext={`Página ${p.page} de ${p.pages}, ${p.percent} %`}
      >
        <span style={{ width: `${(p.page / p.pages) * 100}%` }} />
      </div>
      <div className="progress-row">
        <span>
          {p.page ? (
            <>
              Página <strong>{fmt(p.page)}</strong> de {fmt(p.pages)} · <strong>{p.percent} %</strong>
            </>
          ) : (
            <>Aún en la primera página · {fmt(p.pages)} en total</>
          )}
        </span>
        <button type="button" className="btn btn--soft btn--sm" onClick={open}>
          Apuntar página
        </button>
      </div>
    </div>
  );
}
