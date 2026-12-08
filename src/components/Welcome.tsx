import { useState, type FormEvent } from 'react';
import { MAX_NAME } from '../engine/library';

interface Props {
  initial?: string;
  onDone: (name: string) => void;
  onCancel?: () => void;
}

/** Primera pantalla: el nombre con el que se bautiza la biblioteca. También sirve para cambiarlo. */
export function Welcome({ initial = '', onDone, onCancel }: Props) {
  const [name, setName] = useState(initial);
  const clean = name.trim();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (clean) onDone(clean);
  };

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
        <h1>{onCancel ? 'Cambia el nombre' : '¡Hola, lectora!'}</h1>
        <p>{onCancel ? '¿Cómo quieres que se llame tu biblioteca?' : 'Vamos a montar tu biblioteca. ¿Cómo te llamas?'}</p>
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
        <button type="submit" className="btn btn--primary btn--big" disabled={!clean}>
          {onCancel ? 'Guardar' : 'Abrir mi biblioteca'}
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
