import { useEffect, useRef, useState } from 'react';
import { findInfo } from '../services/fillInfo';
import { toSpanish } from '../services/translate';
import type { Facts } from './BookFacts';

interface Props {
  query: { title: string; author: string; isbn: string | null };
  facts: Facts;
  cover: string | null;
  /** Los datos con los huecos rellenos; `cover` solo viene si el libro no tenía portada. */
  onFill: (facts: Facts, cover?: string | null) => void;
}

type State = { kind: 'idle' } | { kind: 'loading'; text: string } | { kind: 'done'; message: string } | { kind: 'error'; message: string };

const NAMES: Record<keyof Facts | 'cover', string> = { pages: 'las páginas', year: 'el año', synopsis: 'la sinopsis', cover: 'la portada' };

function list(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;
}

/**
 * «Completar con Open Library»: rellena lo que le falte al libro (páginas, año, sinopsis y,
 * si no tenía, portada) sin tocar lo que ya está escrito. No se guarda hasta «Guardar cambios».
 */
export function FillButton({ query, facts, cover, onFill }: Props) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const missing = (['pages', 'year', 'synopsis'] as const).filter((k) => !facts[k].trim());
  if (missing.length === 0 && cover && state.kind !== 'done') return null;

  const run = async () => {
    if (!query.title.trim()) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState({ kind: 'loading', text: 'Buscando en Open Library…' });
    try {
      const found = await findInfo(query, c.signal);
      if (c.signal.aborted) return;
      let untranslated = false;
      if (found?.synopsis && !facts.synopsis.trim()) {
        setState({ kind: 'loading', text: 'Traduciendo la sinopsis…' });
        try {
          found.synopsis = await toSpanish(found.synopsis, c.signal);
        } catch {
          untranslated = true;
        }
        if (c.signal.aborted) return;
      }
      const next = { ...facts };
      const added: string[] = [];
      if (found) {
        if (!next.pages.trim() && found.pages) (next.pages = String(found.pages)), added.push(NAMES.pages);
        if (!next.year.trim() && found.year) (next.year = String(found.year)), added.push(NAMES.year);
        if (!next.synopsis.trim() && found.synopsis) (next.synopsis = found.synopsis), added.push(NAMES.synopsis);
      }
      const newCover = !cover && found?.cover ? found.cover : undefined;
      if (newCover) added.push(NAMES.cover);
      if (added.length) onFill(next, newCover);
      setState({
        kind: 'done',
        message: added.length
          ? `Añadido: ${list(added)}. Revísalo y guarda los cambios.${untranslated ? ' La sinopsis no se ha podido traducir: prueba con «Traducir al español».' : ''}`
          : 'No he encontrado nada más de este libro.',
      });
    } catch {
      if (!c.signal.aborted) setState({ kind: 'error', message: 'No se ha podido conectar con Open Library.' });
    }
  };

  return (
    <div className="fill">
      {state.kind === 'loading' ? (
        <p className="picker-status small">
          <span className="spinner" aria-hidden="true" /> {state.text}
        </p>
      ) : (
        missing.length + (cover ? 0 : 1) > 0 && (
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={() => void run()}
            disabled={!query.title.trim()}
            title={`Buscar ${list([...missing.map((k) => NAMES[k]), ...(cover ? [] : [NAMES.cover])])}`}
          >
            ✨ Completar con Open Library
          </button>
        )
      )}
      {state.kind === 'done' && (
        <p className="muted small" role="status">
          {state.message}
        </p>
      )}
      {state.kind === 'error' && (
        <p className="picker-status picker-status--error small" role="status">
          {state.message}
        </p>
      )}
    </div>
  );
}
