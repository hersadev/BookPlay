import { useState } from 'react';
import type { Book, Outcome, Review } from '../types';
import { Cover } from './Cover';
import { Modal } from './Modal';
import { Stars } from './Stars';

interface Props {
  book: Book;
  outcome: Outcome;
  onSave: (review: Review) => void;
  onClose: () => void;
}

const TEXT: Record<Outcome, { title: string; lead: string; notes: string; button: string }> = {
  terminado: {
    title: '¡Libro terminado!',
    lead: '¡Enhorabuena! ¿Qué te ha parecido?',
    notes: 'Lo que más te gustó, frases que te llevas, a quién se lo recomendarías…',
    button: 'Marcar como terminado',
  },
  abandonado: {
    title: 'Dejar el libro',
    lead: 'No pasa nada: no todos los libros son para ti, ni para este momento.',
    notes: 'Por qué lo dejas, hasta dónde llegaste, si quieres retomarlo algún día…',
    button: 'Marcar como abandonado',
  },
};

export function ReviewModal({ book, outcome, onSave, onClose }: Props) {
  const [rating, setRating] = useState<number | null>(book.rating);
  const [notes, setNotes] = useState(book.notes);
  const t = TEXT[outcome];

  return (
    <Modal title={t.title} onClose={onClose}>
      <div className="review">
        <div className="review-book">
          <Cover title={book.title} author={book.author} cover={book.cover} className="cover--sm" />
          <div>
            <strong>{book.title}</strong>
            {book.author && <span className="muted">{book.author}</span>}
          </div>
        </div>
        <p>{t.lead}</p>
        <div className="field">
          <span>
            Puntuación <small>(opcional)</small>
          </span>
          <Stars value={rating} onChange={setRating} size="lg" />
        </div>
        <label className="field">
          <span>
            Notas <small>(opcional)</small>
          </span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={5} placeholder={t.notes} maxLength={5000} />
        </label>
        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Ahora no
          </button>
          <button type="button" className={`btn ${outcome === 'terminado' ? 'btn--primary' : 'btn--plum'}`} onClick={() => onSave({ rating, notes })}>
            {t.button}
          </button>
        </div>
      </div>
    </Modal>
  );
}
