interface Props {
  value: number | null;
  onChange?: (v: number | null) => void;
  size?: 'sm' | 'lg';
}

/** Estrellas de 1 a 5. Pulsar la estrella marcada la quita (la puntuación es opcional). */
export function Stars({ value, onChange, size = 'sm' }: Props) {
  const v = value ?? 0;
  if (!onChange) {
    return (
      <span className={`stars stars--${size}`} aria-label={value ? `${value} de 5 estrellas` : 'Sin puntuar'}>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={n <= v ? 'on' : ''} aria-hidden="true">★</span>
        ))}
      </span>
    );
  }
  return (
    <span className={`stars stars--${size} stars--edit`} role="radiogroup" aria-label="Puntuación">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={n === v}
          aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
          className={n <= v ? 'on' : ''}
          onClick={() => onChange(n === v ? null : n)}
        >
          ★
        </button>
      ))}
    </span>
  );
}
