import { useState } from 'react';
import { randomQuote, type QuoteRef } from '../engine/library';
import type { Book } from '../types';
import { Cover } from './Cover';

interface Props {
  quotes: QuoteRef[];
  onOpen: (book: Book) => void;
  onShare: (quote: QuoteRef) => void;
}

const keyOf = (q: QuoteRef | null) => (q ? `${q.book.id}:${q.index}` : '');

/** Una de tus citas guardadas, al azar cada vez que abres la app; «Otra» cambia de cita. */
export function RandomQuote({ quotes, onOpen, onShare }: Props) {
  const [key, setKey] = useState(() => keyOf(randomQuote(quotes)));
  // Si la que se veía se ha borrado (o aún no había ninguna), se elige otra.
  const quote = quotes.find((q) => keyOf(q) === key) ?? quotes[0] ?? null;
  if (!quote) return null;

  return (
    <section className="random-quote" aria-label="Una cita al azar">
      <button type="button" className="random-quote-cover" onClick={() => onOpen(quote.book)} aria-label={`Ver ${quote.book.title}`}>
        <Cover title={quote.book.title} author={quote.book.author} cover={quote.book.cover} className="cover--sm" />
      </button>
      <figure>
        <blockquote>{quote.text}</blockquote>
        <figcaption>
          <strong>{quote.book.title}</strong>
          {quote.book.author && <span className="muted"> · {quote.book.author}</span>}
        </figcaption>
      </figure>
      <div className="random-quote-actions">
        {quotes.length > 1 && (
          <button type="button" className="btn btn--icon btn--sm" onClick={() => setKey(keyOf(randomQuote(quotes, quote)))} aria-label="Otra cita" title="Otra cita">
            🔀
          </button>
        )}
        <button type="button" className="btn btn--icon btn--sm" onClick={() => onShare(quote)} aria-label="Compartir como imagen" title="Compartir como imagen">
          🖼️
        </button>
      </div>
    </section>
  );
}
