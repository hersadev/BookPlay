import { useState, type FormEvent } from 'react';
import { goalPace, MAX_GOAL, readingYears, yearStats, type NameCount } from '../engine/library';
import type { Library } from '../types';
import { Cover } from './Cover';
import { formatDuration, plural } from './format';
import { Modal } from './Modal';
import { Stars } from './Stars';
import { StreakCalendar } from './StreakCalendar';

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
  const [month, setMonth] = useState<number | null>(null);
  const st = yearStats(library, year, month);
  const yearRead = st.perMonth.reduce((a, b) => a + b, 0);
  const read = st.finished.length;
  const period = month === null ? `${year}` : `${MONTHS[month]} de ${year}`;
  const hasLog = library.log.length > 0;
  const pickYear = (y: number) => (setYear(y), setMonth(null));

  return (
    <Modal title="Estadísticas" onClose={onClose} wide>
      <div className="stats-view">
        <div className="chips year-chips" role="tablist" aria-label="Año">
          {years.map((y) => (
            <button key={y} type="button" role="tab" aria-selected={y === year} className={`chip${y === year ? ' is-on' : ''}`} onClick={() => pickYear(y)}>
              {y}
            </button>
          ))}
        </div>

        <GoalCard key={year} year={year} goal={st.goal} done={yearRead} now={now} onSetGoal={onSetGoal} />

        {year === now.getFullYear() && <StreakCalendar library={library} now={now} />}

        {yearRead + st.abandoned.length + st.pagesRead + st.secondsRead === 0 && month === null ? (
          <p className="stats-empty muted">
            {year > now.getFullYear() ? `Cuando empiece ${year} verás aquí tus lecturas.` : `En ${year} no terminaste ni dejaste ningún libro.`}
          </p>
        ) : (
          <>
            <MonthChart year={year} perMonth={st.perMonth} pagesPerMonth={hasLog ? st.pagesPerMonth : null} selected={month} onSelect={setMonth} />

            <div className="chips month-chips" role="tablist" aria-label="Periodo">
              <button type="button" role="tab" aria-selected={month === null} className={`chip chip--sm${month === null ? ' is-on' : ''}`} onClick={() => setMonth(null)}>
                Todo {year}
              </button>
              {MONTHS.map((name, i) => {
                const future = year > now.getFullYear() || (year === now.getFullYear() && i > now.getMonth());
                return (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    aria-selected={month === i}
                    className={`chip chip--sm${month === i ? ' is-on' : ''}`}
                    disabled={future}
                    onClick={() => setMonth(i)}
                  >
                    {name.slice(0, 3)}
                  </button>
                );
              })}
            </div>

            <ul className="tiles">
              <li>
                <strong>{fmt(read)}</strong>
                <span>{read === 1 ? 'libro leído' : 'libros leídos'}</span>
              </li>
              <li>
                <strong>{fmt(st.pagesRead || st.pages)}</strong>
                <span>{st.pagesRead ? 'páginas leídas' : 'páginas'}</span>
                {st.pagesRead ? (
                  <small>en {plural(st.readingDays, 'día', 'días')} de lectura</small>
                ) : (
                  st.withoutPages > 0 && <small>sin contar {plural(st.withoutPages, 'libro sin páginas', 'libros sin páginas')}</small>
                )}
              </li>
              {st.secondsRead > 0 && (
                <li>
                  <strong>{formatDuration(st.secondsRead)}</strong>
                  <span>leyendo</span>
                  <small>con el cronómetro</small>
                </li>
              )}
              {st.speed && (
                <li>
                  <strong>{fmt(st.speed.pagesPerHour)}</strong>
                  <span>páginas por hora</span>
                  <small>{fmt(Math.round((st.speed.seconds / st.speed.pages / 60) * 10) / 10)} min por página</small>
                </li>
              )}
              <li>
                <strong>{st.average === null ? '–' : st.average.toLocaleString('es-ES')}</strong>
                <span>{st.average === null ? 'sin puntuar' : '★ de media'}</span>
              </li>
              <li>
                <strong>{fmt(st.abandoned.length)}</strong>
                <span>{st.abandoned.length === 1 ? 'abandonado' : 'abandonados'}</span>
              </li>
            </ul>

            {read === 0 ? (
              <p className="stats-empty muted">{`En ${period} no terminaste ningún libro.`}</p>
            ) : (
              <div className="stats-cols">
                <GenresCard genres={st.genres} withoutGenre={st.withoutGenre} total={read} />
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
                {month === null && st.monthGenres.some((g, i) => g && st.perMonth[i] > 1) && (
                  <section className="stats-card">
                    <h3>Tu género de cada mes</h3>
                    <ul className="month-genres">
                      {st.monthGenres.map(
                        (g, i) =>
                          g && (
                            <li key={i}>
                              <button type="button" className="btn btn--link" onClick={() => setMonth(i)}>
                                {MONTHS[i]}
                              </button>
                              <span>{g}</span>
                            </li>
                          ),
                      )}
                    </ul>
                  </section>
                )}
                {st.best && (
                  <section className="stats-card best">
                    <h3>Tu mejor lectura{month === null ? '' : ` de ${MONTHS[month]}`}</h3>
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
            )}

            <div className="actions">
              <button type="button" className="btn btn--primary" onClick={() => onSummary(year)} disabled={yearRead === 0}>
                ✨ Crear el resumen de {year}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Géneros de los libros terminados, con una barra cada uno. */
function GenresCard({ genres, withoutGenre, total }: { genres: NameCount[]; withoutGenre: number; total: number }) {
  return (
    <section className="stats-card">
      <h3>{genres.length ? 'Lo que más lees' : 'Géneros'}</h3>
      {genres.length > 0 && (
        <ul className="genres">
          {genres.slice(0, 6).map((g, i) => (
            <li key={g.name} className={i === 0 ? 'is-top' : ''}>
              <span className="genre-name">{g.name}</span>
              <span className="genre-bar" aria-hidden="true">
                <span style={{ width: `${(g.books / genres[0].books) * 100}%` }} />
              </span>
              <span className="genre-count">{Math.round((g.books / total) * 100)} %</span>
            </li>
          ))}
        </ul>
      )}
      {withoutGenre > 0 && (
        <p className="muted small">
          {genres.length ? `${plural(withoutGenre, 'libro', 'libros')} sin género. ` : 'Tus libros aún no tienen género. '}
          Ponlo en la ficha de cada libro para saber qué lees más.
        </p>
      )}
    </section>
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

/**
 * Libros terminados (o páginas leídas) cada mes: columnas finas, con el valor del mes más alto
 * y el resto al pasar por encima. Al tocar un mes se ven sus estadísticas.
 */
function MonthChart({
  year,
  perMonth,
  pagesPerMonth,
  selected,
  onSelect,
}: {
  year: number;
  perMonth: number[];
  /** `null` si no hay diario de lectura: entonces solo se ven los libros. */
  pagesPerMonth: number[] | null;
  selected: number | null;
  onSelect: (month: number | null) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [unit, setUnit] = useState<'libros' | 'paginas'>('libros');
  const values = unit === 'paginas' && pagesPerMonth ? pagesPerMonth : perMonth;
  const say = (n: number) => (unit === 'paginas' && pagesPerMonth ? plural(n, 'página', 'páginas') : plural(n, 'libro', 'libros'));
  const max = Math.max(1, ...values);
  const top = values.indexOf(Math.max(...values));

  return (
    <section className="stats-card">
      <div className="card-head">
        <h3>{unit === 'paginas' && pagesPerMonth ? 'Páginas leídas por mes' : 'Libros leídos por mes'}</h3>
        {pagesPerMonth && (
          <div className="seg seg--sm" role="radiogroup" aria-label="Qué contar">
            {(['libros', 'paginas'] as const).map((u) => (
              <button key={u} type="button" role="radio" aria-checked={unit === u} className={unit === u ? 'is-on' : ''} onClick={() => setUnit(u)}>
                {u === 'libros' ? 'Libros' : 'Páginas'}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={`months${selected !== null ? ' has-pick' : ''}`} onMouseLeave={() => setHover(null)}>
        {values.map((n, i) => (
          <button
            key={i}
            type="button"
            className={`month${hover === i ? ' is-hover' : ''}${selected === i ? ' is-picked' : ''}`}
            aria-label={`${MONTHS[i]} de ${year}: ${say(n)}`}
            aria-pressed={selected === i}
            onClick={() => onSelect(selected === i ? null : i)}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
          >
            <span className="month-plot">
              {hover === i && (
                <span className="month-tip" role="tooltip">
                  {MONTHS[i]}: <strong>{say(n)}</strong>
                </span>
              )}
              {i === top && n > 0 && hover !== i && <span className="month-value">{fmt(n)}</span>}
              {n > 0 && <span className="month-bar" style={{ height: `${(n / max) * 100}%` }} />}
            </span>
            <span className="month-name" aria-hidden="true">
              {MONTHS[i][0].toUpperCase()}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
