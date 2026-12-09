import { yearStats } from '../engine/library';
import { renderYearCard } from '../services/yearCard';
import type { Library } from '../types';
import { ShareImageModal } from './ShareImageModal';

interface Props {
  library: Library;
  year: number;
  onClose: () => void;
  notify: (msg: string) => void;
}

/** Vista previa de la tarjeta del año, con botones para compartirla o descargarla. */
export function SummaryModal({ library, year, onClose, notify }: Props) {
  return (
    <ShareImageModal
      title={`Tu año ${year}`}
      render={() => renderYearCard({ owner: library.owner, stats: yearStats(library, year) })}
      fileName={`bookplay-${year}.png`}
      shareTitle={`Mi año lector ${year}`}
      alt={`Resumen de tus lecturas de ${year}`}
      hint="Tiene el tamaño de una historia de Instagram. Compártela desde aquí o descárgala y súbela."
      tall
      onClose={onClose}
      notify={notify}
    />
  );
}
