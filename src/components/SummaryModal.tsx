import { useEffect, useState } from 'react';
import { yearStats } from '../engine/library';
import { renderYearCard } from '../services/yearCard';
import type { Library } from '../types';
import { Modal } from './Modal';

interface Props {
  library: Library;
  year: number;
  onClose: () => void;
  notify: (msg: string) => void;
}

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; file: File; url: string };

/** Vista previa de la tarjeta del año, con botones para compartirla o descargarla. */
export function SummaryModal({ library, year, onClose, notify }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    let url = '';
    setState({ kind: 'loading' });
    renderYearCard({ owner: library.owner, stats: yearStats(library, year) })
      .then((blob) => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setState({ kind: 'ready', url, file: new File([blob], `bookplay-${year}.png`, { type: 'image/png' }) });
      })
      .catch(() => alive && setState({ kind: 'error' }));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
    // Se dibuja una vez por año (o al reintentar): con el diálogo abierto los libros no cambian.
  }, [year, attempt]);

  const canShare = state.kind === 'ready' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [state.file] });

  const share = async () => {
    if (state.kind !== 'ready') return;
    try {
      await navigator.share({ files: [state.file], title: `Mi año lector ${year}` });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') notify('No se ha podido compartir. Descárgala y súbela a mano.');
    }
  };

  const download = () => {
    if (state.kind !== 'ready') return;
    const a = document.createElement('a');
    a.href = state.url;
    a.download = state.file.name;
    document.body.append(a);
    a.click();
    a.remove();
    notify('Imagen descargada');
  };

  return (
    <Modal title={`Tu año ${year}`} onClose={onClose}>
      <div className="summary">
        <div className="summary-frame">
          {state.kind === 'ready' ? (
            <img src={state.url} alt={`Resumen de tus lecturas de ${year}`} />
          ) : state.kind === 'loading' ? (
            <p className="picker-status">
              <span className="spinner" aria-hidden="true" /> Preparando tu tarjeta…
            </p>
          ) : (
            <p className="picker-status picker-status--error">No se ha podido crear la imagen.</p>
          )}
        </div>
        <p className="muted small">Tiene el tamaño de una historia de Instagram. Compártela desde aquí o descárgala y súbela.</p>
        <div className="actions">
          {state.kind === 'error' && (
            <button type="button" className="btn btn--ghost" onClick={() => setAttempt((n) => n + 1)}>
              Reintentar
            </button>
          )}
          <button type="button" className={`btn ${canShare ? 'btn--ghost' : 'btn--primary'}`} onClick={download} disabled={state.kind !== 'ready'}>
            Descargar imagen
          </button>
          {canShare && (
            <button type="button" className="btn btn--primary" onClick={() => void share()}>
              Compartir
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
