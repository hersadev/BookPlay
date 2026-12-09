import { useEffect, useState, type FormEvent } from 'react';
import { findCuriosities, type Curiosities, type Search } from '../services/curiosities';
import type { Book } from '../types';
import { Modal } from './Modal';

interface Props {
  book: Book;
  onClose: () => void;
}

type Tab = 'libro' | 'autor' | 'otra';

/** Cuántas curiosidades se ven a la vez; «Otras» enseña las siguientes. */
const PAGE = 3;

/** Lo ya buscado en esta sesión, para no repetir peticiones al cambiar de pestaña. */
const cache = new Map<string, Curiosities | null>();

type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error' } | { kind: 'done'; result: Curiosities | null };

/**
 * Buscador de curiosidades del libro que lees o de su autor, en Wikipedia. Se puede buscar
 * también otra cosa (un personaje, el lugar donde pasa…).
 */
export function CuriositiesModal({ book, onClose }: Props) {
  const author = book.author.trim();
  const [tab, setTab] = useState<Tab>('libro');
  const [typed, setTyped] = useState('');
  const [custom, setCustom] = useState('');
  // Artículos descartados con «No es este», por búsqueda.
  const [skip, setSkip] = useState<Record<string, string[]>>({});
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [page, setPage] = useState(0);

  // El libro se busca con su autor (para no dar con otro del mismo nombre), pero el artículo
  // que se elige es el que se llama como el libro.
  const search: Search =
    tab === 'libro' ? { query: [book.title, author].filter(Boolean).join(' '), wanted: book.title, book: true } : { query: tab === 'autor' ? author : custom };
  const query = search.query;
  const skipped = skip[query] ?? [];
  const key = `${query}\n${skipped.join('\n')}`;

  useEffect(() => {
    setPage(0);
    if (!query.trim()) return setState({ kind: 'idle' });
    if (cache.has(key)) return setState({ kind: 'done', result: cache.get(key)! });
    const ctrl = new AbortController();
    setState({ kind: 'loading' });
    findCuriosities(search, ctrl.signal, skipped)
      .then((result) => {
        cache.set(key, result);
        setState({ kind: 'done', result });
      })
      .catch(() => !ctrl.signal.aborted && setState({ kind: 'error' }));
    return () => ctrl.abort();
    // `key` ya lleva la búsqueda y los descartes.
  }, [key]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!typed.trim()) return;
    setCustom(typed.trim());
    setTab('otra');
  };

  const result = state.kind === 'done' ? state.result : null;
  const notThis = () => result && setSkip((s) => ({ ...s, [query]: [...skipped, `${result.lang}:${result.title}`] }));
  const pages = result ? Math.ceil(result.facts.length / PAGE) : 0;
  const shown = result ? result.facts.slice(page * PAGE, page * PAGE + PAGE) : [];

  return (
    <Modal title="Curiosidades" onClose={onClose} wide>
      <div className="curious">
        <div className="seg" role="tablist" aria-label="Sobre qué">
          <button type="button" role="tab" aria-selected={tab === 'libro'} className={tab === 'libro' ? 'is-on' : ''} onClick={() => setTab('libro')}>
            📖 El libro
          </button>
          {author && (
            <button type="button" role="tab" aria-selected={tab === 'autor'} className={tab === 'autor' ? 'is-on' : ''} onClick={() => setTab('autor')}>
              ✍️ {author}
            </button>
          )}
          {custom && (
            <button type="button" role="tab" aria-selected={tab === 'otra'} className={tab === 'otra' ? 'is-on' : ''} onClick={() => setTab('otra')}>
              🔎 {custom}
            </button>
          )}
        </div>

        <form className="curious-search" onSubmit={submit}>
          <input
            className="search search--full"
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Buscar otra cosa: un personaje, un lugar, la saga…"
            aria-label="Buscar en Wikipedia"
            maxLength={120}
          />
          <button type="submit" className="btn btn--soft btn--sm" disabled={!typed.trim()}>
            Buscar
          </button>
        </form>

        {state.kind === 'loading' && (
          <p className="curious-status muted" role="status">
            <span className="spinner" aria-hidden="true" /> Buscando curiosidades…
          </p>
        )}
        {state.kind === 'error' && (
          <p className="curious-status muted" role="status">
            No se ha podido conectar con Wikipedia. Comprueba la conexión y vuelve a intentarlo.
          </p>
        )}
        {state.kind === 'done' && !result && (
          <p className="curious-status muted" role="status">
            {skipped.length ? 'No hay más artículos que encajen.' : 'No he encontrado nada en Wikipedia. Prueba a buscarlo de otra forma.'}
            {skipped.length > 0 && (
              <>
                {' '}
                <button type="button" className="btn btn--link" onClick={() => setSkip((s) => ({ ...s, [query]: [] }))}>
                  Volver al primero
                </button>
              </>
            )}
          </p>
        )}

        {result && (
          <article className="curious-card">
            <header className="curious-head">
              {result.thumbnail && <img src={result.thumbnail} alt="" className="curious-thumb" referrerPolicy="no-referrer" loading="lazy" />}
              <div>
                <h3>{result.title}</h3>
                {result.summary && <p>{result.summary}</p>}
              </div>
            </header>

            {shown.length > 0 ? (
              <section aria-label="¿Sabías que…?">
                <p className="eyebrow">¿Sabías que…?</p>
                <ul className="curious-facts">
                  {shown.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                {pages > 1 && (
                  <button type="button" className="btn btn--soft btn--sm" onClick={() => setPage((p) => (p + 1) % pages)}>
                    🎲 {page + 1 < pages ? 'Otras curiosidades' : 'Volver a las primeras'}
                  </button>
                )}
              </section>
            ) : (
              <p className="muted small">El artículo no trae más curiosidades que esta presentación.</p>
            )}

            <footer className="curious-foot small">
              <span className="muted">
                De la Wikipedia {result.lang === 'es' ? 'en español' : 'en inglés'}
                {result.translated === 'si' && ', traducido'}
                {result.translated === 'fallo' && ' (no se ha podido traducir todo)'}.
              </span>
              <a href={result.url} target="_blank" rel="noreferrer">
                Leer el artículo ↗
              </a>
              <button type="button" className="btn btn--link" onClick={notThis}>
                ¿No es este? Buscar otro
              </button>
            </footer>
          </article>
        )}
      </div>
    </Modal>
  );
}
