import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  /** Durante el sorteo no se cierra pulsando fuera, para no perderse el resultado. */
  locked?: boolean;
}

export function Modal({ title, onClose, children, wide, locked }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    // Solo se enfoca un campo si lo pide (data-autofocus): en el móvil, enfocar abre el teclado.
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus]');
    (first ?? box.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) close.current();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
      prev?.focus?.();
    };
  }, [locked]);

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && !locked && onClose()}>
      <div className={`modal${wide ? ' modal--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
        <header className="modal-head">
          <h2>{title}</h2>
          {!locked && (
            <button type="button" className="modal-x" onClick={onClose} aria-label="Cerrar">
              ×
            </button>
          )}
        </header>
        {children}
      </div>
    </div>
  );
}
