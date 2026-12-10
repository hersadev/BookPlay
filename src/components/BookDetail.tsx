import { useEffect, useId, useRef, useState } from 'react';
import { daysSince, progress, type BookPatch, type Pace } from '../engine/library';
import type { Book, Outcome, Timer } from '../types';
import { formatIsbn } from '../engine/isbn';
import { BookFacts, factsOf, readFacts } from './BookFacts';
import { Cover } from './Cover';
import { FillButton } from './FillButton';
import { CoverButtons, CoverPicker, type CoverPickerHandle } from './CoverPicker';
import { formatDate, formatDuration, formatTomo, fromDateInput, lentFor, LONG_LOAN_DAYS, readingFor, STATUS_LABEL, todayInput } from './format';
import { Modal } from './Modal';
import { Quotes } from './Quotes';
import { readSeries, sameSeriesDraft, SeriesFields, seriesDraftOf } from './SeriesFields';
import { ReadingProgress, type ProgressInput } from './ReadingProgress';
import { ReadingTimer } from './ReadingTimer';
import { Stars } from './Stars';
import { GenreField } from './GenreField';
import { TagInput } from './TagInput';

interface Props {
  book: Book;
  onSave: (patch: BookPatch) => void;
  onRemove: () => void;
  onFinish: (outcome: Outcome) => void;
  onMarkRead: () => void;
  /** Empezar a leerlo ya, sin sorteo (aunque se estén leyendo otros). */
  onStart: () => void;
  /** El cronómetro en marcha, sea del libro que sea. */
  timer: Timer | null;
  /** Segundos leídos de este libro con el cronómetro. */
  timeRead: number;
  /** Velocidad de lectura con este libro (o la media) y lo que le queda. */
  pace: Pace | null;
  /** Título del libro cuyo cronómetro va, si es otro. */
  timerOther?: string;
  onTimerStart: () => void;
  onTimerStop: () => void;
  /** Abre el buscador de curiosidades del libro y su autor. */
  onCuriosities: () => void;
  onBackToPending: () => void;
  onProgress: (input: ProgressInput) => boolean;
  /** Páginas de este libro apuntadas hoy. */
  readToday: number;
  onAddQuote: (text: string) => boolean;
  onRemoveQuote: (index: number) => boolean;
  /** Abre la tarjeta para compartir una cita como imagen. */
  onShareQuote: (index: number) => void;
  onLend: (to: string, since: Date) => void;
  onReturn: () => void;
  /** Etiquetas que ya hay en la estantería. */
  tagSuggestions: string[];
  /** Sagas que ya hay en la estantería. */
  seriesSuggestions: string[];
  /** Géneros de la estantería y los sugeridos. */
  genreSuggestions: string[];
  /** Tomo anterior de la saga que aún no has leído: hasta entonces este no se sortea. */
  waitingFor?: Book;
  /** Gente a la que ya se le han prestado libros, para no escribir el nombre otra vez. */
  borrowers: string[];
  /**
   * Modo sencillo: la ficha se queda en los datos del libro (y la saga y las páginas, que cuentan
   * para el sorteo); sin progreso, cronómetro, género, etiquetas, préstamos, citas ni curiosidades.
   */
  simple?: boolean;
  onClose: () => void;
}

const sameTags = (a: string[], b: string[]) => a.length === b.length && a.every((t, i) => t === b[i]);

