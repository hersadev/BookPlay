import { useState, type FormEvent } from 'react';
import { goalPace, MAX_GOAL, readingYears, yearStats } from '../engine/library';
import type { Library } from '../types';
import { Cover } from './Cover';
import { plural } from './format';
import { Modal } from './Modal';
import { Stars } from './Stars';

interface Props {
  library: Library;
  /** Devuelve `true` si se ha guardado. */
  onSetGoal: (year: number, books: number | null) => boolean;
  onSummary: (year: number) => void;
  onClose: () => void;
  initialYear?: number;
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fmt = (n: number) => n.toLocaleString('es-ES');

export function StatsModal({ library, onSetGoal, onSummary, onClose, initialYear }: Props) {
  const now = new Date();
  // El año que viene también sale, para poder ponerse el reto antes de que empiece.
  const years = [...new Set([now.getFullYear() + 1, ...readingYears(library, now)])].sort((a, b) => b - a);
  const [year, setYear] = useState(initialYear ?? now.getFullYear());
  const st = yearStats(library, year);
  const read = st.finished.length;

  return (
    <Modal title="Estadísticas" onClose={onClose} wide>
      <div className="stats-view">
        <div className="chips year-chips" role="tablist" aria-label="Año">
          {years.map((y) => (
            <button key={y} type="button" role="tab" aria-selected={y === year} className={`chip${y === year ? ' is-on' : ''}`} onClick={() => setYear(y)}>
              {y}
            </button>
          ))}
        </div>

        <GoalCard key={year} year={year} goal={st.goal} done={read} now={now} onSetGoal={onSetGoal} />

        {read + st.abandoned.length === 0 ? (
          <p className="stats-empty muted">
            {year > now.getFullYear() ? `Cuando empiece ${year} verás aquí tus lecturas.` : `En ${year} no terminaste ni dejaste ningún libro.`}
          </p>
        ) : (
          <>
            <ul className="tiles">
              <li>
                <strong>{fmt(read)}</strong>
                <span>{read === 1 ? 'libro leído' : 'libros leídos'}</span>
              </li>
              <li>
                <strong>{fmt(st.pages)}</strong>
                <span>páginas</span>
                {st.withoutPages > 0 && <small>sin contar {plural(st.withoutPages, 'libro sin páginas', 'libros sin páginas')}</small>}
              </li>
              <li>
                <strong>{st.average === null ? '–' : st.average.toLocaleString('es-ES')}</strong>
                <span>{st.average === null ? 'sin puntuar' : '★ de media'}</span>
              </li>
              <li>
                <strong>{fmt(st.abandoned.length)}</strong>
                <span>{st.abandoned.length === 1 ? 'abandonado' : 'abandonados'}</span>
              </li>
            </ul>

            <MonthChart year={year} perMonth={st.perMonth} />

            <div className="stats-cols">
              {st.authors.length > 0 && (
                <section className="stats-card">
                  <h3>{st.authors.length === 1 ? 'Autor favorito' : 'Autores favoritos'}</h3>
                  <ol className="authors">
                    {st.authors.map((a) => (
                      <li key={a.name}>
                        <span>{a.name}</span>
                        <span className="muted">{plural(a.books, 'libro', 'libros')}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {st.best && (
                <section className="stats-card best">
                  <h3>Tu mejor lectura</h3>
                  <div className="best-book">
                    <Cover title={st.best.title} author={st.best.author} cover={st.best.cover} className="cover--sm" />
                    <div>
                      <strong>{st.best.title}</strong>
                      {st.best.author && <span className="muted">{st.best.author}</span>}
                      <Stars value={st.best.rating} />
                    </div>
                  </div>
                </section>
              )}
            </div>

            <div className="actions">
              <button type="button" className="btn btn--primary" onClick={() => onSummary(year)} disabled={read === 0}>
                ✨ Crear el resumen de {year}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

interface GoalProps {
  year: number;
  goal: number | null;
  done: number;
  now: Date;
  onSetGoal: (year: number, books: number | null) => boolean;
}

function GoalCard({ year, goal, done, now, onSetGoal }: GoalProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(goal ? String(goal) : '24');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (onSetGoal(year, Number(value))) setEditing(false);
  };

  if (editing || goal === null) {
    const past = year < now.getFullYear();
    return (
      <form className="goal goal--form" onSubmit={submit}>
        <div>
          <h3>🎯 Reto {year}</h3>
          <p className="muted small">
            {past ? `¿Cuántos libros querías leer en ${year}?` : `¿Cuántos libros quieres leer en ${year}?`}
          </p>
        </div>
        <label className="goal-input">
          <input type="number" inputMode="numeric" min={1} max={MAX_GOAL} value={value} onChange={(e) => setValue(e.target.value)} aria-label={`Libros del reto ${year}`} />
          <span>libros</span>
        </label>
        <div className="goal-buttons">
          <button type="submit" className="btn btn--primary btn--sm">
            {goal === null ? 'Ponerme el reto' : 'Guardar'}
          </button>
          {editing && (
            <button type="button" className="btn btn--link" onClick={() => setEditing(false)}>
              Cancelar
            </button>
          )}
        </div>
      </form>
    );
  }

  const pace = goalPace(goal, done, year, now);
  const ratio = Math.min(1, done / goal);
  const percent = Math.floor((done / goal) * 100);
  let note: string;
  if (done >= goal) note = done > goal ? `¡Reto superado, con ${plural(done - goal, 'libro', 'libros')} de más! 🎉` : '¡Reto cumplido! 🎉';
  else if (pace === null) note = `Empieza el 1 de enero. ¡Ánimo!`;
  else if (year < now.getFullYear()) note = `Te faltaron ${plural(goal - done, 'libro', 'libros')}.`;
  else {
    const p = Math.round(pace);
    note = p > 0 ? `Vas ${plural(p, 'libro', 'libros')} por delante del ritmo 💪` : p < 0 ? `Vas ${plural(-p, 'libro', 'libros')} por detrás del ritmo` : 'Vas justo al ritmo del reto';
  }

  return (
    <section className="goal" aria-label={`Reto ${year}`}>
      <Ring ratio={ratio} label={`${percent} %`} />
      <div className="goal-text">
        <p className="eyebrow">Reto {year}</p>
        <h3>
          {done} de {plural(goal, 'libro', 'libros')}
        </h3>
        <p className="muted">{note}</p>
        <div className="goal-buttons">
          <button type="button" className="btn btn--soft btn--sm" onClick={() => (setValue(String(goal)), setEditing(true))}>
            Cambiar reto
          </button>
          <button type="button" className="btn btn--link" onClick={() => onSetGoal(year, null)}>
            Quitar
          </button>
        </div>
      </div>
    </section>
  );
}

/** Anillo de progreso del reto. */
function Ring({ ratio, label }: { ratio: number; label: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 128 128" role="img" aria-label={`Reto completado al ${label}`}>
      <defs>
        <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--accent-2)' }} />
          <stop offset="1" style={{ stopColor: 'var(--second)' }} />
        </linearGradient>
      </defs>
      <circle cx="64" cy="64" r={r} className="ring-track" />
      {ratio > 0 && (
        <circle cx="64" cy="64" r={r} className="ring-fill" stroke="url(#ring-grad)" strokeDasharray={`${c * ratio} ${c}`} transform="rotate(-90 64 64)" />
      )}
      <text x="64" y="64" className="ring-label" textAnchor="middle" dominantBaseline="central">
        {label}
      </text>
    </svg>
  );
}

/** Libros terminados cada mes: columnas finas, con el valor del mes más alto y el resto al pasar por encima. */
function MonthChart({ year, perMonth }: { year: number; perMonth: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...perMonth);
  const top = perMonth.indexOf(Math.max(...perMonth));

  return (
    <section className="stats-card">
      <h3>Libros leídos por mes</h3>
      <div className="months" onMouseLeave={() => setHover(null)}>
        {perMonth.map((n, i) => (
          <div
            key={i}
            className={`month${hover === i ? ' is-hover' : ''}`}
            tabIndex={0}
            aria-label={`${MONTHS[i]} de ${year}: ${plural(n, 'libro', 'libros')}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
          >
            <div className="month-plot">
              {hover === i && (
                <span className="month-tip" role="tooltip">
                  {MONTHS[i]}: <strong>{plural(n, 'libro', 'libros')}</strong>
                </span>
              )}
              {i === top && n > 0 && hover !== i && <span className="month-value">{n}</span>}
              {n > 0 && <span className="month-bar" style={{ height: `${(n / max) * 100}%` }} />}
            </div>
            <span className="month-name" aria-hidden="true">
              {MONTHS[i][0].toUpperCase()}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
