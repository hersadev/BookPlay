import { Fragment, useEffect, useRef, useState } from 'react';
import { AchievementsModal } from './components/AchievementsModal';
import { AddBook } from './components/AddBook';
import { AppearanceModal } from './components/AppearanceModal';
import { BookDetail } from './components/BookDetail';
import { Celebration } from './components/Celebration';
import { CuriositiesModal } from './components/CuriositiesModal';
import { DrawModal } from './components/DrawModal';
import { ImportModal } from './components/ImportModal';
import { InstallModal } from './components/InstallModal';
import { formatDuration, plural } from './components/format';
import { NowReading } from './components/NowReading';
import type { ProgressInput } from './components/ReadingProgress';
import { PageModal } from './components/PageModal';
import { PickModal } from './components/PickModal';
import { ReadingCalendar } from './components/ReadingCalendar';
import { RandomQuote } from './components/RandomQuote';
import { ReviewModal } from './components/ReviewModal';
import { ShareImageModal } from './components/ShareImageModal';
import { BookShelf, Shelf } from './components/Shelf';
import { ShelfGroups } from './components/ShelfGroups';
import { SimpleModeModal } from './components/SimpleMode';
import { StatsModal } from './components/StatsModal';
import { SummaryModal } from './components/SummaryModal';
import { Welcome } from './components/Welcome';
import { WishDetail } from './components/WishDetail';
import {
  addBook,
  addQuote,
  allQuotes,
  addWish,
  advance,
  dayKey,
  genreSuggestions,
  pagesOn,
  streak,
  allSeries,
  allTags,
  backToPending,
  drawnBook,
  readingBooks,
  startTimer,
  stopTimer,
  timeOf,
  timerSeconds,
  pace,
  MIN_SESSION,
  MAX_SESSION,
  draw,
  redraw,
  drawCandidates,
  emptyLibrary,
  finish,
  fold,
  giveBack,
  groupBooks,
  gotWish,
  lend,
  LibraryError,
  markRead,
  removeBook,
  removeQuote,
  removeWish,
  rename,
  setGoal,
  setProgress,
  start,
  startable,
  stats,
  updateBook,
  updateWish,
  visibleBooks,
  visibleWishes,
  waitingFor,
  waitingInSeries,
  type Filter,
  type Grouping,
  type Sort,
} from './engine/library';
import { newUnlocks, type Unlock } from './engine/achievements';
import { isMobile, persistStorage, useInstall } from './services/install';
import { SIMPLE_SECTIONS, useLook } from './services/look';
import { renderQuoteCard } from './services/quoteCard';
import { exportLibrary, importLibrary, loadLibrary, saveLibrary } from './services/storage';
import type { Book, Library, Outcome } from './types';

type Dialog =
  | { kind: 'add'; scan?: boolean; n?: number; wish?: boolean }
  | { kind: 'draw' }
  | { kind: 'pick' }
  | { kind: 'detail'; id: string }
  | { kind: 'wish'; id: string }
  | { kind: 'review'; id: string; outcome: Outcome; mode: 'finish' | 'markRead' }
  | { kind: 'rename' }
  | { kind: 'install' }
  | { kind: 'stats'; year?: number }
  | { kind: 'summary'; year: number }
  | { kind: 'look' }
  /** `fromDetail`: al cerrar se vuelve a la ficha del libro. */
  | { kind: 'curious'; id: string; fromDetail?: boolean }
  | { kind: 'calendar' }
  | { kind: 'achievements' }
  | { kind: 'quote'; id: string; index: number; fromDetail?: boolean }
  | { kind: 'importCsv' }
  /** Cambiar entre el modo sencillo y el completo. */
  | { kind: 'simple' }
  /** Al parar el cronómetro, se pregunta por qué página vas. */
  | { kind: 'page'; id: string; seconds: number; fromDetail?: boolean };

const BANNER_KEY = 'bookplay:install-banner-closed';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'pendiente', label: 'Por leer' },
  { id: 'leyendo', label: 'Leyendo' },
  { id: 'terminado', label: 'Leídos' },
  { id: 'abandonado', label: 'Abandonados' },
  { id: 'prestados', label: 'Prestados' },
];

type View = 'estanteria' | 'deseos';

const GROUPINGS: { id: Grouping; label: string }[] = [
  { id: 'ninguno', label: 'Todo junto' },
  { id: 'sagas', label: 'Por sagas' },
  { id: 'autores', label: 'Por autores' },
];

