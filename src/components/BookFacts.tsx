import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { cleanPages, cleanYear, MAX_PAGES, MAX_SYNOPSIS } from '../engine/library';
import { looksSpanish, toSpanish, TranslateError } from '../services/translate';

export interface Facts {
  pages: string;
  year: string;
  synopsis: string;
}

export const factsOf = (b: { pages: number | null; year: number | null; synopsis: string }): Facts => ({
  pages: b.pages ? String(b.pages) : '',
  year: b.year ? String(b.year) : '',
  synopsis: b.synopsis,
});

/** Lo escrito en los campos, ya validado: `ok` es falso si hay un número que no vale. */
export function readFacts(f: Facts) {
  const pages = f.pages.trim() ? cleanPages(Number(f.pages)) : null;
  const year = f.year.trim() ? cleanYear(Number(f.year)) : null;
  return {
    pages,
    year,
    synopsis: f.synopsis,
    pagesOk: !f.pages.trim() || pages !== null,
    yearOk: !f.year.trim() || year !== null,
  };
}

interface Props {
  value: Facts;
  onChange: (field: keyof Facts, value: string) => void;
  /** Texto bajo las páginas (para qué sirven). */
  pagesHint?: string;
  /** Lo que se está haciendo con la sinopsis fuera («Buscando…», «Traduciendo…»). */
  synopsisBusy?: string | null;
}

/** Páginas, año y sinopsis de un libro. */
export function BookFacts({ value, onChange, pagesHint, synopsisBusy }: Props) {
  const { pagesOk, yearOk } = readFacts(value);
  return (
    <div className="facts">
      <div className="facts-row">
        <label className="field field--short">
          <span>
            Páginas {pagesHint && <small>({pagesHint})</small>}
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_PAGES}
            value={value.pages}
            onChange={(e) => onChange('pages', e.target.value)}
            aria-invalid={!pagesOk}
          />
        </label>
        <label className="field field--short">
          <span>Año</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={new Date().getFullYear() + 1}
            value={value.year}
            onChange={(e) => onChange('year', e.target.value)}
            aria-invalid={!yearOk}
            placeholder="Ej.: 1813"
          />
        </label>
      </div>
      <Synopsis value={value.synopsis} onChange={(s) => onChange('synopsis', s)} busy={synopsisBusy} />
    </div>
  );
}

function Busy({ text }: { text: string }) {
  return (
    <p className="picker-status small" role="status">
      <span className="spinner" aria-hidden="true" /> {text}
    </p>
  );
}

/**
 * La sinopsis se lee recortada, se despliega con «Leer más» y se edita aparte. Si está en
 * otro idioma, ofrece traducirla al español.
 */
export function Synopsis({ value, onChange, busy }: { value: string; onChange?: (s: string) => void; busy?: string | null }) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const ctrl = useRef<AbortController | null>(null);
  const id = useId();

  useEffect(() => () => ctrl.current?.abort(), []);
  // Si el texto cambia (a mano o desde fuera), se olvida el aviso de error.
  useEffect(() => setProblem(null), [value]);

  const translate = async () => {
    if (!onChange) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setTranslating(true);
    setProblem(null);
    try {
      const es = await toSpanish(value, c.signal);
      if (!c.signal.aborted) onChange(es);
    } catch (e) {
      if (!c.signal.aborted) setProblem(e instanceof TranslateError ? e.message : 'No se ha podido traducir.');
    } finally {
      if (!c.signal.aborted) setTranslating(false);
    }
  };

  // «Leer más» solo si el texto no cabe en las líneas que se enseñan.
  useLayoutEffect(() => {
    const el = text.current;
    if (el && !open) setLong(el.scrollHeight > el.clientHeight + 2);
  }, [value, open, editing]);

  if (editing && onChange) {
    return (
      <label className="field">
        <span>Sinopsis</span>
        <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={6} maxLength={MAX_SYNOPSIS} placeholder="De qué va el libro…" autoFocus />
        <button type="button" className="btn btn--link synopsis-done" onClick={() => setEditing(false)}>
          Listo
        </button>
      </label>
    );
  }

  if (!value.trim()) {
    if (busy) return <Busy text={busy} />;
    return onChange ? (
      <button type="button" className="btn btn--link synopsis-add" onClick={() => setEditing(true)}>
        ＋ Añadir sinopsis
      </button>
    ) : null;
  }

  return (
    <div className="synopsis">
      <span className="synopsis-label">Sinopsis</span>
      <div className="synopsis-box">
        <p id={id} ref={text} className={`synopsis-text${open ? ' is-open' : ''}`}>
          {value}
        </p>
      </div>
      {(busy || translating) && <Busy text={busy ?? 'Traduciendo al español…'} />}
      {problem && <p className="picker-status picker-status--error small">{problem}</p>}
      <div className="synopsis-actions">
        {onChange && !busy && !translating && !looksSpanish(value) && (
          <button type="button" className="btn btn--link" onClick={() => void translate()}>
            🌐 Traducir al español
          </button>
        )}
        {(long || open) && (
          <button type="button" className="btn btn--link" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
            {open ? 'Leer menos' : 'Leer más'}
          </button>
        )}
        {onChange && (
          <button type="button" className="btn btn--link" onClick={() => setEditing(true)}>
            Editar
          </button>
        )}
      </div>
    </div>
  );
}
