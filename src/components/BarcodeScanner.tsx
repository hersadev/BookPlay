import { useEffect, useRef, useState, type FormEvent } from 'react';
import { normalizeIsbn } from '../engine/isbn';
import { createScanner } from '../services/scanner';

interface Props {
  onIsbn: (isbn: string) => void;
  onCancel: () => void;
}

type State =
  | { kind: 'starting' }
  | { kind: 'scanning' }
  | { kind: 'denied' }
  | { kind: 'nocamera' }
  | { kind: 'error'; message: string };

const EVERY_MS = 120;

export function BarcodeScanner({ onIsbn, onCancel }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<State>({ kind: 'starting' });
  const [notIsbn, setNotIsbn] = useState(false);
  const [torch, setTorch] = useState<{ on: boolean; track: MediaStreamTrack } | null>(null);
  const [manual, setManual] = useState('');
  const [manualError, setManualError] = useState('');
  const done = useRef(onIsbn);
  done.current = onIsbn;

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout>;

    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };

    (async () => {
      try {
        const [media, scanner] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          }),
          createScanner(),
        ]);
        stream = media;
        if (stopped || !video.current) return stop();
        video.current.srcObject = media;
        await video.current.play();
        setState({ kind: 'scanning' });

        const track = media.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
        if (caps.torch) setTorch({ on: false, track });

        const tick = async () => {
          if (stopped || !video.current) return;
          try {
            for (const code of await scanner.detect(video.current)) {
              const isbn = normalizeIsbn(code);
              if (isbn) {
                navigator.vibrate?.(60);
                stop();
                done.current(isbn);
                return;
              }
              // Otros EAN (el del precio, por ejemplo) no son el ISBN.
              setNotIsbn(true);
            }
          } catch {
            // Un fotograma que falla no detiene el escáner.
          }
          timer = setTimeout(tick, EVERY_MS);
        };
        tick();
      } catch (e) {
        if (stopped) return;
        const name = e instanceof DOMException ? e.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError') setState({ kind: 'denied' });
        else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError') setState({ kind: 'nocamera' });
        else setState({ kind: 'error', message: 'No se ha podido abrir el escáner.' });
        stop();
      }
    })();

    return stop;
  }, []);

  const toggleTorch = async () => {
    if (!torch) return;
    try {
      await torch.track.applyConstraints({ advanced: [{ torch: !torch.on } as MediaTrackConstraintSet] });
      setTorch({ ...torch, on: !torch.on });
    } catch {
      setTorch(null);
    }
  };

  const submitManual = (e: FormEvent) => {
    e.preventDefault();
    const isbn = normalizeIsbn(manual);
    if (isbn) done.current(isbn);
    else setManualError('Ese número no es un ISBN válido. Revisa que estén todas las cifras.');
  };

  const live = state.kind === 'starting' || state.kind === 'scanning';

  return (
    <div className="scanner">
      {live ? (
        <div className="scanner-view">
          <video ref={video} playsInline muted aria-label="Vista de la cámara" />
          <div className="scanner-frame" aria-hidden="true">
            <span className="scanner-laser" />
          </div>
          {state.kind === 'starting' && (
            <div className="scanner-veil">
              <span className="spinner" aria-hidden="true" /> Abriendo la cámara…
            </div>
          )}
          {torch && (
            <button type="button" className={`scanner-torch${torch.on ? ' is-on' : ''}`} onClick={toggleTorch} aria-pressed={torch.on} aria-label="Linterna">
              🔦
            </button>
          )}
        </div>
      ) : (
        <div className="scanner-problem">
          <span aria-hidden="true">📷</span>
          {state.kind === 'denied' && (
            <p>
              No tengo permiso para usar la cámara. Actívalo en los ajustes del navegador (el candado o «Aa» junto a la dirección) y vuelve a intentarlo, o escribe el
              ISBN abajo.
            </p>
          )}
          {state.kind === 'nocamera' && <p>No encuentro ninguna cámara disponible. Escribe el ISBN abajo.</p>}
          {state.kind === 'error' && <p>{state.message} Escribe el ISBN abajo.</p>}
        </div>
      )}

      <p className="scanner-hint" aria-live="polite">
        {notIsbn ? 'Ese código no es el ISBN. Busca el que empieza por 978 o 979.' : 'Apunta al código de barras de la contraportada.'}
      </p>

      <form className="scanner-manual" onSubmit={submitManual}>
        <label className="field">
          <span>
            ¿No se lee? <small>Escribe el número que hay bajo las barras</small>
          </span>
          <input
            value={manual}
            onChange={(e) => (setManual(e.target.value), setManualError(''))}
            inputMode="numeric"
            placeholder="978…"
            maxLength={20}
            aria-invalid={!!manualError}
          />
        </label>
        <button type="submit" className="btn btn--soft" disabled={!manual.trim()}>
          Buscar
        </button>
      </form>
      {manualError && <p className="warn">{manualError}</p>}

      <div className="actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          Escribir el título
        </button>
      </div>
    </div>
  );
}
