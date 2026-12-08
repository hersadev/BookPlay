import { MODES, THEMES, type Look } from '../services/look';
import { Modal } from './Modal';

interface Props {
  look: Look;
  onChange: (patch: Partial<Look>) => void;
  onClose: () => void;
}

/** Tema de color, modo noche y vista de la estantería. Se aplica al momento, sin botón de guardar. */
export function AppearanceModal({ look, onChange, onClose }: Props) {
  return (
    <Modal title="Apariencia" onClose={onClose}>
      <div className="look">
        <fieldset className="look-group">
          <legend>Color</legend>
          <div className="swatches">
            {THEMES.map((t) => (
              <label key={t.id} className={`swatch${look.theme === t.id ? ' is-on' : ''}`}>
                <input type="radio" name="theme" checked={look.theme === t.id} onChange={() => onChange({ theme: t.id })} />
                <span className="swatch-dot" style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)` }} aria-hidden="true" />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="segmented">
          <legend>Modo</legend>
          {MODES.map((m) => (
            <label key={m.id} className={look.mode === m.id ? 'is-on' : ''}>
              <input type="radio" name="mode" checked={look.mode === m.id} onChange={() => onChange({ mode: m.id })} />
              {m.label}
            </label>
          ))}
        </fieldset>
        <p className="muted small">El modo noche pinta la app en malva y ciruela para leer a oscuras. «Como el móvil» lo pone cuando tu móvil está en modo oscuro.</p>

        <fieldset className="segmented">
          <legend>Estantería</legend>
          <label className={look.shelf === 'portadas' ? 'is-on' : ''}>
            <input type="radio" name="shelf" checked={look.shelf === 'portadas'} onChange={() => onChange({ shelf: 'portadas' })} />
            🖼️ Portadas
          </label>
          <label className={look.shelf === 'lomos' ? 'is-on' : ''}>
            <input type="radio" name="shelf" checked={look.shelf === 'lomos'} onChange={() => onChange({ shelf: 'lomos' })} />
            📚 Lomos
          </label>
        </fieldset>
        <p className="muted small">Se guarda en este dispositivo; no va en las copias que exportas.</p>

        <div className="actions">
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Listo
          </button>
        </div>
      </div>
    </Modal>
  );
}
