import { useMemo, useRef, useState } from 'react';
import { importBooks, readBooksCsv, type CsvRead, type ImportResult } from '../engine/csvImport';
import { LibraryError } from '../engine/library';
import type { Library } from '../types';
import { plural } from './format';
import { Modal } from './Modal';

interface Props {
  library: Library;
  onImport: (result: ImportResult) => void;
  onClose: () => void;
}

/** Importar libros desde la exportación de Goodreads o un CSV propio, con vista previa. */
export function ImportModal({ library, onImport, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; read: CsvRead } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toRead, setToRead] = useState<'estanteria' | 'deseos'>('estanteria');

  const pick = async (f: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!f) return;
    setError(null);
    if (f.size > 20 * 1024 * 1024) return setError('El archivo es demasiado grande para ser una lista de libros.');
    try {
      setFile({ name: f.name, read: readBooksCsv(await f.text()) });
    } catch (e) {
      setFile(null);
      setError(e instanceof LibraryError ? e.message : 'No se puede leer el archivo. ¿Es un CSV?');
    }
  };

  // La vista previa es la importación de verdad: lo que se ve es lo que entra.
  const result = useMemo(() => (file ? importBooks(library, file.read.rows, { toRead }) : null), [file, library, toRead]);
  const toReadCount = file?.read.rows.filter((r) => r.toRead).length ?? 0;
  const newBooks = result ? Object.values(result.added).reduce((a, b) => a + b, 0) : 0;

  return (
    <Modal title="Importar libros" onClose={onClose}>
      <div className="import">
        <p className="muted">
          Trae tu estantería de <strong>Goodreads</strong> (en la web: <em>My Books → Import and export → Export Library</em>) o de una hoja de cálculo guardada
          como CSV.
        </p>
        <details className="import-help">
          <summary>¿Qué columnas sirven en un CSV propio?</summary>
          <p className="small">
            La única obligatoria es <strong>Título</strong>. También se leen <strong>Autor</strong>, <strong>ISBN</strong>, <strong>Páginas</strong>,{' '}
            <strong>Año</strong>, <strong>Estado</strong> (leído, leyendo, por leer, abandonado, deseo), <strong>Puntuación</strong> (1 a 5),{' '}
            <strong>Fecha de lectura</strong>, <strong>Etiquetas</strong>, <strong>Género</strong>, <strong>Saga</strong>, <strong>Tomo</strong> y{' '}
            <strong>Notas</strong>, en español o en inglés. Separadas por comas o por punto y coma.
          </p>
        </details>

        <button type="button" className="btn btn--soft" onClick={() => input.current?.click()}>
          📄 {file ? 'Elegir otro archivo' : 'Elegir el archivo CSV'}
        </button>
        <input ref={input} type="file" accept=".csv,text/csv,text/plain,.tsv" hidden onChange={(e) => void pick(e.target.files?.[0])} />
        {error && <p className="import-error small">{error}</p>}

        {file && result && (
          <section className="import-preview" aria-label="Lo que se va a importar">
            <p className="small muted">
              {file.read.source === 'goodreads' ? '📚 Exportación de Goodreads' : '📄 CSV'} · {file.name}
            </p>
            {toReadCount > 0 && (
              <fieldset className="segmented">
                <legend>Tus {plural(toReadCount, '«Quiero leer»', '«Quiero leer»')} van a…</legend>
                <label className={toRead === 'estanteria' ? 'is-on' : ''}>
                  <input type="radio" name="toread" checked={toRead === 'estanteria'} onChange={() => setToRead('estanteria')} />
                  📚 La estantería
                </label>
                <label className={toRead === 'deseos' ? 'is-on' : ''}>
                  <input type="radio" name="toread" checked={toRead === 'deseos'} onChange={() => setToRead('deseos')} />
                  💝 Mis deseos
                </label>
              </fieldset>
            )}
            {toReadCount > 0 && <p className="muted small">En la estantería entran en el sorteo; ponlos en deseos si aún no los tienes en papel.</p>}
            <ul className="import-counts">
              {result.added.terminado > 0 && <li>✅ {plural(result.added.terminado, 'leído', 'leídos')}</li>}
              {result.added.leyendo > 0 && <li>📖 {plural(result.added.leyendo, 'leyendo', 'leyendo')}</li>}
              {result.added.pendiente > 0 && <li>🔖 {plural(result.added.pendiente, 'por leer', 'por leer')}</li>}
              {result.added.abandonado > 0 && <li>💤 {plural(result.added.abandonado, 'abandonado', 'abandonados')}</li>}
              {result.wishes > 0 && <li>💝 {plural(result.wishes, 'deseo', 'deseos')}</li>}
              {result.repeated > 0 && <li className="muted">↩︎ {plural(result.repeated, 'ya lo tenías', 'ya los tenías')}: no se repiten</li>}
              {file.read.skipped > 0 && <li className="muted">⚠️ {plural(file.read.skipped, 'fila sin título', 'filas sin título')}</li>}
            </ul>
            {newBooks + result.wishes > 0 ? (
              <p className="muted small">Las portadas salen de Open Library con el ISBN; los que no lo tengan llevan una inventada (desde su ficha puedes buscar otra).</p>
            ) : (
              <p className="muted small">No hay nada nuevo que importar.</p>
            )}
          </section>
        )}

        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" disabled={!result || newBooks + result.wishes === 0} onClick={() => result && onImport(result)}>
            {result && newBooks + result.wishes > 0 ? `Importar ${plural(newBooks + result.wishes, 'libro', 'libros')}` : 'Importar'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
