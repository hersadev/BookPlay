import { useRef, useState, type FormEvent } from 'react';
import { MAX_QUOTE } from '../engine/library';
import { OcrError, readPhotoText } from '../services/ocr';

interface Props {
  quotes: string[];
  /** Devuelven `true` si se ha guardado. */
  onAdd: (text: string) => boolean;
  onRemove: (index: number) => boolean;
  /** Abre la tarjeta para compartir una cita como imagen. */
  onShare: (index: number) => void;
}

type Reading = { step: 'cargando' | 'leyendo'; progress: number } | { step: 'error'; message: string } | null;

/** Frases subrayadas de un libro. Se guardan al momento, sin pasar por «Guardar cambios». */
export function Quotes({ quotes, onAdd, onRemove, onShare }: Props) {
  const [text, setText] = useState('');
  const [asking, setAsking] = useState<number | null>(null);
  const [reading, setReading] = useState<Reading>(null);
  const [fromPhoto, setFromPhoto] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const busy = reading !== null && reading.step !== 'error';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (onAdd(text)) {
      setText('');
      setFromPhoto(false);
    }
  };

  const readPhoto = async (file: File | undefined) => {
    if (photoInput.current) photoInput.current.value = '';
    if (!file) return;
    setReading({ step: 'cargando', progress: 0 });
    try {
      const found = await readPhotoText(file, (step, progress) => setReading({ step, progress }));
      setText((t) => (t.trim() ? `${t.trim()} ${found}` : found).slice(0, MAX_QUOTE));
      setFromPhoto(true);
      setReading(null);
      requestAnimationFrame(() => area.current?.focus());
    } catch (e) {
      setReading({ step: 'error', message: e instanceof OcrError ? e.message : 'No se ha podido leer la foto.' });
    }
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
                <span className="quotes-tools">
                  <button type="button" className="quotes-x" onClick={() => onShare(i)} aria-label={`Compartir como imagen la cita «${q.slice(0, 40)}»`} title="Compartir como imagen">
                    🖼️
                  </button>
                  <button type="button" className="quotes-x" onClick={() => setAsking(i)} aria-label={`Borrar la cita «${q.slice(0, 40)}»`} title="Borrar">
                    ×
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Las frases que subrayarías: guárdalas aquí para no perderlas. Puedes escribirlas o hacerle una foto a la página.</p>
      )}
      <form className="quotes-form" onSubmit={submit}>
        <textarea
          ref={area}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={fromPhoto ? 5 : 2}
          maxLength={MAX_QUOTE}
          placeholder="Copia una frase del libro…"
          aria-label="Nueva cita"
          disabled={busy}
        />
        {fromPhoto && text && <p className="muted small">Leído de la foto: revísalo y borra lo que sobre antes de guardarlo.</p>}
        {reading?.step === 'error' && <p className="quotes-error small">{reading.message}</p>}
        {busy && (
          <p className="quotes-reading small" role="status">
            <span className="spinner" aria-hidden="true" />
            {reading.step === 'cargando' ? 'Preparando el lector de texto…' : `Leyendo la página… ${Math.round(reading.progress * 100)} %`}
          </p>
        )}
        <div className="quotes-buttons">
          <button type="submit" className="btn btn--soft btn--sm" disabled={!text.trim() || busy}>
            Guardar cita
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => photoInput.current?.click()} disabled={busy}>
            📷 Leer de una foto
          </button>
          {fromPhoto && text && (
            <button type="button" className="btn btn--link" onClick={() => (setText(''), setFromPhoto(false))}>
              Descartar
            </button>
          )}
        </div>
        <input ref={photoInput} type="file" accept="image/*" hidden onChange={(e) => void readPhoto(e.target.files?.[0])} />
      </form>
    </section>
  );
}
