import type { Book } from '../types';
import { Cover } from './Cover';
import { plural, readingFor } from './format';

interface Props {
  current: Book | undefined;
  candidates: number;
  onFinish: () => void;
  onAbandon: () => void;
  onOpen: (book: Book) => void;
  onDraw: () => void;
  onAdd: () => void;
}

export function NowReading({ current, candidates, onFinish, onAbandon, onOpen, onDraw, onAdd }: Props) {
  if (current) {
    return (
      <section className="hero hero--reading" aria-label="Lectura actual">
        <button type="button" className="hero-cover" onClick={() => onOpen(current)} aria-label={`Ver ${current.title}`}>
          <Cover title={current.title} author={current.author} cover={current.cover} />
        </button>
        <div className="hero-text">
          <p className="eyebrow">Ahora estás leyendo</p>
          <h2>{current.title}</h2>
          {current.author && <p className="hero-author">{current.author}</p>}
          <p className="muted">{readingFor(current.startedAt)}</p>
          <div className="hero-actions">
            <button type="button" className="btn btn--primary" onClick={onFinish}>
              ¡Lo he terminado!
            </button>
            <button type="button" className="btn btn--ghost" onClick={onAbandon}>
              Lo dejo
            </button>
          </div>
          <p className="muted small">Hasta que lo termines o lo dejes no se puede sortear otro.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="hero hero--draw" aria-label="Siguiente lectura">
      <div className="hero-dice" aria-hidden="true">🎲</div>
      <div className="hero-text">
        <p className="eyebrow">¿Cuál será tu próxima lectura?</p>
        {candidates > 0 ? (
          <>
            <h2>Deja que decida el azar</h2>
            <p className="muted">Tienes {plural(candidates, 'libro esperando', 'libros esperando')} en la estantería.</p>
            <div className="hero-actions">
              <button type="button" className="btn btn--primary btn--big" onClick={onDraw}>
                Decidir mi siguiente libro
              </button>
            </div>
          </>
        ) : (
          <>
            <h2>No hay libros por leer</h2>
            <p className="muted">Añade libros que tengas pendientes y podrás sortear el siguiente.</p>
            <div className="hero-actions">
              <button type="button" className="btn btn--primary" onClick={onAdd}>
                Añadir un libro
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
