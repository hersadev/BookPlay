import { useEffect, useState } from 'react';

/** Paletas pastel para las portadas inventadas (libros sin portada o si la imagen falla). */
const PALETTES = [
  ['#f9a8d4', '#f472b6'],
  ['#c4b5fd', '#a78bfa'],
  ['#fbcfe8', '#f9a8d4'],
  ['#fecdd3', '#fda4af'],
  ['#bae6fd', '#a5b4fc'],
  ['#bbf7d0', '#86efac'],
  ['#fde68a', '#fdba74'],
  ['#ddd6fe', '#f0abfc'],
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Los dos colores del degradado de la portada inventada de un título. */
export const fakePalette = (title: string) => PALETTES[hash(title) % PALETTES.length];

interface Props {
  title: string;
  author?: string;
  cover: string | null;
  className?: string;
}

export function Cover({ title, author, cover, className = '' }: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [cover]);

  if (!cover || failed) {
    const [a, b] = fakePalette(title);
    return (
      <div className={`cover cover--fake ${className}`} style={{ background: `linear-gradient(150deg, ${a}, ${b})` }} role="img" aria-label={`Portada de ${title}`}>
        <span className="fake-flower" aria-hidden="true">✿</span>
        <span className="fake-title">{title}</span>
        {author && <span className="fake-author">{author}</span>}
      </div>
    );
  }
  return (
    <img
      className={`cover ${className}`}
      src={cover}
      alt={`Portada de ${title}`}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      // Algunos servidores devuelven un píxel vacío en vez de un error.
      onLoad={(e) => e.currentTarget.naturalWidth < 20 && setFailed(true)}
    />
  );
}
