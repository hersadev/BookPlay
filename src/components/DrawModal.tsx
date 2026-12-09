import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DRAW_CHANCES, fold, LENGTHS, MAX_TICKETS, tickets, withAnyTag, withLength, type Length } from '../engine/library';
import type { Book } from '../types';
import { Cover } from './Cover';
import { plural, seriesLabel } from './format';
import { Modal } from './Modal';

interface Props {
  candidates: Book[];
  /** Libros por leer que ahora están prestados (no entran). */
  lent: number;
  /** Tomos de sagas que esperan a que leas el anterior (no entran). */
  waiting: Book[];
  /**
   * Hace el sorteo de verdad (y lo guarda); devuelve el libro elegido o null si falla.
   * Con `weighted`, los libros que llevan más tiempo esperando tienen más papeletas.
   */
  onDraw: (excluded: string[], weighted: boolean) => Book | null;
  /** Devuelve el libro sorteado a «por leer» y sortea otro (sin repetir); null si falla. */
  onRedraw: (excluded: string[], weighted: boolean) => Book | null;
  onClose: () => void;
}

/** Una tirada: el libro que ha salido, los que entraban y los que ya se han descartado. */
interface Round {
  pick: Book;
  /** Los que entraban en el sorteo al empezar. */
  pool: Book[];
  /** Ids de los candidatos que se dejaron fuera al empezar. */
  outside: string[];
  /** Ids de los libros que salieron antes y se rechazaron. */
  rejected: string[];
  /** Si el sorteo da más papeletas a los olvidados (se mantiene en las otras oportunidades). */
  weighted: boolean;
}

type Phase = { kind: 'choose' } | ({ kind: 'spin' | 'done' } & Round);

