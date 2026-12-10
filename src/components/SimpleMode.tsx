import { useState } from 'react';
import { Modal } from './Modal';

const OPTIONS: { simple: boolean; icon: string; title: string; text: string }[] = [
  {
    simple: true,
    icon: '🎲',
    title: 'Sencilla',
    text: 'Apuntar mis libros y que el azar elija el siguiente. Nada más.',
  },
  {
    simple: false,
    icon: '📚',
    title: 'Completa',
    text: 'Además, progreso, cronómetro, rachas, estadísticas, logros, deseos y citas.',
  },
];

interface ChoiceProps {
  value: boolean | null;
  onChange: (simple: boolean) => void;
  legend?: string;
}

/** Las dos formas de usar la app, como tarjetas para elegir una. Sirve en el alta y en el aviso. */
export function ModeChoice({ value, onChange, legend = '¿Cómo la vas a usar?' }: ChoiceProps) {
  return (
    <fieldset className="mode-choice">
      <legend>{legend}</legend>
      {OPTIONS.map((o) => (
        <label key={o.title} className={value === o.simple ? 'is-on' : ''}>
          <input type="radio" name="simple" checked={value === o.simple} onChange={() => onChange(o.simple)} />
          <span className="mode-choice-icon" aria-hidden="true">
            {o.icon}
          </span>
          <span className="mode-choice-text">
            <strong>{o.title}</strong>
            <span className="muted small">{o.text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

interface ModalProps {
  /** El modo de ahora; `null` si nunca se ha elegido (el aviso a quien ya tenía biblioteca). */
  current: boolean | null;
  onChoose: (simple: boolean) => void;
  onClose: () => void;
}

/**
 * Elegir entre el modo sencillo y el completo. Sale una vez, sola, a quien ya tenía biblioteca
 * antes de existir el modo sencillo, y desde el menú ⋯ cuando se quiera cambiar.
 */
export function SimpleModeModal({ current, onChoose, onClose }: ModalProps) {
  const first = current === null;
  // En el aviso no hay nada marcado: así se decide de verdad en lugar de darle a «Listo».
  const [value, setValue] = useState<boolean | null>(current);

  return (
    <Modal title={first ? '¡Novedad! Modo sencillo' : 'Modo sencillo'} onClose={onClose}>
      <div className="simple-mode">
        <p>
          {first
            ? '¿Solo quieres apuntar tus libros y que el azar elija cuál leer después? Ahora puedes quitar todo lo demás para que la app quede más limpia.'
            : 'Elige cuánto quieres ver en la app.'}
        </p>
        <ModeChoice value={value} onChange={setValue} legend="¿Cómo quieres usar BookPlay?" />
        <p className="muted small">
          No se borra nada: tus páginas, tiempos, citas y deseos siguen guardados y vuelven a verse si pasas a la completa. Puedes cambiarlo cuando quieras desde el menú ⋯
        </p>
        <div className="actions">
          {first && (
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Ahora no
            </button>
          )}
          <button type="button" className="btn btn--primary" disabled={value === null} onClick={() => value !== null && onChoose(value)}>
            {value === null ? 'Elige una' : value === current ? 'Listo' : value ? 'Usar la sencilla' : 'Usar la completa'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
