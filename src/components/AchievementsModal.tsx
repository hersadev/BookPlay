import { achievements } from '../engine/achievements';
import type { Library } from '../types';
import { Modal } from './Modal';

interface Props {
  library: Library;
  onClose: () => void;
}

const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

/**
 * Logros: una tarjeta por familia (horas, libros leídos, páginas…) con lo que llevas, la barra
 * hasta el siguiente escalón y los escalones conseguidos. Arriba, los que tienes más cerca.
 */
export function AchievementsModal({ library, onClose }: Props) {
  const list = achievements(library);
  const total = list.reduce((n, a) => n + a.tiers.length, 0);
  const done = list.reduce((n, a) => n + a.level, 0);
  // Los más cerca de caer: los que llevan más barra (y algo empezado).
  const close = list
    .filter((a) => a.next && a.progress > 0)
    .sort((a, b) => b.progress - a.progress)
    .slice(0, 3);

  return (
    <Modal title="Logros" onClose={onClose} wide>
      <div className="ach-view">
        <section className="ach-sum" aria-label="Resumen de logros">
          <span className="ach-trophy" aria-hidden="true">
            🏆
          </span>
          <div className="ach-sum-text">
            <strong>
              {done} de {total} logros
            </strong>
            <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Logros conseguidos">
              <span style={{ width: `${(done / total) * 100}%` }} />
            </div>
            {close.length > 0 ? (
              <p className="muted small">
                Te falta poco para: {close.map((a) => a.next!.text.toLowerCase().replace(/^racha/, 'una racha')).join(', ')}.
              </p>
            ) : (
              done === 0 && <p className="muted small">Añade libros, apunta lo que lees y termínalos: los logros irán cayendo solos.</p>
            )}
          </div>
        </section>

        <ul className="ach-grid">
          {list.map((a) => (
            <li key={a.id} className={`ach-card${a.level ? '' : ' is-locked'}${a.next ? '' : ' is-complete'}`}>
              <div className="ach-head">
                <span className="ach-icon" aria-hidden="true">
                  {a.icon}
                </span>
                <div>
                  <h3>{a.title}</h3>
                  <p className="muted small">{a.hint}</p>
                </div>
                <span className="ach-level" title={`Nivel ${a.level} de ${a.tiers.length}`}>
                  {a.level}/{a.tiers.length}
                </span>
              </div>

              <p className="ach-value">{a.valueText}</p>
              {a.next ? (
                <>
                  <div className="progress-bar" aria-hidden="true">
                    <span style={{ width: `${a.progress * 100}%` }} />
                  </div>
                  <p className="muted small">
                    Siguiente: {a.next.text.toLowerCase()} (faltan {fmt(Math.max(0, Math.round((a.next.at - a.value) * 10) / 10))})
                  </p>
                </>
              ) : (
                <p className="ach-all small">¡Los tienes todos! 🎉</p>
              )}

              <ol className="ach-tiers" aria-label={`Escalones de ${a.title}`}>
                {a.tiers.map((t) => (
                  <li key={t.at} className={t.done ? 'is-done' : ''} title={`${t.text}${t.done ? ' ✓' : ''}`}>
                    <span className="sr-only">{t.done ? 'Conseguido: ' : 'Por conseguir: '}</span>
                    {fmt(t.at)}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
