import { LOOSE_GROUP, type BookGroup, type Grouping } from '../engine/library';
import type { ShelfView } from '../services/look';
import type { Book } from '../types';
import { formatTomo, plural } from './format';
import { BookShelf } from './Shelf';

/** Qué dice la cabecera de una saga sobre el tomo que toca. */
function nextLine(next: Book | undefined): string {
  if (!next) return '';
  const which = next.series?.number != null ? `el tomo ${formatTomo(next.series.number)}` : `«${next.title}»`;
  return next.status === 'leyendo' ? `Leyendo ${which}` : `Te toca ${which}`;
}

function Head({ group, by }: { group: BookGroup; by: Exclude<Grouping, 'ninguno'> }) {
  const loose = group.key === LOOSE_GROUP;
  const done = group.total > 0 && group.read === group.total;
  const parts = loose
    ? [plural(group.books.length, 'libro', 'libros')]
    : [
        plural(group.total, 'libro', 'libros'),
        `${group.read} ${group.read === 1 ? 'leído' : 'leídos'}`,
        group.books.length < group.total && `se ${group.books.length === 1 ? 've' : 'ven'} ${group.books.length}`,
        by === 'sagas' && (done ? '¡Saga completa! 🎉' : nextLine(group.next)),
      ];
  const pct = group.total ? Math.round((group.read / group.total) * 100) : 0;
  return (
    <header className="lib-group-head">
      <h3 className="lib-group-name">
        <span aria-hidden="true">{loose ? '📦' : by === 'sagas' ? '📚' : '✍️'}</span> {group.name}
      </h3>
      <p className="lib-group-meta">{parts.filter(Boolean).join(' · ')}</p>
      {!loose && (
        <div className="lib-group-bar" role="progressbar" aria-label={`Leídos de ${group.name}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
    </header>
  );
}

/** La estantería repartida en bibliotecas, una por saga o por autor. */
export function ShelfGroups({ groups, by, view, onOpen }: { groups: BookGroup[]; by: Exclude<Grouping, 'ninguno'>; view: ShelfView; onOpen: (book: Book) => void }) {
  return (
    <div className="lib-groups">
      {groups.map((g) => (
        <section key={g.key} className={`lib-group${g.key === LOOSE_GROUP ? ' lib-group--loose' : ''}`}>
          <Head group={g} by={by} />
          <BookShelf books={g.books} view={view} onOpen={onOpen} />
        </section>
      ))}
    </div>
  );
}
