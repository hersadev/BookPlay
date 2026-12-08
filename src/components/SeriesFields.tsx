import { useId } from 'react';
import { cleanSeriesNumber, MAX_SERIES_NUMBER, MAX_TITLE } from '../engine/library';
import type { Series } from '../types';
import { formatTomo } from './format';

/** Lo que se escribe en los campos de saga, todavía como texto. */
export interface SeriesDraft {
  name: string;
  number: string;
}

export const seriesDraftOf = (s: Series | null): SeriesDraft => ({
  name: s?.name ?? '',
  number: s?.number !== null && s?.number !== undefined ? formatTomo(s.number) : '',
});

/** La saga escrita, ya validada: `ok` es falso si el tomo no es un número que valga. */
export function readSeries(d: SeriesDraft): { series: { name: string; number: number | null } | null; ok: boolean } {
  const raw = d.number.trim().replace(',', '.');
  const number = raw ? cleanSeriesNumber(Number(raw)) : null;
  const name = d.name.trim();
  // Sin saga el tomo no cuenta (y su campo está desactivado), así que no puede bloquear.
  const ok = !name || !raw || number !== null;
  return { series: name ? { name, number } : null, ok };
}

export const sameSeriesDraft = (a: { name: string; number: number | null } | null, b: Series | null) =>
  (a?.name ?? '') === (b?.name ?? '') && (a?.number ?? null) === (b?.number ?? null);

interface Props {
  value: SeriesDraft;
  onChange: (value: SeriesDraft) => void;
  /** Sagas que ya hay en la estantería. */
  suggestions: string[];
}

/** Saga y número de tomo. El tomo ordena el sorteo: no sale el 3 sin haber leído el 2. */
export function SeriesFields({ value, onChange, suggestions }: Props) {
  const list = useId();
  const { ok } = readSeries(value);
  return (
    <div className="facts-row series-fields">
      <label className="field series-name">
        <span>
          Saga <small>(opcional)</small>
        </span>
        <input
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
          list={list}
          maxLength={MAX_TITLE}
          placeholder="Ej.: Los juegos del hambre"
        />
        <datalist id={list}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </label>
      <label className="field field--short">
        <span>Tomo</span>
        <input
          inputMode="decimal"
          value={value.number}
          onChange={(e) => onChange({ ...value, number: e.target.value })}
          aria-invalid={!ok}
          disabled={!value.name.trim()}
          placeholder="Ej.: 2"
          title={`Un número de 0 a ${MAX_SERIES_NUMBER} (0 para precuelas, 1,5 para relatos entre tomos)`}
        />
      </label>
    </div>
  );
}
