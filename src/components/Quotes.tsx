import { useState, type FormEvent } from 'react';
import { MAX_QUOTE } from '../engine/library';

interface Props {
  quotes: string[];
  /** Devuelven `true` si se ha guardado. */
  onAdd: (text: string) => boolean;
  onRemove: (index: number) => boolean;
}

/** Frases subrayadas de un libro. Se guardan al momento, sin pasar por «Guardar cambios». */
export function Quotes({ quotes, onAdd, onRemove }: Props) {
  const [text, setText] = useState('');
  const [asking, setAsking] = useState<number | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (onAdd(text)) setText('');
  };

  return (
    <section className="quotes" aria-label="Citas favoritas">
      <h3>
        Citas favoritas {quotes.length > 0 && <span className="quotes-count">{quotes.length}</span>}
      </h3>
      {quotes.length > 0 ? (
        <ul className="quotes-list">
          {quotes.map((q, i) => (
            <li key={`${i}-${q.slice(0, 20)}`}>
              <blockquote>{q}</blockquote>
              {asking === i ? (
                <span className="confirm small">
                  ¿Borrarla?
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => onRemove(i) && setAsking(null)}>
                    Sí
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAsking(null)}>
                    No
                  </button>
                </span>
              ) : (
                <button type="button" className="quotes-x" onClick={() => setAsking(i)} aria-label={`Borrar la cita «${q.slice(0, 40)}»`}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Las frases que subrayarías: guárdalas aquí para no perderlas.</p>
      )}
      <form className="quotes-form" onSubmit={submit}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={MAX_QUOTE} placeholder="Copia una frase del libro…" aria-label="Nueva cita" />
        <button type="submit" className="btn btn--soft btn--sm" disabled={!text.trim()}>
          Guardar cita
        </button>
      </form>
    </section>
  );
}
