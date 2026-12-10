import type { Pace, Streak } from '../engine/library';
import type { Book, Timer } from '../types';
import { Cover } from './Cover';
import { plural, readingFor } from './format';
import { ReadingProgress, type ProgressInput } from './ReadingProgress';
import { ReadingTimer } from './ReadingTimer';

interface Props {
  /** Los libros que lees, el de la ruleta primero. */
  reading: Book[];
  /** Libros que pueden salir en la ruleta. */
  candidates: number;
  /** Libros que se pueden empezar a mano (incluye tomos de sagas que el sorteo se salta). */
  startable: number;
  onFinish: (book: Book) => void;
  onAbandon: (book: Book) => void;
  onOpen: (book: Book) => void;
  onDraw: () => void;
  /** Elegir a mano en lugar de sortear. */
  onPick: () => void;
  onAdd: () => void;
  onProgress: (book: Book) => (input: ProgressInput) => boolean;
  /** Páginas de cada libro apuntadas hoy. */
  readToday: (book: Book) => number;
  timer: Timer | null;
  /** Segundos ya apuntados de cada libro con el cronómetro. */
  timeOf: (book: Book) => number;
  onTimerStart: (book: Book) => void;
  onTimerStop: () => void;
  /** Velocidad de lectura de cada libro y lo que le queda. */
  paceOf: (book: Book) => Pace | null;
  onCuriosities: (book: Book) => void;
  streak: Streak;
  /** Abre las estadísticas, donde está el calendario de la racha. */
  onStreak: () => void;
  /** Abre el calendario de portadas. */
  onCalendar: () => void;
  /** Modo sencillo: sin progreso, cronómetro, racha ni curiosidades; solo terminarlo o dejarlo. */
  simple?: boolean;
}

const isDrawn = (b: Book) => b.via !== 'elegido';

export function NowReading(props: Props) {
  const { reading, candidates, startable, onDraw, onPick, onAdd, streak, onStreak, onCalendar, simple = false } = props;
  const drawn = reading.find(isDrawn);

  if (reading.length === 0) {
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
                <button type="button" className="btn btn--ghost" onClick={onPick}>
                  Prefiero elegirlo yo
                </button>
              </div>
            </>
          ) : startable > 0 ? (
            <>
              <h2>Elige tu siguiente libro</h2>
              <p className="muted">Los que tienes por leer esperan a un tomo anterior de su saga, así que no hay sorteo. Puedes empezar el que quieras.</p>
              <div className="hero-actions">
                <button type="button" className="btn btn--primary btn--big" onClick={onPick}>
                  Elegir mi siguiente libro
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
          {!simple && <StreakRow streak={streak} onStreak={onStreak} onCalendar={onCalendar} />}
        </div>
      </section>
    );
  }

  return (
    <section className="reading-list" aria-label={reading.length === 1 ? 'Lectura actual' : 'Lecturas actuales'}>
      {reading.length === 1 ? (
        <ReadingCard book={reading[0]} first {...props} />
      ) : (
        <>
          {/* Varias a la vez: fichas pequeñas en fila, con scroll hacia el lado. */}
          <div className="reading-head">
            <p className="eyebrow">Estás leyendo {reading.length} libros</p>
            {!simple && <StreakRow streak={streak} onStreak={onStreak} onCalendar={onCalendar} />}
          </div>
          <div className="reading-track">
            {reading.map((book) => (
              <ReadingCard key={book.id} book={book} first={false} compact {...props} />
            ))}
          </div>
        </>
      )}

      {/* Lo que se puede hacer además: girar la ruleta si está libre o empezar otro a la vez. */}
      {drawn ? (
        startable > 0 && (
          <div className="reading-more">
            <p>
              <strong>¿Otro a la vez?</strong>{' '}
              <span className="muted small">La ruleta vuelve cuando termines o dejes «{drawn.title}», pero los que elijas tú los empiezas cuando quieras.</span>
            </p>
            <button type="button" className="btn btn--soft btn--sm" onClick={onPick}>
              ✋ Elegir otro libro
            </button>
          </div>
        )
      ) : (
        (candidates > 0 || startable > 0) && (
          <div className="reading-more">
            <p>
              <strong>🎲 La ruleta está libre</strong>{' '}
              <span className="muted small">
                {candidates > 0 ? `Puedes sumar otra lectura al azar entre ${plural(candidates, 'libro', 'libros')}.` : 'Puedes empezar otro libro a la vez.'}
              </span>
            </p>
            <div className="reading-more-actions">
              {candidates > 0 && (
                <button type="button" className="btn btn--primary btn--sm" onClick={onDraw}>
                  Girar la ruleta
                </button>
              )}
              <button type="button" className="btn btn--soft btn--sm" onClick={onPick}>
                ✋ Elegirlo yo
              </button>
            </div>
          </div>
        )
      )}
    </section>
  );
}

