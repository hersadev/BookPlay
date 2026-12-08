import { useState } from 'react';
import type { InstallWay } from '../services/install';
import { Modal } from './Modal';

interface Props {
  way: InstallWay;
  hasBooks: boolean;
  onPrompt: () => void;
  onExport: () => void;
  onClose: () => void;
}

/** Icono de «Compartir» de Safari, para que se reconozca en la barra. */
const ShareIcon = () => (
  <svg className="share-icon" viewBox="0 0 24 24" aria-label="Compartir" role="img">
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 11v8.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function InstallModal({ way, hasBooks, onPrompt, onExport, onClose }: Props) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
    } catch {
      /* sin portapapeles: el enlace se ve en pantalla */
    }
  };

  return (
    <Modal title="Instalar BookPlay" onClose={onClose}>
      <div className="install">
        <div className="install-hero">
          <img src="icons/icon-192.png" alt="" width="72" height="72" />
          <p>Tenla en la pantalla de inicio como una app más: se abre a pantalla completa y funciona sin conexión.</p>
        </div>

        {way === 'installed' && <p className="install-ok">✨ Ya la estás usando como app. ¡Todo listo!</p>}

        {way === 'prompt' && (
          <div className="actions">
            <button type="button" className="btn btn--primary btn--big" onClick={onPrompt}>
              📲 Instalar en este dispositivo
            </button>
          </div>
        )}

        {way === 'ios' && (
          <>
            <ol className="steps">
              <li>
                Toca <ShareIcon /> <strong>Compartir</strong> en la barra de Safari.
              </li>
              <li>
                Baja y elige <strong>«Añadir a pantalla de inicio»</strong>.
              </li>
              <li>
                Pulsa <strong>«Añadir»</strong>. Ya tendrás BookPlay entre tus apps.
              </li>
            </ol>
            {hasBooks && (
              <div className="install-note">
                <p>
                  <strong>Importante:</strong> en iPhone, la app instalada guarda sus libros aparte de Safari. Antes de instalarla, exporta una copia y luego, ya en la
                  app, impórtala desde el menú ⋯.
                </p>
                <button type="button" className="btn btn--soft btn--sm" onClick={onExport}>
                  💾 Exportar copia ahora
                </button>
              </div>
            )}
          </>
        )}

        {way === 'open-browser' && (
          <>
            <p>
              Estás viendo BookPlay dentro de otra app y desde aquí no se puede instalar. Ábrela en <strong>Safari</strong> o <strong>Chrome</strong>: toca el menú (⋯) y
              elige «Abrir en el navegador», o copia el enlace.
            </p>
            <div className="actions">
              <button type="button" className="btn btn--soft" onClick={copy}>
                {copied ? '¡Enlace copiado!' : '🔗 Copiar enlace'}
              </button>
            </div>
          </>
        )}

        {way === 'menu' && (
          <ol className="steps">
            <li>
              Abre el menú del navegador (<strong>⋮</strong> o <strong>⋯</strong>).
            </li>
            <li>
              Elige <strong>«Instalar aplicación»</strong> o <strong>«Añadir a pantalla de inicio»</strong>.
            </li>
          </ol>
        )}
      </div>
    </Modal>
  );
}
