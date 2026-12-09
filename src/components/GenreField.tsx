import { useId } from 'react';
import { MAX_GENRE } from '../engine/library';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Géneros de la estantería y los sugeridos. */
  suggestions: string[];
}

/** Un género por libro, para saber qué lees más. Se elige de la lista o se escribe otro. */
export function GenreField({ value, onChange, suggestions }: Props) {
  const list = useId();
  return (
    <label className="field">
      <span>
        Género <small>(para tus estadísticas)</small>
      </span>
      <input value={value} onChange={(e) => onChange(e.target.value)} list={list} maxLength={MAX_GENRE} placeholder="Ej.: Fantasía" />
      <datalist id={list}>
        {suggestions.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
    </label>
  );
}