function ReadingCard({
  book,
  first,
  reading,
  onFinish,
  onAbandon,
  onOpen,
  onProgress,
  readToday,
  timer,
  timeOf,
  onTimerStart,
  onTimerStop,
  paceOf,
  onCuriosities,
  streak,
  onStreak,
  onCalendar,
  simple = false,
  compact = false,
}: Props & { book: Book; first: boolean; compact?: boolean }) {
  const drawn = isDrawn(book);
  const other = timer && timer.bookId !== book.id ? reading.find((b) => b.id === timer.bookId)?.title : undefined;
  const cover = (
    <button type="button" className="hero-cover" onClick={() => onOpen(book)} aria-label={`Ver ${book.title}`}>
      <Cover title={book.title} author={book.author} cover={book.cover} />
    </button>
  );
  const head = (
    <>
      <p className="eyebrow">
        <span className={`via via--${drawn ? 'ruleta' : 'elegido'}`}>{drawn ? '🎲 De la ruleta' : '✋ Elegido por ti'}</span>
        {first && reading.length === 1 && <> · Ahora estás leyendo</>}
      </p>
      <h2>{book.title}</h2>
      {book.author && <p className="hero-author">{book.author}</p>}
      <p className="muted">{readingFor(book.startedAt)}</p>
    </>
  );
  const btn = compact ? ' btn--sm' : '';
  return (
    <article className={`hero hero--reading${compact ? ' hero--card' : ''}${drawn ? ' is-drawn' : ' is-chosen'}`} aria-label={book.title}>
      {compact ? (
        <div className="reading-card-head">
          {cover}
          <div className="reading-card-title">{head}</div>
        </div>
      ) : (
        cover
      )}
      <div className="hero-text">
        {!compact && head}
        {!simple && (
          <>
            <ReadingProgress key={book.id} book={book} today={readToday(book)} onSave={onProgress(book)} pace={paceOf(book)} />
            <ReadingTimer
              timer={timer?.bookId === book.id ? timer : null}
              total={timeOf(book)}
              otherRunning={other}
              onStart={() => onTimerStart(book)}
              onStop={onTimerStop}
              compact={compact}
            />
            {first && <StreakRow streak={streak} onStreak={onStreak} onCalendar={onCalendar} />}
          </>
        )}
        <div className="hero-actions">
          <button type="button" className={`btn btn--primary${btn}`} onClick={() => onFinish(book)}>
            ¡Lo he terminado!
          </button>
          <button type="button" className={`btn btn--ghost${btn}`} onClick={() => onAbandon(book)}>
            Lo dejo
          </button>
          {!simple && (
            <button type="button" className={`btn btn--soft${btn}`} onClick={() => onCuriosities(book)}>
              ✨ Curiosidades
            </button>
          )}
        </div>
        {drawn && reading.length === 1 && <p className="muted small">Hasta que lo termines o lo dejes no se gira otra vez la ruleta, pero puedes empezar otro elegido por ti.</p>}
      </div>
    </article>
  );
}

/** La racha, en pequeño, y el acceso al calendario de portadas. */
function StreakRow({ streak, onStreak, onCalendar }: { streak: Streak; onStreak: () => void; onCalendar: () => void }) {
  return (
    <div className="streak-row">
      <StreakBadge streak={streak} onClick={onStreak} />
      <button type="button" className="streak-badge is-cal" onClick={onCalendar}>
        <span aria-hidden="true">📅</span> Calendario
      </button>
    </div>
  );
}

/** La racha, en pequeño, bajo el progreso. Lleva al calendario. */
function StreakBadge({ streak, onClick }: { streak: Streak; onClick: () => void }) {
  if (!streak.current && !streak.best) return null;
  let text: string;
  if (!streak.current) text = 'Apunta lo que leas hoy para empezar una racha';
  else if (streak.today) text = `${plural(streak.current, 'día', 'días')} seguidos leyendo`;
  else text = `Racha de ${plural(streak.current, 'día', 'días')}: apunta lo de hoy para no perderla`;
  return (
    <button type="button" className={`streak-badge${streak.current ? '' : ' is-off'}${streak.current && !streak.today ? ' is-pending' : ''}`} onClick={onClick}>
      <span aria-hidden="true">🔥</span> {text}
    </button>
  );
}
