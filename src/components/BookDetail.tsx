import { useState } from 'react';
import type { BookPatch } from '../engine/library';
import type { Book, Outcome } from '../types';
import { formatIsbn } from '../engine/isbn';
import { Cover } from './Cover';
import { CoverPicker } from './CoverPicker';
import { formatDate, readingFor, STATUS_LABEL } from './format';
import { Modal } from './Modal';
import { Stars } from './Stars';

interface Props {
  book: Book;
  onSave: (patch: BookPatch) => void;
  onRemove: () => void;
  onFinish: (outcome: Outcome) => void;
  onMarkRead: () => void;
  onBackToPending: () => void;
  onClose: () => void;
}

export function BookDetail({ book, onSave, onRemove, onFinish, onMarkRead, onBackToPending, onClose }: Props) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [cover, setCover] = useState(book.cover);
  const [rating, setRating] = useState(book.rating);
  const [notes, setNotes] = useState(book.notes);
  const [nonce, setNonce] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const closed = book.status === 'terminado' || book.status === 'abandonado';
  const dirty = title !== book.title || author !== book.author || cover !== book.cover || rating !== book.rating || notes !== book.notes;

  return (
    <Modal title={book.title} onClose={onClose} wide>
      <div className="detail">
        <div className="detail-cover">
          <Cover title={title || book.title} author={author} cover={cover} className="cover--lg" />
          <button type="button" className="btn btn--soft btn--sm" onClick={() => setNonce((n) => n + 1)}>
            Cambiar portada
          </button>
        </div>

        <div className="detail-body">
          <p className="detail-meta">
            <span className={`pill pill--${book.status}`}>{STATUS_LABEL[book.status]}</span>
            <span className="muted">Añadido el {formatDate(book.addedAt)}</span>
          </p>
          {(book.isbn || book.pages) && (
            <p className="muted small">
              {[book.isbn && `ISBN ${formatIsbn(book.isbn)}`, book.pages && `${book.pages} páginas`].filter(Boolean).join(' · ')}
            </p>
          )}
          {book.status === 'leyendo' && <p className="muted">{readingFor(book.startedAt)}</p>}
          {closed && (
            <p className="muted">
              {book.startedAt ? `Del ${formatDate(book.startedAt)} al ${formatDate(book.endedAt)}` : `${STATUS_LABEL[book.status]} · ${formatDate(book.endedAt)}`}
            </p>
          )}

          <label className="field">
            <span>Título</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </label>
          <label className="field">
            <span>Autor/a</span>
            <input value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={200} />
          </label>

          {closed && (
            <>
              <div className="field">
                <span>Puntuación</span>
                <Stars value={rating} onChange={setRating} size="lg" />
              </div>
              <label className="field">
                <span>Notas</span>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={5} maxLength={5000} placeholder="Lo que quieras recordar de este libro…" />
              </label>
            </>
          )}
        </div>
      </div>

      <CoverPicker title={title} author={author} value={cover} searchNonce={nonce} onPick={(c) => setCover(c)} />

      <div className="detail-status">
        {book.status === 'leyendo' && (
          <>
            <button type="button" className="btn btn--primary" onClick={() => onFinish('terminado')}>
              ¡Lo he terminado!
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => onFinish('abandonado')}>
              Lo dejo
            </button>
          </>
        )}
        {book.status === 'pendiente' && (
          <button type="button" className="btn btn--ghost" onClick={onMarkRead}>
            Ya lo había leído
          </button>
        )}
        {closed && (
          <button type="button" className="btn btn--ghost" onClick={onBackToPending}>
            Volver a «por leer»
          </button>
        )}
      </div>

      <div className="actions actions--split">
        {confirmDelete ? (
          <span className="confirm">
            ¿Seguro?
            <button type="button" className="btn btn--danger btn--sm" onClick={onRemove}>
              Sí, quitarlo
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmDelete(false)}>
              No
            </button>
          </span>
        ) : (
          <button type="button" className="btn btn--link" onClick={() => setConfirmDelete(true)}>
            Quitar de la estantería
          </button>
        )}
        <button type="button" className="btn btn--primary" disabled={!dirty || !title.trim()} onClick={() => onSave({ title, author, cover, rating, notes })}>
          Guardar cambios
        </button>
      </div>
    </Modal>
  );
}