const LENGTH_LABEL: Record<Length, string> = {
  corto: `Corto · menos de ${LENGTHS.corto.max + 1} págs.`,
  medio: `Medio · ${LENGTHS.medio.min}–${LENGTHS.medio.max}`,
  largo: `Largo · más de ${LENGTHS.largo.min - 1}`,
};

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Etiquetas de los candidatos, sin repetir y en orden alfabético. */
function tagsOf(books: Book[]): string[] {
  const byKey = new Map<string, string>();
  for (const b of books) for (const t of b.tags) if (!byKey.has(fold(t))) byKey.set(fold(t), t);
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

export function DrawModal({ candidates, lent, waiting, onDraw, onRedraw, onClose }: Props) {
  // Cada sorteo empieza con todos dentro; los que se dejan fuera solo cuentan para esta vez.
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  // Si se eligen etiquetas, solo entran los libros que tengan alguna de ellas.
  const [only, setOnly] = useState<string[]>([]);
  // Largo del libro: «algo corto», «algo largo»… Sin elegir, entran todos (también los que no tienen páginas).
  const [length, setLength] = useState<Length | null>(null);
  const [weighted, setWeighted] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const tags = tagsOf(candidates);
  const tagged = withAnyTag(candidates, only);
  const pool = withLength(tagged, length);
  const included = pool.filter((b) => !excluded.has(b.id));
  const withPages = tagged.filter((b) => b.pages !== null).length;
  const noPages = tagged.length - withPages;
  const now = new Date();

  const toggle = (id: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleTag = (tag: string) => setOnly((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));

  const spin = (round: Round) => {
    const left = round.pool.filter((b) => !round.rejected.includes(b.id));
    setPhase({ kind: left.length < 2 || reducedMotion() ? 'done' : 'spin', ...round });
  };

  const start = () => {
    const inside = new Set(included.map((b) => b.id));
    const outside = candidates.filter((b) => !inside.has(b.id)).map((b) => b.id);
    const pick = onDraw(outside, weighted);
    if (pick) spin({ pick, pool: included, outside, rejected: [], weighted });
  };

  // Otra oportunidad: el que ha salido no se repite en la siguiente tirada.
  const again = (round: Round) => {
    const rejected = [...round.rejected, round.pick.id];
    const pick = onRedraw([...round.outside, ...rejected], round.weighted);
    if (pick) spin({ ...round, pick, rejected });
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
          {waiting.length > 0 && (
            <p className="muted small">
              {waiting.length === 1
                ? `«${waiting[0].title}» no entra hasta que leas el tomo anterior de «${waiting[0].series!.name}».`
                : `${waiting.length} tomos de sagas no entran hasta que leas el anterior.`}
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
          {withPages > 0 && (
            <div className="draw-tags">
              <span className="small">Largo:</span>
              <div className="chips chips--wrap">
                <button type="button" className={`chip chip--sm${length === null ? ' is-on' : ''}`} aria-pressed={length === null} onClick={() => setLength(null)}>
                  Cualquiera
                </button>
                {(Object.keys(LENGTHS) as Length[]).map((l) => {
                  const n = withLength(tagged, l).length;
                  return (
                    <button
                      key={l}
                      type="button"
                      className={`chip chip--sm${length === l ? ' is-on' : ''}`}
                      aria-pressed={length === l}
                      disabled={n === 0 && length !== l}
                      onClick={() => setLength(length === l ? null : l)}
                    >
                      {LENGTH_LABEL[l]} <span className="chip-count">{n}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {length && noPages > 0 && (
            <p className="muted small">
              {noPages === 1 ? 'Hay 1 libro sin páginas apuntadas que no entra' : `Hay ${noPages} libros sin páginas apuntadas que no entran`} con este filtro.
            </p>
          )}
          {candidates.length > 1 && (
            <label className={`draw-option${weighted ? ' is-on' : ''}`}>
              <input type="checkbox" checked={weighted} onChange={(e) => setWeighted(e.target.checked)} />
              <span>
                <strong>🎟️ Más papeletas para los olvidados</strong>
                <span className="muted small">Cada medio año en tu estantería suma una papeleta, hasta {MAX_TICKETS}.</span>
              </span>
            </label>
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
              const n = tickets(b, now);
              const saga = seriesLabel(b.series);
              return (
                <li key={b.id}>
                  <button type="button" className={`draw-item${out ? ' is-out' : ''}`} aria-pressed={!out} onClick={() => toggle(b.id)}>
                    <Cover title={b.title} author={b.author} cover={b.cover} className="cover--xs" />
                    <span className="draw-text">
                      <strong>{b.title}</strong>
                      {(b.author || saga) && <span className="muted">{[b.author, saga].filter(Boolean).join(' · ')}</span>}
                    </span>
                    {weighted && !out && (
                      <span className="draw-tickets" title={plural(n, 'papeleta', 'papeletas')} aria-label={plural(n, 'papeleta', 'papeletas')}>
                        🎟️{n > 1 ? `×${n}` : ''}
                      </span>
                    )}
                    <span className="draw-check" aria-hidden="true">{out ? '' : '✓'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="muted small">
            Tienes {DRAW_CHANCES} oportunidades: si no te convence el que sale, puedes girar otra vez, pero el último se queda sí o sí. Luego no podrás girar la
            ruleta otra vez hasta que lo termines o lo dejes (los que elijas tú, sí puedes empezarlos cuando quieras).
          </p>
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

      {phase.kind === 'spin' && (
        <Spinner
          key={phase.rejected.length}
          pool={phase.pool.filter((b) => !phase.rejected.includes(b.id))}
          pick={phase.pick}
          last={phase.rejected.length + 1 === DRAW_CHANCES}
          onEnd={() => setPhase({ ...phase, kind: 'done' })}
        />
      )}

      {phase.kind === 'done' && <Result round={phase} onAgain={() => again(phase)} onClose={onClose} />}
    </Modal>
  );
}

/** El libro que ha salido y, si quedan, la opción de girar otra vez. */
function Result({ round, onAgain, onClose }: { round: Round; onAgain: () => void; onClose: () => void }) {
  const { pick } = round;
  const chancesLeft = DRAW_CHANCES - round.rejected.length - 1;
  const othersLeft = round.pool.filter((b) => b.id !== pick.id && !round.rejected.includes(b.id)).length;
  const canRetry = chancesLeft > 0 && othersLeft > 0;
  return (
    <div className="draw-result">
      <Hearts />
      <Cover key={pick.id} title={pick.title} author={pick.author} cover={pick.cover} className="cover--lg pop" />
      <h3>{pick.title}</h3>
      {pick.author && <p className="muted">{pick.author}</p>}
      {canRetry ? (
        <p>
          ¿No te convence? Te {chancesLeft === 1 ? 'queda 1 oportunidad' : `quedan ${chancesLeft} oportunidades`}
          {chancesLeft === 1 ? ': lo que salga después se queda sí o sí.' : '.'}
        </p>
      ) : round.rejected.length > 0 ? (
        <p>{chancesLeft === 0 ? 'Era tu última oportunidad: este se queda sí o sí 😉' : 'No quedaban más libros en el sorteo: este se queda 😉'}</p>
      ) : (
        <p>¡Ya tienes lectura! Disfrútala 💗</p>
      )}
      <div className="actions">
        {canRetry && (
          <button type="button" className="btn btn--ghost" onClick={onAgain}>
            🎲 Otra oportunidad
          </button>
        )}
        <button type="button" className="btn btn--primary btn--big" onClick={onClose}>
          ¡A leer!
        </button>
      </div>
    </div>
  );
}

/** Ruleta: pasa portadas cada vez más despacio y se para en el libro elegido. */
function Spinner({ pool, pick, last, onEnd }: { pool: Book[]; pick: Book; last: boolean; onEnd: () => void }) {
  // La baraja y el ganador se fijan al montar (cada tirada monta una ruleta nueva con su key),
  // así un re-render del padre a mitad de giro no la reinicia.
  const [deck] = useState(() => ({ pool, pick }));
  const [shown, setShown] = useState(pool[0]);
  const end = useRef(onEnd);
  end.current = onEnd;

  useEffect(() => {
    const { pool, pick } = deck;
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
  }, [deck]);

  return (
    <div className="spinner-stage" aria-live="polite">
      <div className="spinner-card" key={shown.id}>
        <Cover title={shown.title} author={shown.author} cover={shown.cover} className="cover--lg" />
      </div>
      <p className="muted">{last ? 'Última oportunidad… ¡este se queda!' : 'Barajando tu estantería…'}</p>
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
