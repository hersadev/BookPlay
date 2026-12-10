import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { formatIsbn, looksLikeIsbn, normalizeIsbn } from '../engine/isbn';
import { allSeries, allTags, findDuplicate, findWish, genreSuggestions, type NewBook } from '../engine/library';
import { workSynopsis } from '../services/bookInfo';
import type { CoverResult } from '../services/covers';
import { lookupIsbn, type Edition } from '../services/isbnLookup';
import { looksSpanish, toSpanish } from '../services/translate';
import { cameraAvailable } from '../services/scanner';
import type { Library } from '../types';
import { BarcodeScanner } from './BarcodeScanner';
import { BookFacts, readFacts, type Facts } from './BookFacts';
import { Cover } from './Cover';
import { CoverPicker } from './CoverPicker';
import { Modal } from './Modal';
import { readSeries, SeriesFields, type SeriesDraft } from './SeriesFields';
import { GenreField } from './GenreField';
import { TagInput } from './TagInput';

interface Props {
  library: Library;
  /** Abrir directamente la cámara (al encadenar varios escaneos). */
  autoScan?: boolean;
  /** Para la lista de deseos: sin etiquetas, sin «ya lo he leído» y sin sorteo. */
  wish?: boolean;
  /** Modo sencillo: sin género ni etiquetas (la saga sí, que cuenta para el sorteo). */
  simple?: boolean;
  /** `again`: tras añadirlo, abrir el escáner para el siguiente. */
  onAdd: (book: NewBook, again: boolean) => void;
  onClose: () => void;
}

type Lookup =
  | { kind: 'idle' }
  | { kind: 'loading'; isbn: string }
  | { kind: 'found'; edition: Edition }
  | { kind: 'notfound'; isbn: string }
  | { kind: 'error'; isbn: string; message: string };