export function App() {
  const [library, setLibrary] = useState<Library | null>(loadLibrary);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [view, setView] = useState<View>('estanteria');
  const [filter, setFilter] = useState<Filter>('todos');
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('recientes');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  /** Logros recién conseguidos, para el aviso que lleva a la pantalla de logros. */
  const [trophy, setTrophy] = useState<Unlock[] | null>(null);
  const seen = useRef<Library | null>(null);
  /** Libro recién terminado que se está celebrando. */
  const [party, setParty] = useState<{ key: number; title: string; author: string; cover: string | null; rating: number | null; next: string; time: number } | null>(
    null,
  );
  const [menu, setMenu] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const install = useInstall();
  const { look, update: updateLook } = useLook();
  const [bannerClosed, setBannerClosed] = useState(() => localStorage.getItem(BANNER_KEY) === '1');

  useEffect(() => {
    if (library && !saveLibrary(library)) notify('No se ha podido guardar en este navegador. Exporta una copia por si acaso.');
  }, [library]);

  // Cada cambio de la biblioteca se compara con el anterior: si cae un logro, se avisa. Al
  // abrir la app no, que esos ya los tenías.
  useEffect(() => {
    const before = seen.current;
    seen.current = library;
    if (!before || !library || before === library) return;
    const fresh = newUnlocks(before, library);
    // En el modo sencillo no hay logros a la vista: tampoco se avisa de ellos.
    if (fresh.length && !look.simple) setTrophy(fresh);
  }, [library]);

  // Si está la fiesta de terminar un libro, el aviso espera a que acabe.
  useEffect(() => {
    if (!trophy || party) return;
    const t = setTimeout(() => setTrophy(null), 5000);
    return () => clearTimeout(t);
  }, [trophy, party]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  function notify(msg: string) {
    setToast(msg);
  }

  /** Aplica un cambio a la biblioteca; si rompe una regla, lo cuenta en un aviso. */
  /** `ok` puede ser una función: se llama después del cambio, para avisos que dependen de él. */
  function apply(fn: (lib: Library) => Library, ok?: string | (() => string | undefined)): boolean {
    if (!library) return false;
    try {
      setLibrary(fn(library));
      const msg = typeof ok === 'function' ? ok() : ok;
      if (msg) notify(msg);
      return true;
    } catch (e) {
      notify(e instanceof LibraryError ? e.message : 'Algo ha fallado. Inténtalo otra vez.');
      return false;
    }
  }

  // Botón «atrás» del móvil: fuera de la pantalla principal (una ficha, un diálogo, los
  // deseos…) hay una entrada de más en el historial, así que «atrás» vuelve a la estantería
  // en lugar de cerrar la app. Al volver con los botones de la app, esa entrada se quita.
  const away = dialog !== null || view !== 'estanteria' || menu || party !== null;
  const pushed = useRef(false);
  useEffect(() => {
    if (away && !pushed.current) {
      history.pushState({ bookplay: 'fuera' }, '');
      pushed.current = true;
    } else if (!away && pushed.current) {
      pushed.current = false;
      history.back();
    }
  }, [away]);
  useEffect(() => {
    const onBack = () => {
      if (!pushed.current) return;
      pushed.current = false;
      setDialog(null);
      setView('estanteria');
      setMenu(false);
      setParty(null);
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  const closeBanner = () => {
    setBannerClosed(true);
    try {
      localStorage.setItem(BANNER_KEY, '1');
    } catch {
      /* da igual si no se recuerda */
    }
  };

  const startInstall = async () => {
    if (install.way !== 'prompt') return setDialog({ kind: 'install' });
    if (await install.prompt()) {
      persistStorage();
      setDialog(null);
      notify('¡Instalada! Ya la tienes entre tus apps 📲');
    }
  };

  if (!library)
    return (
      <Welcome
        onDone={(name, trato, simple) => {
          setLibrary(emptyLibrary(name, trato));
          updateLook({ simple: simple ?? false });
        }}
      />
    );
  if (dialog?.kind === 'rename' || library.trato === null) {
    const asking = dialog?.kind !== 'rename';
    return (
      <Welcome
        mode={asking ? 'preguntar' : 'editar'}
        initial={library.owner}
        initialTrato={library.trato}
        onCancel={asking ? undefined : () => setDialog(null)}
        onDone={(name, trato) => apply((l) => rename(l, name, trato)) && !asking && setDialog(null)}
      />
    );
  }

  const simple = look.simple === true;
  /** Elige el modo. Al pasar al sencillo, el cronómetro (que deja de verse) se para y se apunta. */
  const chooseMode = (next: boolean) => {
    const was = look.simple;
    updateLook({ simple: next });
    setDialog(null);
    if (next && library.timer) apply((l) => stopTimer(l));
    // «Ahora no» en el aviso deja todo como estaba: no hace falta contarlo.
    if (was === null ? !next : next === was) return;
    notify(next ? 'Modo sencillo: tu estantería y la ruleta 🎲' : 'Modo completo: vuelve todo lo demás 📚');
  };

  const reading = readingBooks(library);
  const drawn = drawnBook(library);
  const candidates = drawCandidates(library);
  const pickable = startable(library);
  const s = stats(library);
  const tags = allTags(library);
  // Si la etiqueta elegida se queda sin libros, se deja de filtrar por ella. En el sencillo no hay etiquetas.
  const activeTag = !simple && tag && tags.some((t) => fold(t.tag) === fold(tag)) ? tag : null;
  const books = visibleBooks(library, filter, query, sort, activeTag);
  // Por sagas solo tiene sentido si hay alguna; si no, la estantería va de corrido.
  const hasSeries = library.books.some((b) => b.series);
  const grouping: Grouping = simple || (look.group === 'sagas' && !hasSeries) ? 'ninguno' : look.group;
  const groupings = GROUPINGS.filter((g) => g.id !== 'sagas' || hasSeries);
  const groups = grouping === 'ninguno' ? [] : groupBooks(library, books, grouping);
  const wishes = visibleWishes(library, query);
  const quotes = allQuotes(library);
  // Las secciones del inicio, en tu orden; la cita solo si hay alguna guardada.
  // En el sencillo, solo lo que lees (con la ruleta) y la estantería.
  const homeSections = look.sections.filter((id) =>
    simple ? SIMPLE_SECTIONS.includes(id) : !look.hidden.includes(id) && (id !== 'cita' || quotes.length > 0),
  );
  const find = (id: string) => library.books.find((b) => b.id === id);
  const thisYear = new Date().getFullYear();
  const goal = library.goals[thisYear];
  const readThisYear = goal ? library.books.filter((b) => b.status === 'terminado' && b.endedAt && new Date(b.endedAt).getFullYear() === thisYear).length : 0;
  const today = dayKey(new Date());
  const readingStreak = streak(library);
  const progressOf =
    (id: string) =>
    ({ mode, value, pages, day }: ProgressInput) => {
      const when = new Date();
      if (day === 'ayer') when.setDate(when.getDate() - 1);
      let cheer: string | undefined;
      return apply(
        (l) => {
          const next = mode === 'avance' ? advance(l, id, value, pages, when) : setProgress(l, id, value, pages, when);
          const after = streak(next);
          if (after.current > streak(l).current && after.current > 1) cheer = `🔥 ¡${after.current} días seguidos leyendo!`;
          return next;
        },
        () => cheer,
      );
    };
  /** Cronómetro: al darle al play de otro libro, el anterior se para y se apunta. */
  const timerStart = (book: Book) => {
    const prev = library.timer && library.timer.bookId !== book.id ? find(library.timer.bookId) : undefined;
    apply((l) => startTimer(l, book.id), prev ? `⏱ Paro «${prev.title}» y empiezo a contar «${book.title}»` : undefined);
  };
  const timerStop = () => {
    const timer = library.timer;
    if (!timer) return;
    const now = new Date();
    let seconds = timerSeconds(timer, now);
    // Si se olvidó pararlo, se pregunta cuánto se leyó de verdad.
    if (seconds > 3 * 3600) {
      const shown = Math.floor(Math.min(seconds, MAX_SESSION) / 60);
      const answer = prompt(
        `El cronómetro lleva ${formatDuration(seconds)}${seconds > MAX_SESSION ? ` (se apuntan ${formatDuration(MAX_SESSION)} como mucho)` : ''}. ¿Cuántos minutos leíste de verdad?`,
        String(shown),
      );
      if (answer === null) return;
      const min = Number(answer.replace(',', '.'));
      if (!Number.isFinite(min) || min < 0) return notify('Escribe los minutos con un número.');
      seconds = Math.round(min * 60);
    }
    const book = find(timer.bookId);
    const title = book?.title ?? 'el libro';
    const counted = Math.min(seconds, MAX_SESSION);
    const stopped = apply(
      (l) => stopTimer(l, now, seconds),
      seconds < MIN_SESSION ? 'Menos de un minuto: no lo apunto' : `⏱ ${formatDuration(counted)} leyendo «${title}»`,
    );
    // Con la sesión apuntada, se pregunta por qué página vas para que el progreso vaya al día.
    if (stopped && book?.status === 'leyendo' && seconds >= MIN_SESSION) {
      setDialog({ kind: 'page', id: book.id, seconds: counted, fromDetail: dialog?.kind === 'detail' });
    }
  };
  const borrowers = [...new Set(library.books.flatMap((b) => (b.loan ? [b.loan.to] : [])))].sort((a, b) => a.localeCompare(b, 'es'));
  const lentPending = library.books.filter((b) => b.status === 'pendiente' && b.loan).length;
  const filters = FILTERS.filter((f) => f.id !== 'prestados' || s.lent > 0 || filter === 'prestados');
  const inWishes = !simple && view === 'deseos';
  const openAdd = () => setDialog({ kind: 'add', wish: inWishes });
  const spines = look.shelf === 'lomos';
  const shelfToggle = (
    <button
      type="button"
      className="btn btn--icon view-toggle"
      onClick={() => updateLook({ shelf: spines ? 'portadas' : 'lomos' })}
      aria-label={spines ? 'Ver las portadas' : 'Ver los lomos'}
      title={spines ? 'Ver las portadas' : 'Ver los lomos, como en una estantería'}
    >
      <span aria-hidden="true">{spines ? '🖼️' : '📚'}</span>
    </button>
  );

  const openReview = (book: Book, outcome: Outcome) => setDialog({ kind: 'review', id: book.id, outcome, mode: 'finish' });

  /** Empieza a leer un libro elegido a mano (sin sorteo). */
  const startReading = (book: Book) =>
    apply((l) => start(l, book.id).library, `¡A leer! Empiezas «${book.title}» 📖`) && setDialog(null);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const lib = await importLibrary(file);
      if (library.books.length && !confirm(`Se va a sustituir tu estantería (${plural(library.books.length, 'libro', 'libros')}) por la de la copia (${plural(lib.books.length, 'libro', 'libros')}). ¿Seguimos?`)) return;
      setLibrary(lib);
      notify('Copia importada ✨');
    } catch (e) {
      notify(e instanceof LibraryError ? e.message : 'No se ha podido importar el archivo.');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const detail = dialog?.kind === 'detail' ? find(dialog.id) : undefined;
  const wishDetail = dialog?.kind === 'wish' ? library.wishes.find((w) => w.id === dialog.id) : undefined;
  const reviewing = dialog?.kind === 'review' ? find(dialog.id) : undefined;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <img className="brand-logo" src="icons/icon-192.png" alt="" width="52" height="52" />
          <div>
            <p className="brand-small">La biblioteca de</p>
            <h1 className="brand-name">{library.owner}</h1>
          </div>
        </div>
        <div className="top-actions">
          <button type="button" className="btn btn--primary" onClick={openAdd}>
            <span aria-hidden="true">＋</span> {inWishes ? 'Añadir deseo' : 'Añadir libro'}
          </button>
          <div className="menu-wrap">
            <button type="button" className="btn btn--icon" aria-label="Más opciones" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              ⋯
            </button>
            {menu && (
              <>
                <div className="menu-veil" onClick={() => setMenu(false)} />
                <div className="menu" role="menu">
                  {install.way !== 'installed' && (
                    <button type="button" role="menuitem" onClick={() => (setMenu(false), void startInstall())}>
                      📲 Instalar como app
                    </button>
                  )}
                  {!simple && (
                    <>
                      <button type="button" role="menuitem" onClick={() => (setMenu(false), setDialog({ kind: 'stats' }))}>
                        📊 Estadísticas y reto
                      </button>
                      <button type="button" role="menuitem" onClick={() => (setMenu(false), setDialog({ kind: 'calendar' }))}>
                        📅 Calendario de lecturas
                      </button>
                      <button type="button" role="menuitem" onClick={() => (setMenu(false), setDialog({ kind: 'achievements' }))}>
                        🏆 Logros
                      </button>
                    </>
                  )}
                  <button type="button" role="menuitem" onClick={() => (setMenu(false), setDialog({ kind: 'simple' }))}>
                    {simple ? '📚 Pasar al modo completo' : '🎲 Modo sencillo'}
                  </button>
                  <button type="button" role="menuitem" onClick={() => (setMenu(false), setDialog({ kind: 'look' }))}>
                    🎨 Colores y modo noche
                  </button>
                  <button type="button" role="menuitem" onClick={() => (setMenu(false), setDialog({ kind: 'rename' }))}>
                    ✏️ Mi nombre y trato
                  </button>
                  <button type="button" role="menuitem" onClick={() => (setMenu(false), exportLibrary(library), notify('Copia descargada'))}>
                    💾 Exportar copia
                  </button>
                  <button type="button" role="menuitem" onClick={() => (setMenu(false), fileInput.current?.click())}>
                    📂 Importar copia
                  </button>
                  <button type="button" role="menuitem" onClick={() => (setMenu(false), setDialog({ kind: 'importCsv' }))}>
                    📥 Importar de Goodreads o CSV
                  </button>
                </div>
              </>
            )}
            <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => void onImport(e.target.files?.[0])} />
          </div>
        </div>
      </header>

      {install.way !== 'installed' && !bannerClosed && isMobile() && (
        <div className="install-banner">
          <img src="icons/icon-192.png" alt="" width="44" height="44" />
          <p>
            <strong>Instálala en tu móvil</strong>
            <span>Se abre como una app y funciona sin conexión.</span>
          </p>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => void startInstall()}>
            Instalar
          </button>
          <button type="button" className="install-banner-x" onClick={closeBanner} aria-label="Cerrar aviso">
            ×
          </button>
        </div>
      )}

      {!simple && (
        <nav className="views" role="tablist" aria-label="Qué ver">
          <button type="button" role="tab" aria-selected={!inWishes} className={`view-tab${!inWishes ? ' is-on' : ''}`} onClick={() => setView('estanteria')}>
            📚 Mi estantería <span className="view-count">{library.books.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={inWishes} className={`view-tab${inWishes ? ' is-on' : ''}`} onClick={() => setView('deseos')}>
            💝 Mis deseos <span className="view-count">{library.wishes.length}</span>
          </button>
        </nav>
      )}

      {inWishes ? (
        <main className="content">
          <section className="wish-intro">
            <h2>Libros que quiero</h2>
            <p className="muted">Los que aún no tienes. Van aparte de tu estantería y no entran en el sorteo hasta que te hagas con ellos.</p>
          </section>

          {library.wishes.length > 0 && (
            <div className="toolbar">
              <div className="toolbar-right">
                <input className="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar título o autor…" aria-label="Buscar" />
                {shelfToggle}
              </div>
            </div>
          )}

          {library.wishes.length === 0 ? (
            <div className="empty">
              <div className="empty-shelf" aria-hidden="true" />
              <h2>Tu lista de deseos está vacía</h2>
              <p className="muted">Apunta los libros que te apetecen: los que te recomiendan, los que ves en la librería…</p>
              <button type="button" className="btn btn--primary btn--big" onClick={openAdd}>
                Añadir mi primer deseo
              </button>
            </div>
          ) : wishes.length === 0 ? (
            <p className="empty muted">No hay deseos que coincidan.</p>
          ) : (
            <Shelf items={wishes} view={look.shelf} onOpen={(w) => setDialog({ kind: 'wish', id: w.id })} itemClass={() => 'book--deseo'} describe={() => 'En tu lista de deseos'} />
          )}
        </main>
      ) : (
        <main className="content">
          {homeSections.map((id) => (
            <Fragment key={id}>
              {id === 'lectura' ? (
                <NowReading
                  reading={reading}
                  candidates={drawn ? 0 : candidates.length}
                  startable={pickable.length}
                  onFinish={(b) => openReview(b, 'terminado')}
                  onAbandon={(b) => openReview(b, 'abandonado')}
                  onOpen={(b) => setDialog({ kind: 'detail', id: b.id })}
                  onDraw={() => setDialog({ kind: 'draw' })}
                  onPick={() => setDialog({ kind: 'pick' })}
                  onAdd={() => setDialog({ kind: 'add' })}
                  onProgress={(b) => progressOf(b.id)}
                  readToday={(b) => pagesOn(library, b.id, today)}
                  timer={library.timer}
                  timeOf={(b) => timeOf(library, b.id)}
                  onTimerStart={timerStart}
                  onTimerStop={timerStop}
                  paceOf={(b) => pace(library, b)}
                  onCuriosities={(b) => setDialog({ kind: 'curious', id: b.id })}
                  streak={readingStreak}
                  onStreak={() => setDialog({ kind: 'stats' })}
                  onCalendar={() => setDialog({ kind: 'calendar' })}
                  simple={simple}
                />
              ) : id === 'cita' ? (
                <RandomQuote quotes={quotes} onOpen={(b) => setDialog({ kind: 'detail', id: b.id })} onShare={(q) => setDialog({ kind: 'quote', id: q.book.id, index: q.index })} />
              ) : id === 'resumen' ? (
                <ul className="stats" aria-label="Resumen">
                  <li>
                    <strong>{s.total}</strong> {s.total === 1 ? 'libro' : 'libros'}
                  </li>
                  <li>
                    <strong>{s.pendiente}</strong> por leer
                  </li>
                  <li>
                    <strong>{s.terminado}</strong> {s.terminado === 1 ? 'leído' : 'leídos'}
                  </li>
                  {s.abandonado > 0 && (
                    <li>
                      <strong>{s.abandonado}</strong> {s.abandonado === 1 ? 'abandonado' : 'abandonados'}
                    </li>
                  )}
                  {s.lent > 0 && (
                    <li>
                      <strong>{s.lent}</strong> {s.lent === 1 ? 'prestado' : 'prestados'}
                    </li>
                  )}
                  {s.average !== null && (
                    <li>
                      <strong>{s.average.toLocaleString('es-ES')}</strong> ★ de media
                    </li>
                  )}
                  <li className="stats-more">
                    <button type="button" onClick={() => setDialog({ kind: 'stats' })}>
                      {goal ? (
                        <>
                          🎯 <strong>{readThisYear}</strong> de {goal} en {thisYear}
                        </>
                      ) : (
                        <>📊 Estadísticas y reto</>
                      )}
                      <span aria-hidden="true"> ›</span>
                    </button>
                  </li>
                </ul>
              ) : (
                <>
                  {library.books.length > 0 && (
                    <div className="toolbar">
                      <div className="chips" role="tablist" aria-label="Filtrar">
                        {filters.map((f) => (
                          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={`chip${filter === f.id ? ' is-on' : ''}`} onClick={() => setFilter(f.id)}>
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <div className="toolbar-right">
                        <input className="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={simple ? 'Buscar título o autor…' : 'Buscar título, autor o etiqueta…'} aria-label="Buscar" />
                        <select className="select" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordenar">
                          <option value="recientes">Recientes</option>
                          <option value="titulo">Título</option>
                          <option value="autor">Autor</option>
                          <option value="puntuacion">Puntuación</option>
                        </select>
                        {shelfToggle}
                      </div>
                      {!simple && (
                        <div className="chips chips--tags" role="radiogroup" aria-label="Repartir en bibliotecas">
                          <span className="chips-label" aria-hidden="true">
                            🗂️
                          </span>
                          {groupings.map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              role="radio"
                              aria-checked={grouping === g.id}
                              className={`chip chip--group${grouping === g.id ? ' is-on' : ''}`}
                              onClick={() => updateLook({ group: g.id })}
                            >
                              {g.label}
                            </button>
                          ))}
                        </div>
                      )}
                      {!simple && tags.length > 0 && (
                        <div className="chips chips--tags" aria-label="Filtrar por etiqueta">
                          <span className="chips-label" aria-hidden="true">
                            🏷️
                          </span>
                          {tags.map((t) => {
                            const on = activeTag !== null && fold(activeTag) === fold(t.tag);
                            return (
                              <button key={t.tag} type="button" aria-pressed={on} className={`chip chip--tag${on ? ' is-on' : ''}`} onClick={() => setTag(on ? null : t.tag)}>
                                {t.tag} <span className="chip-count">{t.count}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {library.books.length === 0 ? (
                    <div className="empty">
                      <div className="empty-shelf" aria-hidden="true" />
                      <h2>Tu estantería está vacía</h2>
                      <p className="muted">Añade los libros que tienes en casa: escribe el título y te busco la portada.</p>
                      <button type="button" className="btn btn--primary btn--big" onClick={() => setDialog({ kind: 'add' })}>
                        Añadir mi primer libro
                      </button>
                      <button type="button" className="btn btn--link" onClick={() => setDialog({ kind: 'importCsv' })}>
                        o tráelos de Goodreads o de un CSV
                      </button>
                    </div>
                  ) : books.length === 0 ? (
                    <p className="empty muted">No hay libros que coincidan.</p>
                  ) : grouping !== 'ninguno' ? (
                    <ShelfGroups groups={groups} by={grouping} view={look.shelf} onOpen={(b) => setDialog({ kind: 'detail', id: b.id })} />
                  ) : (
                    <BookShelf books={books} view={look.shelf} onOpen={(b) => setDialog({ kind: 'detail', id: b.id })} />
                  )}
                </>
              )}
            </Fragment>
          ))}
        </main>
      )}

      <footer className="foot muted small">
        Tus libros se guardan en este navegador. Exporta una copia de vez en cuando · BookPlay v{__APP_VERSION__}
      </footer>

      {dialog?.kind === 'add' && (
        <AddBook
          key={dialog.n ?? 0}
          library={library}
          autoScan={dialog.scan}
          wish={dialog.wish}
          simple={simple}
          onClose={() => setDialog(null)}
          onAdd={(input, again) => {
            try {
              if (dialog.wish) {
                const { library: next, wish } = addWish(library, input);
                setLibrary(next);
                notify(`«${wish.title}» apuntado en tus deseos 💝`);
              } else {
                const { library: next, book, fulfilled } = addBook(library, input);
                setLibrary(next);
                notify(fulfilled ? `¡Deseo cumplido! «${book.title}» ya está en tu estantería 🎁` : `«${book.title}» ya está en tu estantería 📚`);
              }
              // Para meter muchos libros seguidos: se abre otra vez la cámara.
              setDialog(again ? { kind: 'add', scan: true, n: (dialog.n ?? 0) + 1, wish: dialog.wish } : null);
            } catch (e) {
              notify(e instanceof LibraryError ? e.message : 'No se ha podido añadir.');
            }
          }}
        />
      )}

      {dialog?.kind === 'draw' && (
        <DrawModal
          candidates={candidates}
          lent={lentPending}
          waiting={waitingInSeries(library)}
          onClose={() => setDialog(null)}
          onDraw={(excluded, weighted) => {
            try {
              const { library: next, book } = draw(library, excluded, undefined, undefined, weighted);
              setLibrary(next);
              return book;
            } catch (e) {
              notify(e instanceof LibraryError ? e.message : 'No se ha podido sortear.');
              return null;
            }
          }}
          onRedraw={(excluded, weighted) => {
            try {
              const { library: next, book } = redraw(library, excluded, undefined, undefined, weighted);
              setLibrary(next);
              return book;
            } catch (e) {
              notify(e instanceof LibraryError ? e.message : 'No se ha podido sortear otra vez.');
              return null;
            }
          }}
        />
      )}

      {dialog?.kind === 'pick' && (
        <PickModal books={pickable} waitingFor={(b) => waitingFor(library, b)} onPick={startReading} onClose={() => setDialog(null)} />
      )}

      {detail && (
        <BookDetail
          key={detail.id}
          book={detail}
          onClose={() => setDialog(null)}
          onSave={(patch) => apply((l) => updateBook(l, detail.id, patch), 'Cambios guardados') && setDialog(null)}
          onRemove={() => apply((l) => removeBook(l, detail.id), `«${detail.title}» ha salido de tu estantería`) && setDialog(null)}
          onFinish={(outcome) => openReview(detail, outcome)}
          onMarkRead={() => setDialog({ kind: 'review', id: detail.id, outcome: 'terminado', mode: 'markRead' })}
          onStart={() => startReading(detail)}
          timer={library.timer}
          timeRead={timeOf(library, detail.id)}
          pace={pace(library, detail)}
          timerOther={library.timer && library.timer.bookId !== detail.id ? find(library.timer.bookId)?.title : undefined}
          onTimerStart={() => timerStart(detail)}
          onTimerStop={timerStop}
          onCuriosities={() => setDialog({ kind: 'curious', id: detail.id, fromDetail: true })}
          onBackToPending={() => apply((l) => backToPending(l, detail.id), `«${detail.title}» vuelve a estar por leer`) && setDialog(null)}
          onProgress={progressOf(detail.id)}
          readToday={pagesOn(library, detail.id, today)}
          onAddQuote={(text) => apply((l) => addQuote(l, detail.id, text))}
          onRemoveQuote={(i) => apply((l) => removeQuote(l, detail.id, i))}
          onShareQuote={(index) => setDialog({ kind: 'quote', id: detail.id, index, fromDetail: true })}
          onLend={(to, since) => apply((l) => lend(l, detail.id, to, since), `Apuntado: «${detail.title}» está prestado 🤝`)}
          onReturn={() => apply((l) => giveBack(l, detail.id), `«${detail.title}» ha vuelto a casa 🏠`)}
          tagSuggestions={tags.map((t) => t.tag)}
          seriesSuggestions={allSeries(library, detail.id)}
          genreSuggestions={genreSuggestions(library, detail.id)}
          waitingFor={waitingFor(library, detail)}
          borrowers={borrowers}
          simple={simple}
        />
      )}

      {wishDetail && (
        <WishDetail
          key={wishDetail.id}
          wish={wishDetail}
          onClose={() => setDialog(null)}
          onSave={(patch) => apply((l) => updateWish(l, wishDetail.id, patch), 'Cambios guardados') && setDialog(null)}
          onRemove={() => apply((l) => removeWish(l, wishDetail.id), `«${wishDetail.title}» ha salido de tus deseos`) && setDialog(null)}
          onGot={(patch) =>
            apply((l) => gotWish(updateWish(l, wishDetail.id, patch), wishDetail.id).library, `¡Deseo cumplido! «${patch.title?.trim() || wishDetail.title}» ya está en tu estantería 🎁`) &&
            setDialog(null)
          }
        />
      )}

      {reviewing && dialog?.kind === 'review' && (
        <ReviewModal
          book={reviewing}
          outcome={dialog.outcome}
          onClose={() => setDialog(null)}
          onSave={(review) => {
            const celebrate = dialog.mode === 'finish' && dialog.outcome === 'terminado';
            // Qué toca después de cerrarlo: con el de la ruleta, girarla otra vez; con uno
            // elegido, seguir con los demás (si los hay).
            const others = reading.filter((b) => b.id !== reviewing.id);
            const next =
              reviewing.via !== 'elegido'
                ? 'Ya puedes girar la ruleta otra vez'
                : others.length === 1
                  ? `Sigues con «${others[0].title}»`
                  : others.length > 1
                    ? `Sigues con ${others.length} libros más`
                    : 'Ya puedes sortear el siguiente';
            const done =
              dialog.mode === 'markRead'
                ? apply((l) => markRead(l, reviewing.id, review), `«${reviewing.title}» marcado como leído`)
                : apply(
                    (l) => finish(l, reviewing.id, dialog.outcome, review),
                    // Al terminar, la fiesta ya dice lo que toca.
                    celebrate ? undefined : `Libro cerrado. ${next}`,
                  );
            if (!done) return;
            setDialog(null);
            if (celebrate) {
              const { title, author, cover } = reviewing;
              // Lo apuntado más lo que llevaba el cronómetro (que `finish` acaba de apuntar con las mismas reglas).
              const running = library.timer?.bookId === reviewing.id ? timerSeconds(library.timer) : 0;
              const time = timeOf(library, reviewing.id) + (running >= MIN_SESSION ? Math.min(running, MAX_SESSION) : 0);
              setParty({ key: Date.now(), title, author, cover, rating: review.rating, next, time: simple ? 0 : time });
            }
          }}
        />
      )}

      {dialog?.kind === 'install' && (
        <InstallModal
          way={install.way}
          hasBooks={library.books.length > 0}
          onPrompt={() => void startInstall()}
          onExport={() => (exportLibrary(library), notify('Copia descargada'))}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'stats' && (
        <StatsModal
          library={library}
          initialYear={dialog.year}
          onClose={() => setDialog(null)}
          onSetGoal={(year, books) => apply((l) => setGoal(l, year, books), books === null ? `Reto de ${year} quitado` : `¡Reto de ${year}: ${books} ${books === 1 ? 'libro' : 'libros'}! 🎯`)}
          onSummary={(year) => setDialog({ kind: 'summary', year })}
        />
      )}

      {dialog?.kind === 'summary' && (
        <SummaryModal library={library} year={dialog.year} notify={notify} onClose={() => setDialog({ kind: 'stats', year: dialog.year })} />
      )}

      {dialog?.kind === 'curious' && find(dialog.id) && <CuriositiesModal book={find(dialog.id)!} onClose={() => setDialog(dialog.fromDetail ? { kind: 'detail', id: dialog.id } : null)} />}

      {dialog?.kind === 'achievements' && <AchievementsModal library={library} onClose={() => setDialog(null)} />}

      {dialog?.kind === 'calendar' && <ReadingCalendar library={library} onOpen={(b) => setDialog({ kind: 'detail', id: b.id })} onClose={() => setDialog(null)} />}

      {dialog?.kind === 'quote' &&
        (() => {
          const book = find(dialog.id);
          const text = book?.quotes[dialog.index];
          if (!book || text === undefined) return null;
          return (
            <ShareImageModal
              title="Compartir la cita"
              render={() => renderQuoteCard({ text, book, owner: library.owner })}
              fileName={`cita-${dialog.id.slice(0, 8)}-${dialog.index + 1}.png`}
              shareTitle={`Una cita de «${book.title}»`}
              alt={`La cita de «${book.title}» como imagen`}
              hint="Con los colores de tu tema y en el formato de una publicación de Instagram."
              onClose={() => setDialog(dialog.fromDetail ? { kind: 'detail', id: dialog.id } : null)}
              notify={notify}
            />
          );
        })()}

      {dialog?.kind === 'importCsv' && (
        <ImportModal
          library={library}
          onClose={() => setDialog(null)}
          onImport={({ library: next, added, wishes }) => {
            setLibrary(next);
            setDialog(null);
            const books = Object.values(added).reduce((a, b) => a + b, 0);
            const parts = [books && plural(books, 'libro nuevo en tu estantería', 'libros nuevos en tu estantería'), wishes && plural(wishes, 'deseo', 'deseos')].filter(Boolean);
            notify(`Importados: ${parts.join(' y ')} 📥`);
          }}
        />
      )}

      {dialog?.kind === 'page' && find(dialog.id) && (
        <PageModal
          book={find(dialog.id)!}
          seconds={dialog.seconds}
          onSave={(page, pages) => progressOf(dialog.id)({ mode: 'pagina', value: page, pages, day: 'hoy' })}
          onClose={() => setDialog(dialog.fromDetail ? { kind: 'detail', id: dialog.id } : null)}
        />
      )}
      {dialog?.kind === 'look' && <AppearanceModal look={look} onChange={updateLook} onClose={() => setDialog(null)} />}

      {/* Quien ya tenía biblioteca antes del modo sencillo lo ve una vez; «Ahora no» deja la completa. */}
      {(dialog?.kind === 'simple' || (look.simple === null && !dialog)) && (
        <SimpleModeModal current={look.simple} onChoose={chooseMode} onClose={() => (look.simple === null ? chooseMode(false) : setDialog(null))} />
      )}

      {party && (
        <Celebration key={party.key} title={party.title} author={party.author} cover={party.cover} rating={party.rating} trato={library.trato} next={party.next} time={party.time} onDone={() => setParty(null)} />
      )}

      {trophy && !party && (
        <button type="button" className="toast toast--trophy" role="status" onClick={() => (setTrophy(null), setDialog({ kind: 'achievements' }))}>
          🏆 {trophy.length === 1 ? `¡Logro! ${trophy[0].icon} ${trophy[0].text}` : `¡${trophy.length} logros nuevos!`}
        </button>
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
