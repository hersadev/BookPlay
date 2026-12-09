import { useState, type FormEvent } from 'react';
import { cleanPages, progress, type Pace } from '../engine/library';
import { formatDuration } from './format';
import type { Book } from '../types';

/** Lo que se apunta: páginas leídas o la página por la que vas, y qué día. */
export interface ProgressInput {
  mode: 'avance' | 'pagina';
  value: number;
  /** Total de páginas nuevo; `undefined` si no se cambia. */
  pages?: number | null;
  day: 'hoy' | 'ayer';
}

interface Props {
  book: Book;
  /** Páginas de este libro apuntadas hoy. */
  today: number;
  /** Devuelve `true` si se ha guardado (si no, el aviso ya cuenta por qué). */
  onSave: (input: ProgressInput) => boolean;
  /** Velocidad de lectura y lo que queda, si hay datos del cronómetro. */
  pace?: Pace | null;
}

const fmt = (n: number) => n.toLocaleString('es-ES');

/**
 * Barra de progreso del libro que estás leyendo, con un formulario corto para apuntar cuántas
 * páginas has leído (o por cuál vas). El total se puede cambiar ahí mismo, por si tu edición
 * no tiene las mismas páginas que la de internet.
 */
export function ReadingProgress({ book, today, onSave, pace }: Props) {
  const [editing, setEditing] = useState(false);
  const [mode, setMode] = useState<ProgressInput['mode']>('avance');
  const [value, setValue] = useState('');
  const [pages, setPages] = useState('');
  const [day, setDay] = useState<ProgressInput['day']>('hoy');
  const p = progress(book);

  const open = () => {
    setMode('avance');
    setValue('');
    setPages(book.pages ? String(book.pages) : '');
    setDay('hoy');
    setEditing(true);
  };

  const switchMode = (m: ProgressInput['mode']) => {
    setMode(m);
    setValue(m === 'pagina' && book.currentPage ? String(book.currentPage) : '');
  };

  // El total escrito: `undefined` si no cambia (o se deja vacío).
  const typedTotal = pages.trim() ? Number(pages) : null;
  const newTotal = typedTotal === null || typedTotal === book.pages ? undefined : typedTotal;
  const total = newTotal === undefined ? book.pages : cleanPages(newTotal);
  const n = value.trim() ? Number(value) : null;
  const target = n === null || !Number.isInteger(n) ? null : mode === 'avance' ? (book.currentPage ?? 0) + n : n;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Sin páginas leídas pero con otro total: solo se corrige el total.
    const input: ProgressInput | null =
      mode === 'avance' && n === null
        ? newTotal === undefined
          ? null
          : { mode: 'pagina', value: book.currentPage ?? 0, pages: newTotal, day }
        : { mode, value: n ?? 0, pages: newTotal, day };
    if (input && onSave(input)) setEditing(false);
  };

  if (editing) {
    return (
      <form className="progress-form" onSubmit={submit}>
        <div className="seg" role="radiogroup" aria-label="Qué quieres apuntar">
          <button type="button" role="radio" aria-checked={mode === 'avance'} className={mode === 'avance' ? 'is-on' : ''} onClick={() => switchMode('avance')}>
            Páginas leídas
          </button>
          <button type="button" role="radio" aria-checked={mode === 'pagina'} className={mode === 'pagina' ? 'is-on' : ''} onClick={() => switchMode('pagina')}>
            Voy por la página
          </button>
        </div>
        <div className="progress-fields">
          <label>
            <span>{mode === 'avance' ? 'He leído' : 'Página'}</span>
            <input
              type="number"
              inputMode="numeric"
              min={mode === 'avance' ? 1 : 0}
              max={total ?? undefined}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={mode === 'avance' ? 'páginas' : book.currentPage ? String(book.currentPage) : '0'}
              autoFocus
            />
          </label>
          <label>
            <span>De un total de</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={pages}
              onChange={(e) => setPages(e.target.value)}
              placeholder="páginas"
              aria-label="Páginas que tiene tu edición"
            />
          </label>
          <div className="seg seg--sm" role="radiogroup" aria-label="Cuándo">
            {(['hoy', 'ayer'] as const).map((d) => (
              <button key={d} type="button" role="radio" aria-checked={day === d} className={day === d ? 'is-on' : ''} onClick={() => setDay(d)}>
                {d === 'hoy' ? 'Hoy' : 'Ayer'}
              </button>
            ))}
          </div>
        </div>
        <p className="muted small progress-hint">
          {target !== null && total ? (
            target > total ? (
              <>Te pasas: el libro tiene {fmt(total)} páginas. Si tu edición tiene más, cambia el total.</>
            ) : (
              <>
                Irás por la página <strong>{fmt(target)}</strong> de {fmt(total)} · {Math.floor((target / total) * 100)} %
              </>
            )
          ) : book.pages ? (
            'Si tu edición tiene otras páginas, cambia el total.'
          ) : (
            'Con el total de páginas verás el porcentaje.'
          )}
        </p>
        <div className="progress-buttons">
          <button type="submit" className="btn btn--primary btn--sm" disabled={mode === 'avance' && n === null && newTotal === undefined}>
            Guardar
          </button>
          <button type="button" className="btn btn--link" onClick={() => setEditing(false)}>
            Cancelar
          </button>
        </div>
      </form>
    );
  }

  const todayNote = today > 0 && <span className="progress-today">Hoy: +{fmt(today)} págs.</span>;
  const paceNote = pace && <PaceNote pace={pace} />;

  if (!p) {
    return (
      <div className="progress progress--empty">
        <span className="muted">{book.currentPage ? `Vas por la página ${fmt(book.currentPage)}.` : '¿Cuánto has leído?'}</span>
        {todayNote}
        <button type="button" className="btn btn--soft btn--sm" onClick={open}>
          ＋ Apuntar lectura
        </button>
        {paceNote}
      </div>
    );
  }

  return (
    <div className="progress">
      <div
        className="progress-bar"
        role="progressbar"
        aria-label="Progreso de lectura"
        aria-valuemin={0}
        aria-valuemax={p.pages}
        aria-valuenow={p.page}
        aria-valuetext={`Página ${p.page} de ${p.pages}, ${p.percent} %`}
      >
        <span style={{ width: `${(p.page / p.pages) * 100}%` }} />
      </div>
      <div className="progress-row">
        <span>
          {p.page ? (
            <>
              Página <strong>{fmt(p.page)}</strong> de {fmt(p.pages)} · <strong>{p.percent} %</strong>
            </>
          ) : (
            <>Aún en la primera página · {fmt(p.pages)} en total</>
          )}
          {todayNote && <> · {todayNote}</>}
        </span>
        <button type="button" className="btn btn--soft btn--sm" onClick={open}>
          ＋ Apuntar lectura
        </button>
      </div>
      {paceNote}
    </div>
  );
}

/** «⚡ 32 págs./hora (tu media) · para terminarlo, unas 4 h 10 min». */
function PaceNote({ pace }: { pace: Pace }) {
  const whose = pace.own ? 'con este libro' : 'tu media';
  return (
    <p className="pace muted small" title={`Velocidad calculada con el cronómetro (${whose})`}>
      <span aria-hidden="true">⚡</span> {fmt(pace.pagesPerHour)} págs./hora <span className="pace-whose">({whose})</span>
      {pace.secondsLeft !== null &&
        (pace.pagesLeft === 0 ? (
          <> · ¡en la última página!</>
        ) : (
          <>
            {' '}
            · para terminarlo, <strong>{pace.secondsLeft < 60 ? 'unos minutos' : `${pace.secondsLeft < 3600 ? 'unos' : 'unas'} ${formatDuration(pace.secondsLeft)}`}</strong>
          </>
        ))}
    </p>
  );
}
