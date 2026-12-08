import { useId, useState, type KeyboardEvent } from 'react';
import { fold, MAX_TAG, MAX_TAGS } from '../engine/library';

interface Props {
  value: string[];
  onChange: (tags: string[]) => void;
  /** Etiquetas que ya existen en la estantería, para elegirlas de un toque. */
  suggestions: string[];
}

export function TagInput({ value, onChange, suggestions }: Props) {
  const [text, setText] = useState('');
  const id = useId();
  const chosen = new Set(value.map(fold));
  const full = value.length >= MAX_TAGS;
  const q = fold(text);
  const offer = suggestions.filter((t) => !chosen.has(fold(t)) && (!q || fold(t).includes(q))).slice(0, 10);

  const add = (raw: string) => {
    const tag = raw.replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, MAX_TAG);
    setText('');
    if (!tag || chosen.has(fold(tag)) || full) return;
    // Si ya existe con otra grafía, se usa la de la estantería.
    onChange([...value, suggestions.find((t) => fold(t) === fold(tag)) ?? tag]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      // Que el Enter no envíe el formulario de alrededor.
      e.preventDefault();
      e.stopPropagation();
      add(text);
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="field">
      <label htmlFor={id}>
        Etiquetas <small>(opcional: «Fantasía», «Regalos», «Firmados»…)</small>
      </label>
      <div className="tag-box">
        {value.map((t) => (
          <span key={t} className="tag-chip">
            {t}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Quitar la etiqueta ${t}`}>
              ×
            </button>
          </span>
        ))}
        {!full && (
          <input
            id={id}
            value={text}
            onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value.slice(0, -1)) : setText(e.target.value))}
            onKeyDown={onKeyDown}
            onBlur={() => text.trim() && add(text)}
            placeholder={value.length ? 'Otra…' : 'Escribe y pulsa Enter'}
            maxLength={MAX_TAG}
            enterKeyHint="done"
          />
        )}
      </div>
      {offer.length > 0 && !full && (
        <div className="tag-offer">
          {offer.map((t) => (
            <button key={t} type="button" className="tag-chip tag-chip--add" onMouseDown={(e) => e.preventDefault()} onClick={() => add(t)}>
              ＋ {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
