import { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';

interface Props {
  title: string;
  /** Dibuja la imagen. Se llama al abrir (y al reintentar). */
  render: () => Promise<Blob>;
  fileName: string;
  /** Título al compartir. */
  shareTitle: string;
  alt: string;
  hint: string;
  /** Para la tarjeta vertical de las historias, más alta. */
  tall?: boolean;
  onClose: () => void;
  notify: (msg: string) => void;
}

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; file: File; url: string };

/** Vista previa de una imagen hecha en la app, con botones para compartirla o descargarla. */
export function ShareImageModal({ title, render, fileName, shareTitle, alt, hint, tall, onClose, notify }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const draw = useRef(render);
  draw.current = render;

  useEffect(() => {
    let alive = true;
    let url = '';
    setState({ kind: 'loading' });
    draw
      .current()
      .then((blob) => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setState({ kind: 'ready', url, file: new File([blob], fileName, { type: 'image/png' }) });
      })
      .catch(() => alive && setState({ kind: 'error' }));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
    // Se dibuja una vez (o al reintentar): con el diálogo abierto los datos no cambian.
  }, [fileName, attempt]);

  const canShare = state.kind === 'ready' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [state.file] });

  const share = async () => {
    if (state.kind !== 'ready') return;
    try {
      await navigator.share({ files: [state.file], title: shareTitle });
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
    <Modal title={title} onClose={onClose}>
      <div className="summary">
        <div className={`summary-frame${tall ? '' : ' summary-frame--post'}`}>
          {state.kind === 'ready' ? (
            <img src={state.url} alt={alt} />
          ) : state.kind === 'loading' ? (
            <p className="picker-status">
              <span className="spinner" aria-hidden="true" /> Preparando la imagen…
            </p>
          ) : (
            <p className="picker-status picker-status--error">No se ha podido crear la imagen.</p>
          )}
        </div>
        <p className="muted small">{hint}</p>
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