export function BookDetail({
  book,
  onSave,
  onRemove,
  onFinish,
  onMarkRead,
  onStart,
  timer,
  timeRead,
  pace,
  timerOther,
  onTimerStart,
  onTimerStop,
  onCuriosities,
  onBackToPending,
  onProgress,
  readToday,
  onAddQuote,
  onRemoveQuote,
  onShareQuote,
  onLend,
  onReturn,
  tagSuggestions,
  seriesSuggestions,
  genreSuggestions,
  waitingFor,
  borrowers,
  simple = false,
  onClose,
}: Props) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [cover, setCover] = useState(book.cover);
  const [rating, setRating] = useState(book.rating);
  const [notes, setNotes] = useState(book.notes);
  const [facts, setFacts] = useState(() => factsOf(book));
  const [tags, setTags] = useState(book.tags);
  const [genre, setGenre] = useState(book.genre ?? '');
  const [seriesDraft, setSeriesDraft] = useState(() => seriesDraftOf(book.series));
  const [nonce, setNonce] = useState(0);
  const picker = useRef<CoverPickerHandle>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // El total de páginas también se cambia desde el progreso: el campo de abajo lo sigue.
  useEffect(() => setFacts((f) => ({ ...f, pages: book.pages ? String(book.pages) : '' })), [book.pages]);

  const closed = book.status === 'terminado' || book.status === 'abandonado';
  const { pages, year, synopsis, pagesOk, yearOk } = readFacts(facts);
  const { series, ok: seriesOk } = readSeries(seriesDraft);
  const dirty =
    title !== book.title ||
    author !== book.author ||
    cover !== book.cover ||
    rating !== book.rating ||
    notes !== book.notes ||
    pages !== book.pages ||
    year !== book.year ||
    synopsis.trim() !== book.synopsis ||
    !sameTags(tags, book.tags) ||
    genre.trim() !== (book.genre ?? '') ||
    !sameSeriesDraft(series, book.series);

  return (
    <Modal title={book.title} onClose={onClose} wide>
      <div className="detail">
        <div className="detail-cover">
          <Cover title={title || book.title} author={author} cover={cover} className="cover--lg" />
          {book.status === 'leyendo' && !simple && <CoverPage book={book} />}
          <CoverButtons cover={cover} onSearch={() => setNonce((n) => n + 1)} onPhoto={() => picker.current?.takePhoto()} />
        </div>

        <div className="detail-body">
          <p className="detail-meta">
            <span className={`pill pill--${book.status}`}>{STATUS_LABEL[book.status]}</span>
            <span className="muted">Añadido el {formatDate(book.addedAt)}</span>
          </p>
          {/* Las páginas y el año se editan más abajo; aquí solo el ISBN. */}
          {book.isbn && <p className="muted small">ISBN {formatIsbn(book.isbn)}</p>}
          {book.series && (
            <p className="muted small">
              {book.series.number === null ? 'De la saga' : `Tomo ${formatTomo(book.series.number)} de`} «{book.series.name}»
            </p>
          )}
          {book.status === 'pendiente' && waitingFor?.series?.number != null && (
            <p className="note small">
              No entra en el sorteo hasta que leas el tomo {formatTomo(waitingFor.series.number)}, «{waitingFor.title}».
            </p>
          )}
          {book.status === 'leyendo' && (
            <>
              <p className="muted">
                <span className={`via via--${book.via === 'elegido' ? 'elegido' : 'ruleta'}`}>{book.via === 'elegido' ? '✋ Elegido por ti' : '🎲 De la ruleta'}</span> ·{' '}
                {readingFor(book.startedAt)}
              </p>
              {!simple && (
                <>
                  <ReadingProgress book={book} today={readToday} onSave={onProgress} pace={pace} />
                  <ReadingTimer timer={timer?.bookId === book.id ? timer : null} total={timeRead} otherRunning={timerOther} onStart={onTimerStart} onStop={onTimerStop} />
                </>
              )}
            </>
          )}
          {book.status !== 'leyendo' && timeRead > 0 && !simple && (
            <p className="muted">
              ⏱ Lo leíste durante {formatDuration(timeRead)}
              {pace?.own ? `, a unas ${pace.pagesPerHour.toLocaleString('es-ES')} páginas por hora` : ''}.
            </p>
          )}
          {book.status === 'abandonado' && book.currentPage !== null && <p className="muted">Lo dejaste en la página {book.currentPage.toLocaleString('es-ES')}.</p>}
          {closed && (
            <p className="muted">
              {book.startedAt ? `Del ${formatDate(book.startedAt)} al ${formatDate(book.endedAt)}` : `${STATUS_LABEL[book.status]} · ${formatDate(book.endedAt)}`}
            </p>
          )}

          <label className="field">
            <span>Título</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </label>
          <label className="field">
            <span>Autor/a</span>
            <input value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={200} />
          </label>
          <BookFacts value={facts} onChange={(field, v) => setFacts((f) => ({ ...f, [field]: v }))} pagesHint={simple ? 'para elegir el largo en el sorteo' : 'para el progreso y las estadísticas'} />
          <FillButton query={{ title, author, isbn: book.isbn }} facts={facts} cover={cover} onFill={(f, c) => (setFacts(f), c !== undefined && setCover(c))} />

          <SeriesFields value={seriesDraft} onChange={setSeriesDraft} suggestions={seriesSuggestions} />
          {!simple && (
            <>
              <GenreField value={genre} onChange={setGenre} suggestions={genreSuggestions} />
              <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} />
            </>
          )}

          {/* En el sencillo no se presta, pero si ya estaba prestado se ve (no entra en el sorteo) y se puede devolver. */}
          {book.status !== 'leyendo' && (!simple || book.loan) && <LoanBox book={book} borrowers={borrowers} onLend={onLend} onReturn={onReturn} />}

          {closed && (
            <>
              <div className="field">
                <span>Puntuación</span>
                <Stars value={rating} onChange={setRating} size="lg" />
              </div>
              <label className="field">
                <span>Notas</span>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={5} maxLength={5000} placeholder="Lo que quieras recordar de este libro…" />
              </label>
            </>
          )}
        </div>
      </div>

      {/* Justo debajo de la ficha, antes de las citas: así queda cerca de los botones de la portada. */}
      <CoverPicker ref={picker} title={title} author={author} value={cover} searchNonce={nonce} reveal onPick={(c) => setCover(c)} />

      {!simple && <Quotes quotes={book.quotes} onAdd={onAddQuote} onRemove={onRemoveQuote} onShare={onShareQuote} />}

      <div className="detail-status">
        {book.status === 'leyendo' && (
          <>
            <button type="button" className="btn btn--primary" onClick={() => onFinish('terminado')}>
              ¡Lo he terminado!
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => onFinish('abandonado')}>
              Lo dejo
            </button>
          </>
        )}
        {book.status === 'pendiente' && !book.loan && (
          <button type="button" className="btn btn--primary" onClick={onStart}>
            📖 Empezar a leer
          </button>
        )}
        {book.status === 'pendiente' && (
          <button type="button" className="btn btn--ghost" onClick={onMarkRead}>
            Ya lo había leído
          </button>
        )}
        {closed && (
          <button type="button" className="btn btn--ghost" onClick={onBackToPending}>
            Volver a «por leer»
          </button>
        )}
        {!simple && (
          <button type="button" className="btn btn--soft" onClick={onCuriosities}>
            ✨ Curiosidades
          </button>
        )}
      </div>

      <div className="actions actions--split">
        {confirmDelete ? (
          <span className="confirm">
            ¿Seguro?
            <button type="button" className="btn btn--danger btn--sm" onClick={onRemove}>
              Sí, quitarlo
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmDelete(false)}>
              No
            </button>
          </span>
        ) : (
          <button type="button" className="btn btn--link" onClick={() => setConfirmDelete(true)}>
            Quitar de la estantería
          </button>
        )}
        <button
          type="button"
          className="btn btn--primary"
          disabled={!dirty || !title.trim() || !pagesOk || !yearOk || !seriesOk}
          onClick={() => onSave({ title, author, cover, rating, notes, pages, year, synopsis, tags, series, genre })}
        >
          Guardar cambios
        </button>
      </div>
    </Modal>
  );
}

