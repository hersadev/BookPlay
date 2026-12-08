import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { findDuplicate, type NewBook } from '../engine/library';
import type { Library } from '../types';
import { CoverPicker } from './CoverPicker';
import { Modal } from './Modal';

interface Props {
  library: Library;
  onAdd: (book: NewBook) => void;
  onClose: () => void;
}

export function AddBook({ library, onAdd, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [cover, setCover] = useState<string | null>(null);
  const [alreadyRead, setAlreadyRead] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [searchedFor, setSearchedFor] = useState('');

  const duplicate = findDuplicate(library, title, author);
  // Solo cuenta el título: rellenar el autor desde una portada no obliga a buscar de nuevo.
  const searched = nonce > 0 && searchedFor === title.trim();

  const search = () => {
    if (!title.trim()) return;
    setCover(null);
    setSearchedFor(title.trim());
    setNonce((n) => n + 1);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    enter();
  };

  // El formulario no tiene botón de envío (añadir no debe buscar), así que Enter se gestiona aquí.
  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'radio') {
      e.preventDefault();
      enter();
    }
  };

  const enter = () => {
    if (!title.trim()) return;
    // El primer Enter busca la portada; el segundo (o el botón de añadir) guarda.
    if (!searched) return search();
    onAdd({ title, author, cover, alreadyRead });
  };

  return (
    <Modal title="Añadir un libro" onClose={onClose} wide>
      <form onSubmit={submit} onKeyDown={onKeyDown} className="form">
        <label className="field">
          <span>Título</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej.: Orgullo y prejuicio" maxLength={200} autoFocus required />
        </label>
        <label className="field">
          <span>
            Autor/a <small>(opcional, ayuda a encontrar la portada)</small>
          </span>
          <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Ej.: Jane Austen" maxLength={200} />
        </label>

        <button type="button" className="btn btn--soft" onClick={search} disabled={!title.trim()}>
          🔎 {nonce ? 'Buscar otra vez' : 'Buscar portada'}
        </button>

        <CoverPicker title={title} author={author} value={cover} searchNonce={nonce} autoPick onPick={(c, r) => {
          setCover(c);
          if (r?.author && !author.trim()) setAuthor(r.author);
        }} />

        <fieldset className="segmented">
          <legend>¿Lo has leído ya?</legend>
          <label className={!alreadyRead ? 'is-on' : ''}>
            <input type="radio" name="read" checked={!alreadyRead} onChange={() => setAlreadyRead(false)} />
            Por leer · entra en el sorteo
          </label>
          <label className={alreadyRead ? 'is-on' : ''}>
            <input type="radio" name="read" checked={alreadyRead} onChange={() => setAlreadyRead(true)} />
            Ya lo he leído
          </label>
        </fieldset>

        {duplicate && <p className="warn">Ojo: ya tienes «{duplicate.title}» en tu estantería.</p>}

        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" disabled={!title.trim()} onClick={() => onAdd({ title, author, cover, alreadyRead })}>
            Añadir a mi estantería
          </button>
        </div>
      </form>
    </Modal>
  );
}
