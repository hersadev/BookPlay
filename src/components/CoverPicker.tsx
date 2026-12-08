import { useEffect, useRef, useState } from 'react';
import { searchCovers, type CoverResult } from '../services/covers';
import { Cover } from './Cover';

interface Props {
  title: string;
  author: string;
  value: string | null;
  onPick: (cover: string | null, result?: CoverResult) => void;
  /** Contador que sube cada vez que el padre quiere lanzar la búsqueda. */
  searchNonce: number;
  /** Marca sola la primera portada encontrada (al añadir un libro nuevo). */
  autoPick?: boolean;
}

type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'done'; results: CoverResult[] };

export function CoverPicker({ title, author, value, onPick, searchNonce, autoPick }: Props) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const query = useRef({ title, author });
  query.current = { title, author };
  const pick = useRef(onPick);
  pick.current = onPick;
  const auto = useRef(autoPick);
  auto.current = autoPick;

  useEffect(() => {
    if (searchNonce === 0 || !query.current.title.trim()) return;
    const ctrl = new AbortController();
    setState({ kind: 'loading' });
    searchCovers(query.current.title, query.current.author, ctrl.signal)
      .then((results) => {
        if (ctrl.signal.aborted) return;
        setState({ kind: 'done', results });
        if (auto.current && results[0]) pick.current(results[0].cover, results[0]);
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setState({ kind: 'error', message: e instanceof Error ? e.message : 'Algo ha fallado.' });
      });
    return () => ctrl.abort();
  }, [searchNonce]);

  if (state.kind === 'idle') return null;
  if (state.kind === 'loading') {
    return (
      <div className="picker-status">
        <span className="spinner" aria-hidden="true" /> Buscando portadas…
      </div>
    );
  }
  if (state.kind === 'error') return <p className="picker-status picker-status--error">{state.message} Puedes guardarlo sin portada.</p>;

  return (
    <div className="picker">
      <p className="picker-hint">
        {state.results.length ? 'Elige la portada que tienes en casa:' : 'No he encontrado portadas. Prueba con el autor, o guárdalo con una portada de las mías.'}
      </p>
      <div className="picker-grid" role="listbox" aria-label="Portadas encontradas">
        {state.results.map((r) => (
          <button
            key={r.key}
            type="button"
            role="option"
            aria-selected={value === r.cover}
            className={`picker-item${value === r.cover ? ' is-picked' : ''}`}
            onClick={() => onPick(r.cover, r)}
            title={[r.title, r.author, r.year].filter(Boolean).join(' · ')}
          >
            <Cover title={r.title} author={r.author} cover={r.cover} />
          </button>
        ))}
        <button
          type="button"
          role="option"
          aria-selected={value === null}
          className={`picker-item${value === null ? ' is-picked' : ''}`}
          onClick={() => onPick(null)}
          title="Sin portada: te diseño una"
        >
          <Cover title={title || 'Mi libro'} author={author} cover={null} />
          <span className="picker-none">Sin portada</span>
        </button>
      </div>
    </div>
  );
}