/** A quién se ha dejado el libro. Se guarda al momento, sin pasar por «Guardar cambios». */
function LoanBox({ book, borrowers, onLend, onReturn }: Pick<Props, 'book' | 'borrowers' | 'onLend' | 'onReturn'>) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [since, setSince] = useState(todayInput);
  const list = useId();

  if (book.loan) {
    const long = daysSince(book.loan.since) >= LONG_LOAN_DAYS;
    return (
      <div className={`loan-box is-lent${long ? ' is-long' : ''}`}>
        <p>
          <span aria-hidden="true">🤝</span> Se lo has dejado a <strong>{book.loan.to}</strong>
          <span className="muted small">
            {' '}
            el {formatDate(book.loan.since)} ({lentFor(book.loan.since)})
          </span>
        </p>
        {book.status === 'pendiente' && <p className="muted small">Mientras no vuelva, no entra en el sorteo.</p>}
        <button type="button" className="btn btn--soft btn--sm" onClick={onReturn}>
          Ya me lo ha devuelto
        </button>
      </div>
    );
  }

  if (!open) {
    return (
      <button type="button" className="btn btn--link loan-open" onClick={() => setOpen(true)}>
        🤝 Lo he prestado
      </button>
    );
  }

  const lend = () => to.trim() && since && onLend(to, fromDateInput(since));
  return (
    <div className="loan-box">
      <div className="loan-fields">
        <label className="field">
          <span>¿A quién?</span>
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), lend())}
            list={list}
            maxLength={40}
            placeholder="Ej.: Marta"
            autoFocus
          />
          <datalist id={list}>
            {borrowers.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </label>
        <label className="field">
          <span>Desde</span>
          <input type="date" value={since} max={todayInput()} onChange={(e) => setSince(e.target.value)} />
        </label>
      </div>
      <div className="loan-actions">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setOpen(false)}>
          Cancelar
        </button>
        <button type="button" className="btn btn--primary btn--sm" disabled={!to.trim() || !since} onClick={lend}>
          Apuntar préstamo
        </button>
      </div>
    </div>
  );
}

/** Bajo la portada de un libro que estás leyendo: la página por la que vas y el total. */
function CoverPage({ book }: { book: Book }) {
  const fmt = (n: number) => n.toLocaleString('es-ES');
  const page = book.currentPage ?? 0;
  const p = progress(book);
  const label = book.pages ? `Vas por la página ${fmt(page)} de ${fmt(book.pages)}` : `Vas por la página ${fmt(page)}`;
  return (
    <div className="cover-page" role="group" aria-label={label} title={label}>
      <span className="cover-page-label">Página</span>
      <span className="cover-page-nums" aria-hidden="true">
        <strong>{fmt(page)}</strong>
        {book.pages ? <> / {fmt(book.pages)}</> : null}
      </span>
      {p && (
        <span className="cover-page-bar" aria-hidden="true">
          <span style={{ width: `${(p.page / p.pages) * 100}%` }} />
        </span>
      )}
      {p && <span className="cover-page-label" aria-hidden="true">{p.percent} %</span>}
    </div>
  );
}
