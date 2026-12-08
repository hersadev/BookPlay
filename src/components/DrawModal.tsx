import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { fold, withAnyTag } from '../engine/library';
import type { Book } from '../types';
import { Cover } from './Cover';
import { plural } from './format';
import { Modal } from './Modal';

interface Props {
  candidates: Book[];
  /** Libros por leer que ahora están prestados (no entran). */
  lent: number;
  /** Hace el sorteo de verdad (y lo guarda); devuelve el libro elegido o null si falla. */
  onDraw: (excluded: string[]) => Book | null;
  onClose: () => void;
}

type Phase = { kind: 'choose' } | { kind: 'spin'; pick: Book; pool: Book[] } | { kind: 'done'; pick: Book };

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Etiquetas de los candidatos, sin repetir y en orden alfabético. */
function tagsOf(books: Book[]): string[] {
  const byKey = new Map<string, string>();
  for (const b of books) for (const t of b.tags) if (!byKey.has(fold(t))) byKey.set(fold(t), t);
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

export function DrawModal({ candidates, lent, onDraw, onClose }: Props) {
  // Cada sorteo empieza con todos dentro; los que se dejan fuera solo cuentan para esta vez.
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  // Si se eligen etiquetas, solo entran los libros que tengan alguna de ellas.
  const [only, setOnly] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const tags = tagsOf(candidates);
  const pool = withAnyTag(candidates, only);
  const included = pool.filter((b) => !excluded.has(b.id));

  const toggle = (id: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleTag = (tag: string) => setOnly((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));

  const start = () => {
    const inside = new Set(included.map((b) => b.id));
    const pick = onDraw(candidates.filter((b) => !inside.has(b.id)).map((b) => b.id));
    if (!pick) return;
    if (included.length < 2 || reducedMotion()) setPhase({ kind: 'done', pick });
    else setPhase({ kind: 'spin', pick, pool: included });
  };

  return (
    <Modal title={phase.kind === 'choose' ? '¿Qué leo ahora?' : 'Tu próxima lectura'} onClose={onClose} wide locked={phase.kind === 'spin'}>
      {phase.kind === 'choose' && (
        <div className="draw">
          <p>
            Entran en el sorteo <strong>{included.length}</strong> de {plural(candidates.length, 'libro', 'libros')} por leer. Toca un libro para dejarlo fuera
            esta vez.
          </p>
          {lent > 0 && (
            <p className="muted small">
              {lent === 1 ? 'Hay 1 libro prestado que no entra' : `Hay ${lent} libros prestados que no entran`} hasta que te lo devuelvan.
            </p>
          )}
          {tags.length > 0 && (
            <div className="draw-tags">
              <span className="small">Solo de:</span>
              <div className="chips chips--wrap">
                {tags.map((t) => (
                  <button key={t} type="button" className={`chip chip--tag${only.includes(t) ? ' is-on' : ''}`} aria-pressed={only.includes(t)} onClick={() => toggleTag(t)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="draw-tools">
            <button type="button" className="btn btn--link" onClick={() => setExcluded(new Set())}>
              Meter todos
            </button>
            <button type="button" className="btn btn--link" onClick={() => setExcluded(new Set(pool.map((b) => b.id)))}>
              Sacar todos
            </button>
          </div>
          <ul className="draw-list">
            {pool.map((b) => {
              const out = excluded.has(b.id);
              return (
                <li key={b.id}>
                  <button type="button" className={`draw-item${out ? ' is-out' : ''}`} aria-pressed={!out} onClick={() => toggle(b.id)}>
                    <Cover title={b.title} author={b.author} cover={b.cover} className="cover--xs" />
                    <span className="draw-text">
                      <strong>{b.title}</strong>
                      {b.author && <span className="muted">{b.author}</span>}
                    </span>
                    <span className="draw-check" aria-hidden="true">{out ? '' : '✓'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="muted small">Cuando salga un libro no podrás sortear otro hasta que lo termines o lo dejes.</p>
          <div className="actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="button" className="btn btn--primary btn--big" disabled={included.length === 0} onClick={start}>
              🎲 ¡Que decida el azar!
            </button>
          </div>
        </div>
      )}

      {phase.kind === 'spin' && <Spinner pool={phase.pool} pick={phase.pick} onEnd={() => setPhase({ kind: 'done', pick: phase.pick })} />}

      {phase.kind === 'done' && (
        <div className="draw-result">
          <Hearts />
          <Cover title={phase.pick.title} author={phase.pick.author} cover={phase.pick.cover} className="cover--lg pop" />
          <h3>{phase.pick.title}</h3>
          {phase.pick.author && <p className="muted">{phase.pick.author}</p>}
          <p>¡Ya tienes lectura! Disfrútala 💗</p>
          <button type="button" className="btn btn--primary btn--big" onClick={onClose}>
            ¡A leer!
          </button>
        </div>
      )}
    </Modal>
  );
}

/** Ruleta: pasa portadas cada vez más despacio y se para en el libro elegido. */
function Spinner({ pool, pick, onEnd }: { pool: Book[]; pick: Book; onEnd: () => void }) {
  const [shown, setShown] = useState(pool[0]);
  const end = useRef(onEnd);
  end.current = onEnd;

  useEffect(() => {
    const steps = 22;
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      i++;
      if (i >= steps) {
        setShown(pick);
        timer = setTimeout(() => end.current(), 650);
        return;
      }
      setShown(pool[(i + Math.floor(Math.random() * pool.length)) % pool.length]);
      timer = setTimeout(tick, 60 + i * i * 0.9);
    };
    timer = setTimeout(tick, 60);
    return () => clearTimeout(timer);
  }, [pool, pick]);

  return (
    <div className="spinner-stage" aria-live="polite">
      <div className="spinner-card" key={shown.id}>
        <Cover title={shown.title} author={shown.author} cover={shown.cover} className="cover--lg" />
      </div>
      <p className="muted">Barajando tu estantería…</p>
    </div>
  );
}

function Hearts() {
  return (
    <div className="hearts" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => (
        <span key={i} style={{ '--i': i } as CSSProperties}>
          {['💗', '✨', '🌸', '💜'][i % 4]}
        </span>
      ))}
    </div>
  );
}
