import { useState } from 'react';
import { booksByDay, dayKey } from '../engine/library';
import type { Book, Library, ReadingDay } from '../types';
import { Cover } from './Cover';
import { formatDuration, plural } from './format';
import { Modal } from './Modal';

interface Props {
  library: Library;
  onOpen: (book: Book) => void;
  onClose: () => void;
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const fmt = (n: number) => n.toLocaleString('es-ES');

/** Lo de un día: lo apuntado de cada libro (el que más, primero) y los libros que terminaste. */
interface Day {
  entries: ReadingDay[];
  finished: Book[];
}

const monthIndex = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;

/** Portadas que caben en un día: con más libros, la última casilla es «+N». */
const MAX_COVERS = 4;

/**
 * Calendario de lecturas: cada día lleva las portadas de los libros que leíste (la del que más,
 * primero y más grande) y una banderita si terminaste alguno. Al tocar un día se ven todos.
 */
export function ReadingCalendar({ library, onOpen, onClose }: Props) {
  const now = new Date();
  const today = dayKey(now);
  const byDay = booksByDay(library);
  const find = (id: string) => library.books.find((b) => b.id === id);

  const days = new Map<string, Day>();
  for (const [date, entries] of byDay) days.set(date, { entries, finished: [] });
  for (const b of library.books) {
    if (b.status !== 'terminado' || !b.endedAt) continue;
    const date = dayKey(new Date(b.endedAt));
    const d = days.get(date) ?? { entries: [], finished: [] };
    d.finished.push(b);
    days.set(date, d);
  }

  const keys = [...days.keys()].sort();
  const maxIndex = now.getFullYear() * 12 + now.getMonth();
  const minIndex = keys.length ? Math.min(maxIndex, monthIndex(keys[0])) : maxIndex;
  const [index, setIndex] = useState(maxIndex);
  const [picked, setPicked] = useState<string | null>(null);
  const y = Math.floor(index / 12);
  const m = index % 12;
  const go = (delta: number) => {
    setIndex((i) => Math.min(maxIndex, Math.max(minIndex, i + delta)));
    setPicked(null);
  };

  const count = new Date(y, m + 1, 0).getDate();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const cells = Array.from({ length: count }, (_, i) => dayKey(new Date(y, m, i + 1, 12)));

  /** Los libros de un día, del que más leíste al que menos, y luego los que solo terminaste. */
  const bookList = (d: Day | undefined): Book[] => (d ? [...booksOf(d)].map((id) => find(id)!) : []);
  const booksOf = (d: Day) => new Set([...d.entries.map((e) => e.bookId).filter((id) => find(id)), ...d.finished.map((b) => b.id)]);

  const monthDays = cells.filter((c) => days.has(c));
  const monthBooks = new Set(monthDays.flatMap((c) => [...booksOf(days.get(c)!)]));
  const monthSeconds = monthDays.reduce((n, c) => n + days.get(c)!.entries.reduce((s, e) => s + (e.seconds ?? 0), 0), 0);
  const monthFinished = monthDays.reduce((n, c) => n + days.get(c)!.finished.length, 0);

  const pickedDay = picked ? days.get(picked) : undefined;

  return (
    <Modal title="Calendario de lecturas" onClose={onClose} wide>
      <div className="covercal-view">
        <div className="cal-nav">
          <button type="button" className="btn btn--icon btn--sm" onClick={() => go(-1)} disabled={index <= minIndex} aria-label="Mes anterior">
            ‹
          </button>
          <strong>
            {MONTHS[m]} {y}
          </strong>
          <button type="button" className="btn btn--icon btn--sm" onClick={() => go(1)} disabled={index >= maxIndex} aria-label="Mes siguiente">
            ›
          </button>
        </div>

        <div className="covercal" role="grid" aria-label={`Lecturas de ${MONTHS[m]} de ${y}`}>
          {WEEKDAYS.map((w) => (
            <span key={w} className="cal-wd" aria-hidden="true">
              {w}
            </span>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <span key={`x${i}`} aria-hidden="true" />
          ))}
          {cells.map((d, i) => {
            const day = days.get(d);
            const list = bookList(day);
            const book = list[0];
            const more = list.length - 1;
            // Si no caben todas, la última casilla dice cuántas faltan.
            const shown = list.length > MAX_COVERS ? list.slice(0, MAX_COVERS - 1) : list;
            const hidden = list.length - shown.length;
            const future = d > today;
            const label = `${i + 1} de ${MONTHS[m]}: ${book ? `${book.title}${more > 0 ? ` y ${plural(more, 'libro más', 'libros más')}` : ''}` : future ? 'aún no ha llegado' : 'sin lectura'}`;
            return (
              <button
                key={d}
                type="button"
                className={`covercal-day${book ? ' has-book' : ''}${d === today ? ' is-today' : ''}${picked === d ? ' is-picked' : ''}`}
                disabled={future || !day}
                aria-label={label}
                title={label}
                aria-pressed={picked === d}
                onClick={() => setPicked(picked === d ? null : d)}
              >
                {book && (
                  <span className={`covercal-covers covercal-covers--${shown.length + (hidden ? 1 : 0)}`} aria-hidden="true">
                    {shown.map((b) => (
                      <Cover key={b.id} title={b.title} cover={b.cover} className="cover--xs" />
                    ))}
                    {hidden > 0 && <span className="covercal-more">+{hidden}</span>}
                  </span>
                )}
                <span className="covercal-n">{i + 1}</span>
                {day && day.finished.length > 0 && (
                  <span className="covercal-done" aria-hidden="true">
                    🏁
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {picked && pickedDay ? (
          <div className="covercal-detail" role="status">
            <strong>
              {Number(picked.slice(8))} de {MONTHS[Number(picked.slice(5, 7)) - 1]}
            </strong>
            <ul>
              {[...booksOf(pickedDay)].map((id) => {
                const b = find(id)!;
                const e = pickedDay.entries.find((x) => x.bookId === id);
                const done = pickedDay.finished.some((x) => x.id === id);
                const bits = [e?.pages ? plural(e.pages, 'página', 'páginas') : '', e?.seconds ? formatDuration(e.seconds) : '', done ? '🏁 ¡lo terminaste!' : ''].filter(Boolean);
                return (
                  <li key={id}>
                    <button type="button" className="draw-item" onClick={() => onOpen(b)}>
                      <Cover title={b.title} author={b.author} cover={b.cover} className="cover--xs" />
                      <span className="draw-text">
                        <strong>{b.title}</strong>
                        <span className="muted">{bits.join(' · ')}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="muted small cal-sum">
            {monthDays.length
              ? [
                  `En ${MONTHS[m]}: ${plural(monthDays.length, 'día', 'días')} de lectura`,
                  plural(monthBooks.size, 'libro', 'libros'),
                  monthSeconds ? formatDuration(monthSeconds) : '',
                  monthFinished ? `${fmt(monthFinished)} ${monthFinished === 1 ? 'terminado' : 'terminados'}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : `En ${MONTHS[m]} aún no has apuntado lecturas. Apunta páginas o usa el cronómetro y aquí saldrán las portadas de cada día.`}
          </p>
        )}
      </div>
    </Modal>
  );
}
