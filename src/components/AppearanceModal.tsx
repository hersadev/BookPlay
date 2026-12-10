import { MODES, moveSection, SECTIONS, THEMES, type HomeSection, type Look } from '../services/look';
import { Modal } from './Modal';

interface Props {
  look: Look;
  onChange: (patch: Partial<Look>) => void;
  onClose: () => void;
}

/** Tema de color, modo noche, vista de la estantería y orden del inicio. Se aplica al momento, sin botón de guardar. */
export function AppearanceModal({ look, onChange, onClose }: Props) {
  const label = (id: HomeSection) => SECTIONS.find((s) => s.id === id)!;
  const own = look.theme === 'propio';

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
            <label className={`swatch swatch--own${own ? ' is-on' : ''}`}>
              <input type="radio" name="theme" checked={own} onChange={() => onChange({ theme: 'propio' })} />
              <span className="swatch-dot" style={{ background: look.custom }} aria-hidden="true" />
              Tu color
            </label>
          </div>
          <label className={`own-color${own ? '' : ' is-off'}`}>
            <input type="color" value={look.custom} onChange={(e) => onChange({ theme: 'propio', custom: e.target.value })} aria-label="Elige tu color" />
            <span>
              <strong>{own ? 'Elige tu color' : 'O elige el tuyo'}</strong>
              <span className="muted small">El resto de la paleta (fondos, baldas, el color secundario) sale de él.</span>
            </span>
          </label>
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

        {!look.simple && (
          <fieldset className="look-group">
            <legend>Inicio</legend>
            <p className="muted small">Lo que ves al abrir la app, de arriba abajo.</p>
            <ol className="home-order">
              {look.sections.map((id, i) => {
                const s = label(id);
                const shown = !look.hidden.includes(id);
                return (
                  <li key={id} className={shown ? '' : 'is-hidden'}>
                    <span className="home-order-text">
                      <strong>{s.label}</strong>
                      <span className="muted small">{s.hint}</span>
                    </span>
                    {id !== 'estanteria' && (
                      <label className="home-order-show">
                        <input
                          type="checkbox"
                          checked={shown}
                          onChange={() => onChange({ hidden: shown ? [...look.hidden, id] : look.hidden.filter((h) => h !== id) })}
                        />
                        Ver
                      </label>
                    )}
                    <span className="home-order-move">
                      <button type="button" className="btn btn--icon btn--sm" disabled={i === 0} onClick={() => onChange({ sections: moveSection(look.sections, id, -1) })} aria-label={`Subir «${s.label}»`}>
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn btn--icon btn--sm"
                        disabled={i === look.sections.length - 1}
                        onClick={() => onChange({ sections: moveSection(look.sections, id, 1) })}
                        aria-label={`Bajar «${s.label}»`}
                      >
                        ↓
                      </button>
                    </span>
                  </li>
                );
              })}
            </ol>
          </fieldset>
        )}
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
