import { useState } from 'react';
import { dayKey, pagesByDay, secondsByDay, streak } from '../engine/library';
import type { Library } from '../types';
import { formatDuration, plural } from './format';

interface Props {
  library: Library;
  now: Date;
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const fmt = (n: number) => n.toLocaleString('es-ES');

/**
 * Racha de lectura: días seguidos apuntando páginas y un calendario del mes, con cada día
 * más o menos coloreado según lo que leíste. Al tocar un día se ve qué libros fueron.
 */
export function StreakCalendar({ library, now }: Props) {
  const days = pagesByDay(library);
  const times = secondsByDay(library);
  const st = streak(library, now);
  const today = dayKey(now);
  const [shown, setShown] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [picked, setPicked] = useState<string | null>(null);

  // No se va más atrás del primer mes con lecturas ni más adelante del actual.
  const first = library.log[0]?.date;
  const minIndex = first ? Number(first.slice(0, 4)) * 12 + Number(first.slice(5, 7)) - 1 : now.getFullYear() * 12 + now.getMonth();
  const maxIndex = now.getFullYear() * 12 + now.getMonth();
  const index = shown.y * 12 + shown.m;
  const go = (delta: number) => {
    const i = Math.min(maxIndex, Math.max(minIndex, index + delta));
    setShown({ y: Math.floor(i / 12), m: i % 12 });
    setPicked(null);
  };

  const count = new Date(shown.y, shown.m + 1, 0).getDate();
  const offset = (new Date(shown.y, shown.m, 1).getDay() + 6) % 7;
  const cells = Array.from({ length: count }, (_, i) => dayKey(new Date(shown.y, shown.m, i + 1, 12)));
  const monthPages = cells.reduce((n, d) => n + (days.get(d) ?? 0), 0);
  const monthDays = cells.filter((d) => days.has(d)).length;
  const max = Math.max(1, ...cells.map((d) => days.get(d) ?? 0));
  // Un día con solo cronómetro (0 páginas) también se colorea: leíste.
  const level = (d: string) => (days.has(d) ? Math.max(1, Math.ceil(((days.get(d) ?? 0) / max) * 4)) : 0);

  const title = (id: string) => library.books.find((b) => b.id === id)?.title ?? 'Un libro que ya no está';
  const pickedEntries = picked ? library.log.filter((e) => e.date === picked) : [];

  let headline: string;
  if (st.current === 0) headline = st.best ? 'Sin racha ahora mismo' : 'Empieza tu racha';
  else headline = `${plural(st.current, 'día', 'días')} seguidos`;
  let note: string;
  if (st.current === 0) note = st.best ? `Tu mejor racha fue de ${plural(st.best, 'día', 'días')}. Apunta lo que leas hoy para empezar otra.` : 'Apunta las páginas que lees cada día y verás aquí tu racha.';
  else if (!st.today) note = 'Aún no has apuntado nada hoy: ¡no la pierdas!';
  else note = st.best > st.current ? `Tu mejor racha: ${plural(st.best, 'día', 'días')}.` : '¡Es tu mejor racha! 🎉';

  return (
    <section className="stats-card streak" aria-label="Racha de lectura">
      <div className="streak-head">
        <span className={`streak-flame${st.current ? '' : ' is-off'}`} aria-hidden="true">
          🔥
        </span>
        <div>
          <h3>{headline}</h3>
          <p className="muted small">{note}</p>
        </div>
      </div>

      <div className="cal-nav">
        <button type="button" className="btn btn--icon btn--sm" onClick={() => go(-1)} disabled={index <= minIndex} aria-label="Mes anterior">
          ‹
        </button>
        <strong>
          {MONTHS[shown.m]} {shown.y}
        </strong>
        <button type="button" className="btn btn--icon btn--sm" onClick={() => go(1)} disabled={index >= maxIndex} aria-label="Mes siguiente">
          ›
        </button>
      </div>

      <div className="cal" role="grid" aria-label={`Días de lectura de ${MONTHS[shown.m]} de ${shown.y}`}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="cal-wd" aria-hidden="true">
            {w}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`x${i}`} aria-hidden="true" />
        ))}
        {cells.map((d, i) => {
          const pages = days.get(d) ?? 0;
          const future = d > today;
          // Los días seguidos se unen con una franja, para que la racha se vea de un vistazo.
          const joinsPrev = days.has(d) && i > 0 && days.has(cells[i - 1]) && (i + offset) % 7 !== 0;
          const time = times.get(d);
          const read = [pages ? `${fmt(pages)} páginas` : '', time ? formatDuration(time) : ''].filter(Boolean).join(', ');
          const label = `${i + 1} de ${MONTHS[shown.m]}: ${read || (future ? 'aún no ha llegado' : 'sin lectura')}`;
          return (
            <button
              key={d}
              type="button"
              className={`cal-day lv-${level(d)}${d === today ? ' is-today' : ''}${joinsPrev ? ' is-joined' : ''}${picked === d ? ' is-picked' : ''}`}
              disabled={future}
              aria-label={label}
              title={label}
              aria-pressed={picked === d}
              onClick={() => setPicked(picked === d ? null : d)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>

      {picked ? (
        <div className="cal-detail" role="status">
          <strong>
            {Number(picked.slice(8))} de {MONTHS[Number(picked.slice(5, 7)) - 1]}
          </strong>
          {pickedEntries.length ? (
            <ul>
              {pickedEntries.map((e) => (
                <li key={e.bookId}>
                  <span>{title(e.bookId)}</span>
                  <span className="muted">{[e.pages ? plural(e.pages, 'página', 'páginas') : '', e.seconds ? formatDuration(e.seconds) : ''].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <span className="muted"> · no apuntaste nada este día</span>
          )}
        </div>
      ) : (
        <p className="muted small cal-sum">
          {monthDays
            ? `En ${MONTHS[shown.m]}: ${plural(monthPages, 'página', 'páginas')} en ${plural(monthDays, 'día', 'días')} de lectura.`
            : `En ${MONTHS[shown.m]} aún no has apuntado lecturas.`}
        </p>
      )}
    </section>
  );
}
