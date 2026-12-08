import { useState } from 'react';
import { formatIsbn } from '../engine/isbn';
import type { WishPatch } from '../engine/library';
import type { Wish } from '../types';
import { Cover } from './Cover';
import { CoverPicker } from './CoverPicker';
import { formatDate } from './format';
import { Modal } from './Modal';

interface Props {
  wish: Wish;
  onSave: (patch: WishPatch) => void;
  /** Ya lo tiene: pasa a la estantería (con los cambios que haya sin guardar). */
  onGot: (patch: WishPatch) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function WishDetail({ wish, onSave, onGot, onRemove, onClose }: Props) {
  const [title, setTitle] = useState(wish.title);
  const [author, setAuthor] = useState(wish.author);
  const [cover, setCover] = useState(wish.cover);
  const [notes, setNotes] = useState(wish.notes);
  const [nonce, setNonce] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const dirty = title !== wish.title || author !== wish.author || cover !== wish.cover || notes !== wish.notes;

  return (
    <Modal title={wish.title} onClose={onClose} wide>
      <div className="detail">
        <div className="detail-cover">
          <Cover title={title || wish.title} author={author} cover={cover} className="cover--lg" />
          <button type="button" className="btn btn--soft btn--sm" onClick={() => setNonce((n) => n + 1)}>
            Cambiar portada
          </button>
        </div>

        <div className="detail-body">
          <p className="detail-meta">
            <span className="pill pill--deseo">En tu lista de deseos</span>
            <span className="muted">Desde el {formatDate(wish.addedAt)}</span>
          </p>
          {(wish.isbn || wish.pages) && (
            <p className="muted small">
              {[wish.isbn && `ISBN ${formatIsbn(wish.isbn)}`, wish.pages && `${wish.pages} páginas`].filter(Boolean).join(' · ')}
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
          <label className="field">
            <span>Notas</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={5000}
              placeholder="Quién te lo recomendó, dónde lo viste, cuánto cuesta…"
            />
          </label>
        </div>
      </div>

      <CoverPicker title={title} author={author} value={cover} searchNonce={nonce} onPick={(c) => setCover(c)} />

      <div className="detail-status">
        <button type="button" className="btn btn--primary" disabled={!title.trim()} onClick={() => onGot({ title, author, cover, notes })}>
          🎁 ¡Ya lo tengo!
        </button>
        <span className="muted small detail-hint">Pasa a tu estantería como «por leer» y entra en el sorteo.</span>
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
            Quitar de la lista
          </button>
        )}
        <button type="button" className="btn btn--soft" disabled={!dirty || !title.trim()} onClick={() => onSave({ title, author, cover, notes })}>
          Guardar cambios
        </button>
      </div>
    </Modal>
  );
}
