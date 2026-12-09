import { useEffect, useState } from 'react';
import { timerSeconds } from '../engine/library';
import type { Timer } from '../types';
import { clock, formatDuration } from './format';

interface Props {
  /** El cronómetro en marcha, si es el de este libro. */
  timer: Timer | null;
  /** Segundos ya apuntados de este libro. */
  total: number;
  /** Título del libro cuyo cronómetro va ahora, si es otro (al darle al play se para ese). */
  otherRunning?: string;
  onStart: () => void;
  onStop: () => void;
  compact?: boolean;
}

/** Botón de play del cronómetro de lectura, con el tiempo que llevas y el total del libro. */
export function ReadingTimer({ timer, total, otherRunning, onStart, onStop, compact }: Props) {
  const running = timer !== null;
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!running) return;
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [running]);

  const elapsed = running ? timerSeconds(timer, now) : 0;
  const label = running ? 'Parar el cronómetro' : otherRunning ? `Empezar a contar (se para el de «${otherRunning}»)` : 'Empezar a contar el tiempo';

  return (
    <div className={`timer${running ? ' is-running' : ''}${compact ? ' timer--compact' : ''}`}>
      <button type="button" className="timer-btn" onClick={running ? onStop : onStart} aria-label={label} title={label} aria-pressed={running}>
        <span aria-hidden="true">{running ? '❚❚' : '▶'}</span>
      </button>
      <span className="timer-text" aria-live="off">
        {running ? (
          <>
            <strong className="timer-clock">{clock(elapsed)}</strong>
            <span className="muted small">{total ? `${formatDuration(total)} antes` : 'leyendo…'}</span>
          </>
        ) : total ? (
          <>
            <strong>⏱ {formatDuration(total)}</strong>
            <span className="muted small">leyendo este libro</span>
          </>
        ) : (
          <>
            <strong>Cronómetro</strong>
            <span className="muted small">dale al play al ponerte a leer</span>
          </>
        )}
      </span>
    </div>
  );
}
