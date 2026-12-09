import { useEffect, useRef, useState } from 'react';
import { searchCovers, type CoverResult } from '../services/covers';
import { isPhoto, openPhoto } from '../services/photoCover';
import { Cover } from './Cover';
import { CropEditor, type Crop } from './CropEditor';
import type { Quad } from '../engine/perspective';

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
  // La última foto propia se queda a mano aunque se elija otra portada, por si se vuelve a ella.
  const [photo, setPhoto] = useState<string | null>(() => (isPhoto(value) ? value : null));
  const [photoState, setPhotoState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const fileInput = useRef<HTMLInputElement>(null);

  // La foto original y el último recorte, para poder volver a ajustar los bordes sin repetirla.
  const [crop, setCrop] = useState<Omit<Crop, 'cover'> | null>(null);
  const [editing, setEditing] = useState<{ photo: HTMLCanvasElement; quad?: Quad } | null>(null);

  const onPhoto = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = '';
    if (!file) return;
    setPhotoState({ busy: true });
    try {
      setEditing({ photo: await openPhoto(file) });
      setPhotoState({ busy: false });
    } catch (e) {
      setPhotoState({ busy: false, error: e instanceof Error ? e.message : 'No he podido usar esa foto.' });
    }
  };

  /** Vuelve a abrir el editor con la foto de ahora (la original si se hizo en esta visita). */
  const adjust = async () => {
    if (crop) return setEditing(crop);
    if (!photo) return;
    setPhotoState({ busy: true });
    try {
      setEditing({ photo: await openPhoto(photo) });
      setPhotoState({ busy: false });
    } catch (e) {
      setPhotoState({ busy: false, error: e instanceof Error ? e.message : 'No he podido abrir tu foto.' });
    }
  };

  const onCropped = ({ cover, ...rest }: Crop) => {
    setEditing(null);
    setCrop(rest);
    setPhoto(cover);
    setPhotoState({ busy: false });
    pick.current(cover);
  };

  const editor = editing && (
    <CropEditor photo={editing.photo} start={editing.quad} onCancel={() => setEditing(null)} onDone={onCropped} />
  );
  const adjustButton = photo && value === photo && (
    <button type="button" className="btn btn--link picker-adjust" onClick={() => void adjust()} disabled={photoState.busy}>
      ✂️ Ajustar los bordes de tu foto
    </button>
  );

  // Sin `capture`: así el móvil deja elegir entre hacer la foto o cogerla de la galería.
  const photoInput = (
    <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => void onPhoto(e.target.files?.[0])} />
  );
  const photoError = photoState.error && <p className="picker-status picker-status--error">{photoState.error}</p>;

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
  if (state.kind === 'error') {
    return (
      <div className="picker">
        <p className="picker-status picker-status--error">{state.message} Puedes guardarlo sin portada o hacerle una foto a tu libro.</p>
        <div className="picker-grid" role="listbox" aria-label="Tu portada">
          {photo && (
            <button
              type="button"
              role="option"
              aria-selected={value === photo}
              className={`picker-item${value === photo ? ' is-picked' : ''}`}
              onClick={() => onPick(photo)}
              title="Tu foto"
            >
              <Cover title={title || 'Mi libro'} author={author} cover={photo} />
              <span className="picker-none">Tu foto</span>
            </button>
          )}
          <PhotoTile busy={photoState.busy} again={Boolean(photo)} onClick={() => fileInput.current?.click()} />
        </div>
        {adjustButton}
        {photoError}
        {photoInput}
        {editor}
      </div>
    );
  }

  return (
    <div className="picker">
      <p className="picker-hint">
        {state.results.length
          ? 'Elige la portada que tienes en casa (si no está tu edición, hazle una foto):'
          : 'No he encontrado portadas. Prueba con el autor, hazle una foto a tu libro o guárdalo con una portada de las mías.'}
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
        {photo && (
          <button
            type="button"
            role="option"
            aria-selected={value === photo}
            className={`picker-item${value === photo ? ' is-picked' : ''}`}
            onClick={() => onPick(photo)}
            title="Tu foto"
          >
            <Cover title={title || 'Mi libro'} author={author} cover={photo} />
            <span className="picker-none">Tu foto</span>
          </button>
        )}
        <PhotoTile busy={photoState.busy} again={Boolean(photo)} onClick={() => fileInput.current?.click()} />
      </div>
      {adjustButton}
      {photoError}
      {photoInput}
      {editor}
    </div>
  );
}

/** Casilla para hacer (o elegir) una foto del libro como portada. */
function PhotoTile({ busy, again, onClick }: { busy: boolean; again: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={false}
      className="picker-item picker-photo"
      onClick={onClick}
      disabled={busy}
      title="Hazle una foto a la portada y luego ajusta las esquinas: se endereza sola"
    >
      {busy ? <span className="spinner" aria-hidden="true" /> : <span className="picker-photo-icon" aria-hidden="true">📷</span>}
      <span className="picker-photo-label">{busy ? 'Preparando…' : again ? 'Otra foto' : 'Hazle una foto'}</span>
    </button>
  );
}