export function AddBook({ library, autoScan = false, wish = false, simple = false, onAdd, onClose }: Props) {
  const canScan = cameraAvailable();
  const [view, setView] = useState<'form' | 'scan'>(autoScan && canScan ? 'scan' : 'form');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [cover, setCover] = useState<string | null>(null);
  const [isbn, setIsbn] = useState<string | null>(null);
  const [facts, setFacts] = useState<Facts>({ pages: '', year: '', synopsis: '' });
  // Campos que ya no se rellenan solos: los escritos a mano y los que vienen del ISBN.
  const kept = useRef<Partial<Record<keyof Facts, boolean>>>({});
  const [synopsisBusy, setSynopsisBusy] = useState<string | null>(null);
  const synopsisCtrl = useRef<AbortController | null>(null);
  const [alreadyRead, setAlreadyRead] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [genre, setGenre] = useState('');
  const [series, setSeries] = useState<SeriesDraft>({ name: '', number: '' });
  const [nonce, setNonce] = useState(0);
  const [searchedFor, setSearchedFor] = useState('');
  const [lookup, setLookup] = useState<Lookup>({ kind: 'idle' });
  const [badIsbn, setBadIsbn] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const lookupCtrl = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      lookupCtrl.current?.abort();
      synopsisCtrl.current?.abort();
    },
    [],
  );

  const editFact = (field: keyof Facts, value: string) => {
    kept.current[field] = true;
    if (field === 'synopsis') stopSynopsis();
    setFacts((f) => ({ ...f, [field]: value }));
  };

  const stopSynopsis = () => {
    synopsisCtrl.current?.abort();
    setSynopsisBusy(null);
  };

  /**
   * Busca la sinopsis si hace falta y la traduce al español. Escribir en el campo lo cancela;
   * si no se puede traducir, se queda la original (en la ficha se puede volver a probar).
   */
  const prepareSynopsis = (text: string, workKey: string | null) => {
    const ctrl = new AbortController();
    synopsisCtrl.current = ctrl;
    void (async () => {
      try {
        if (!text && workKey) {
          setSynopsisBusy('Buscando la sinopsis…');
          text = await workSynopsis(workKey, ctrl.signal);
          if (ctrl.signal.aborted || kept.current.synopsis) return;
          setFacts((f) => ({ ...f, synopsis: text }));
        }
        if (!text || looksSpanish(text)) return;
        setSynopsisBusy('Traduciendo al español…');
        const es = await toSpanish(text, ctrl.signal);
        if (!ctrl.signal.aborted) setFacts((f) => (f.synopsis === text ? { ...f, synopsis: es } : f));
      } catch {
        /* sin sinopsis o sin traducir: se queda lo que hay */
      } finally {
        if (!ctrl.signal.aborted) setSynopsisBusy(null);
      }
    })();
  };

  /** Pone los datos de un resultado en los campos que se rellenan solos. */
  const fillFacts = (found: { pages: number | null; year: number | null; synopsis: string }, keep = false) => {
    const next = { pages: found.pages ? String(found.pages) : '', year: found.year ? String(found.year) : '', synopsis: found.synopsis };
    setFacts((f) => ({
      pages: kept.current.pages ? f.pages : next.pages,
      year: kept.current.year ? f.year : next.year,
      synopsis: kept.current.synopsis ? f.synopsis : next.synopsis,
    }));
    if (keep) for (const k of ['pages', 'year', 'synopsis'] as const) if (next[k]) kept.current[k] = true;
  };

  /** Al elegir una portada se rellenan las páginas, el año y la sinopsis de ese libro. */
  const pickResult = (r: CoverResult) => {
    stopSynopsis();
    fillFacts(r);
    if (!kept.current.synopsis) prepareSynopsis(r.synopsis, r.workKey);
  };

  const duplicate = findDuplicate(library, title, author, undefined, isbn);
  const wished = findWish(library, title, author, undefined, isbn);
  // En la lista de deseos no se mete lo que ya se tiene ni se repite un deseo.
  const blocked = wish && Boolean(duplicate || wished);
  // Solo cuenta el título: rellenar el autor desde una portada no obliga a buscar de nuevo.
  const searched = (nonce > 0 || lookup.kind === 'found') && searchedFor === title.trim();
  const busy = lookup.kind === 'loading';

  const findIsbn = async (code: string) => {
    setView('form');
    setIsbn(code);
    setBadIsbn(false);
    setLookup({ kind: 'loading', isbn: code });
    lookupCtrl.current?.abort();
    const ctrl = new AbortController();
    lookupCtrl.current = ctrl;
    try {
      const edition = await lookupIsbn(code, ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (!edition) {
        setLookup({ kind: 'notfound', isbn: code });
        // Si habían escrito el ISBN en el título, se vacía para que escriban el nombre.
        if (looksLikeIsbn(title)) setTitle('');
        setTimeout(() => titleInput.current?.focus(), 50);
        return;
      }
      setLookup({ kind: 'found', edition });
      setTitle(edition.title);
      setAuthor(edition.author);
      setCover(edition.cover);
      // Lo que dice la edición escaneada manda sobre lo que traigan otras portadas.
      stopSynopsis();
      kept.current = {};
      fillFacts(edition, true);
      if (edition.synopsis) prepareSynopsis(edition.synopsis, null);
      setSearchedFor(edition.title.trim());
    } catch (e) {
      if (!ctrl.signal.aborted) setLookup({ kind: 'error', isbn: code, message: e instanceof Error ? e.message : 'Algo ha fallado.' });
    }
  };

  const search = () => {
    if (!title.trim() || busy) return;
    // ¿Han escrito un ISBN en vez del título? Se busca esa edición.
    if (looksLikeIsbn(title)) {
      const code = normalizeIsbn(title);
      if (code) return void findIsbn(code);
      return setBadIsbn(true);
    }
    setCover(null);
    setSearchedFor(title.trim());
    setNonce((n) => n + 1);
  };

  const { pages, year, synopsis, pagesOk, yearOk } = readFacts(facts);
  const seriesRead = readSeries(series);
  const factsOk = pagesOk && yearOk && (wish || seriesRead.ok);
  const showFacts = searched || lookup.kind !== 'idle' || Boolean(facts.pages || facts.year || facts.synopsis);

  const add = (again: boolean) => {
    if (!title.trim() || busy || blocked || !factsOk || looksLikeIsbn(title)) return;
    const data = { title, author, cover, isbn, pages, year, synopsis };
    onAdd(wish ? data : { ...data, alreadyRead, tags, series: seriesRead.series, genre }, again);
  };

  const enter = () => {
    if (!title.trim()) return;
    // El primer Enter busca la portada; el segundo (o el botón de añadir) guarda.
    if (!searched) return search();
    add(false);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    enter();
  };

  // El formulario no tiene botón de envío (añadir no debe buscar), así que Enter se gestiona aquí.
  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'radio') {
      e.preventDefault();
      enter();
    }
  };

  if (view === 'scan') {
    return (
      <Modal title="Escanear el libro" onClose={onClose} wide>
        <BarcodeScanner onIsbn={findIsbn} onCancel={() => setView('form')} />
      </Modal>
    );
  }

  const edition = lookup.kind === 'found' ? lookup.edition : null;

  return (
    <Modal title={wish ? 'Añadir a mis deseos' : 'Añadir un libro'} onClose={onClose} wide>
      <form onSubmit={submit} onKeyDown={onKeyDown} className="form">
        {canScan && (
          <>
            <button type="button" className="btn btn--scan" onClick={() => setView('scan')}>
              <span aria-hidden="true">📷</span> Escanear el código de barras
            </button>
            <p className="or">
              <span>o escribe el título</span>
            </p>
          </>
        )}

        {lookup.kind === 'loading' && (
          <div className="picker-status">
            <span className="spinner" aria-hidden="true" /> Buscando el ISBN {formatIsbn(lookup.isbn)}…
          </div>
        )}
        {lookup.kind === 'notfound' && (
          <p className="warn">
            No encuentro el ISBN {formatIsbn(lookup.isbn)}. Escribe el título y te busco la portada; el ISBN se guarda igualmente.
          </p>
        )}
        {lookup.kind === 'error' && (
          <p className="warn">
            {lookup.message}{' '}
            <button type="button" className="btn btn--link" onClick={() => findIsbn(lookup.isbn)}>
              Reintentar
            </button>
          </p>
        )}

        {edition && (
          <button type="button" className={`edition${cover === edition.cover ? ' is-picked' : ''}`} onClick={() => setCover(edition.cover)}>
            <Cover title={edition.title} author={edition.author} cover={edition.cover} className="cover--sm" />
            <span className="edition-text">
              <span className="eyebrow">Tu edición</span>
              <strong>{edition.title}</strong>
              {edition.author && <span>{edition.author}</span>}
              <span className="muted small">
                ISBN {formatIsbn(edition.isbn)}
                {edition.pages ? ` · ${edition.pages} págs.` : ''}
                {edition.year ? ` · ${edition.year}` : ''}
              </span>
            </span>
          </button>
        )}

        <label className="field">
          <span>Título</span>
          <input
            ref={titleInput}
            value={title}
            onChange={(e) => (setTitle(e.target.value), setBadIsbn(false))}
            placeholder={canScan ? 'Ej.: Orgullo y prejuicio' : 'Título o ISBN'}
            maxLength={200}
            required
            data-autofocus={!canScan || undefined}
          />
        </label>
        {badIsbn && <p className="warn">Eso parece un ISBN, pero no es válido. Revisa las cifras.</p>}
        <label className="field">
          <span>
            Autor/a <small>(opcional, ayuda a encontrar la portada)</small>
          </span>
          <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Ej.: Jane Austen" maxLength={200} />
        </label>

        <button type="button" className="btn btn--soft" onClick={search} disabled={!title.trim() || busy}>
          🔎 {edition ? 'Buscar otras portadas' : nonce ? 'Buscar otra vez' : 'Buscar portada'}
        </button>

        <CoverPicker
          title={title}
          author={author}
          value={cover}
          searchNonce={nonce}
          autoPick={!edition}
          onPick={(c, r) => {
            setCover(c);
            if (r?.author && !author.trim()) setAuthor(r.author);
            if (r) pickResult(r);
          }}
        />

        {showFacts && <BookFacts value={facts} onChange={editFact} synopsisBusy={synopsisBusy} />}

        {wish ? (
          <p className="muted small">Los deseos van aparte: no están en tu estantería ni entran en el sorteo hasta que los tengas.</p>
        ) : (
          <>
            <SeriesFields value={series} onChange={setSeries} suggestions={allSeries(library)} />
            {!simple && (
              <>
                <GenreField value={genre} onChange={setGenre} suggestions={genreSuggestions(library)} />
                <TagInput value={tags} onChange={setTags} suggestions={allTags(library).map((t) => t.tag)} />
              </>
            )}

            <fieldset className="segmented">
              <legend>¿Lo has leído ya?</legend>
              <label className={!alreadyRead ? 'is-on' : ''}>
                <input type="radio" name="read" checked={!alreadyRead} onChange={() => setAlreadyRead(false)} />
                Por leer · entra en el sorteo
              </label>
              <label className={alreadyRead ? 'is-on' : ''}>
                <input type="radio" name="read" checked={alreadyRead} onChange={() => setAlreadyRead(true)} />
                Ya lo he leído
              </label>
            </fieldset>
          </>
        )}

        {duplicate && (
          <p className="warn">
            {wish ? 'Ya' : 'Ojo: ya'} tienes «{duplicate.title}» en tu estantería{isbn && duplicate.isbn === isbn ? ' (la misma edición)' : ''}.
          </p>
        )}
        {wished && !duplicate && (
          <p className={wish ? 'warn' : 'note'}>
            {wish ? `«${wished.title}» ya está en tu lista de deseos.` : `Estaba en tu lista de deseos: al añadirlo sale de ella ✨`}
          </p>
        )}

        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancelar
          </button>
          {canScan && isbn && (
            <button type="button" className="btn btn--soft" disabled={!title.trim() || busy || blocked || !factsOk} onClick={() => add(true)}>
              Añadir y escanear otro
            </button>
          )}
          <button type="button" className="btn btn--primary" disabled={!title.trim() || busy || blocked || !factsOk} onClick={() => add(false)}>
            {wish ? 'Añadir a mis deseos' : 'Añadir a mi estantería'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
