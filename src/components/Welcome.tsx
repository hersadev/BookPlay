import { useState, type FormEvent } from 'react';
import { MAX_NAME, segun, TRATOS } from '../engine/library';
import type { Trato } from '../types';
import { ModeChoice } from './SimpleMode';

interface Props {
  initial?: string;
  initialTrato?: Trato | null;
  /**
   * `nuevo`: primera vez, se bautiza la biblioteca.
   * `editar`: desde el menú, con botón de cancelar.
   * `preguntar`: biblioteca de antes de que existiera el trato; se pregunta una vez.
   */
  mode?: 'nuevo' | 'editar' | 'preguntar';
  /** `simple` solo llega en el alta (`nuevo`), que es donde se elige el modo. */
  onDone: (name: string, trato: Trato, simple?: boolean) => void;
  onCancel?: () => void;
}

const TRATO_LABEL: Record<Trato, string> = { femenino: 'Lectora', masculino: 'Lector', neutro: 'Sin género' };

const HELLO: Record<Trato, string> = {
  femenino: '¡Hola, lectora!',
  masculino: '¡Hola, lector!',
  neutro: '¡Hola, amante de los libros!',
};

/** Nombre de la biblioteca y cómo quiere que se le hable. Sirve para el alta y para cambiarlos. */
export function Welcome({ initial = '', initialTrato = null, mode = 'nuevo', onDone, onCancel }: Props) {
  const [name, setName] = useState(initial);
  const [trato, setTrato] = useState<Trato | null>(initialTrato);
  const [simple, setSimple] = useState<boolean | null>(null);
  const clean = name.trim();
  const isNew = mode === 'nuevo';
  const ready = Boolean(clean && trato && (!isNew || simple !== null));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!clean || !trato) return;
    if (!isNew) onDone(clean, trato);
    else if (simple !== null) onDone(clean, trato, simple);
  };

  const title = mode === 'editar' ? 'Tu nombre y trato' : trato ? segun(trato, HELLO) : '¡Hola!';
  const intro =
    mode === 'editar'
      ? '¿Cómo quieres que se llame tu biblioteca?'
      : mode === 'preguntar'
        ? 'Una pregunta rápida antes de seguir.'
        : 'Vamos a montar tu biblioteca. ¿Cómo te llamas?';

  return (
    <main className="welcome">
      <form className="welcome-card" onSubmit={submit}>
        <div className="welcome-books" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <h1>{title}</h1>
        <p>{intro}</p>
        {mode !== 'preguntar' && (
          <>
            <input
              className="welcome-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tu nombre"
              maxLength={MAX_NAME}
              autoFocus
              aria-label="Tu nombre"
            />
            {clean && (
              <p className="welcome-preview">
                La biblioteca de <em>{clean}</em>
              </p>
            )}
          </>
        )}
        <fieldset className="segmented welcome-trato">
          <legend>¿Cómo quieres que te hable?</legend>
          {TRATOS.map((t) => (
            <label key={t} className={trato === t ? 'is-on' : ''}>
              <input type="radio" name="trato" checked={trato === t} onChange={() => setTrato(t)} />
              {TRATO_LABEL[t]}
            </label>
          ))}
        </fieldset>
        {isNew && <ModeChoice value={simple} onChange={setSimple} />}
        <p className="muted small">Puedes cambiarlo cuando quieras desde el menú ⋯</p>
        <button type="submit" className="btn btn--primary btn--big" disabled={!ready}>
          {mode === 'nuevo' ? 'Abrir mi biblioteca' : mode === 'preguntar' ? 'Seguir' : 'Guardar'}
        </button>
        {onCancel && (
          <button type="button" className="btn btn--link" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </form>
    </main>
  );
}
