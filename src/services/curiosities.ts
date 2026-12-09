/**
 * Curiosidades de un libro o de su autor, sacadas de Wikipedia: primero la española y, si no
 * hay artículo, la inglesa (traducida con el mismo traductor que las sinopsis). La API de
 * MediaWiki es gratuita, sin clave y admite CORS con `origin=*`.
 *
 * Del artículo se queda el primer párrafo (de qué va) y unas cuantas frases sueltas que
 * pueden sorprender: las que hablan de premios, adaptaciones, ventas, seudónimos, de cómo
 * se escribió… Las secciones de referencias, enlaces y listas de obras se descartan.
 */
import { fold } from '../engine/library';
import { decodeEntities, getJson } from './bookInfo';
import { toSpanish } from './translate';

export type WikiLang = 'es' | 'en';

export interface WikiHit {
  title: string;
  lang: WikiLang;
}

export interface Curiosities {
  title: string;
  url: string;
  lang: WikiLang;
  /** El primer párrafo del artículo: de qué va (o quién es). */
  summary: string;
  /** Frases sueltas, de la más curiosa a la menos. */
  facts: string[];
  thumbnail: string | null;
  /** Si venía en inglés y se ha traducido (o no se ha podido). */
  translated: 'si' | 'no' | 'fallo';
}

const api = (lang: WikiLang, params: Record<string, string>) =>
  `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`;

/** Busca artículos en Wikipedia. */
export async function searchWiki(query: string, lang: WikiLang, signal?: AbortSignal): Promise<WikiHit[]> {
  const q = query.trim();
  if (!q) return [];
  const data = (await getJson(api(lang, { action: 'query', list: 'search', srsearch: q, srlimit: '8', srprop: '' }), signal)) as {
    query?: { search?: { title?: string }[] };
  };
  return (data.query?.search ?? []).flatMap((h) => (h.title ? [{ title: h.title, lang }] : []));
}

/** Lo que Wikipedia pone entre paréntesis para distinguir artículos: «Rebeca (novela)». */
const KIND = /\s*\(([^)]*)\)\s*$/;
const BOOKISH = /\b(novela|libro|novel|book|saga|serie|series|cuento|poemario|ensayo)\b/;

/**
 * Ordena los resultados para quedarse con el que más se parece a `wanted` (el título del
 * libro o el nombre del autor): primero el que se llama justo así, luego los que llevan más
 * palabras suyas y, a igualdad, el orden de Wikipedia. Con `book`, un «(novela)» suma.
 * Fuera las listas y los anexos.
 */
export function rankHits(hits: WikiHit[], wanted: string, book = false): WikiHit[] {
  const target = fold(wanted);
  const words = target.split(' ').filter((w) => w.length > 2);
  const score = (h: WikiHit) => {
    const t = fold(h.title);
    if (/^(anexo|lista|list of|category|categoria)\b/.test(t)) return -1;
    const base = fold(h.title.replace(KIND, ''));
    const kind = fold(h.title.match(KIND)?.[1] ?? '');
    let s = words.length ? words.filter((w) => t.includes(w)).length / words.length : 0;
    if (base === target) s += 2;
    if (book && BOOKISH.test(kind)) s += 0.5;
    return s;
  };
  return hits
    .map((h, i) => ({ h, i, s: score(h) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.h);
}

interface WikiPage {
  title?: string;
  missing?: boolean;
  extract?: string;
  fullurl?: string;
  thumbnail?: { source?: string };
  pageprops?: { disambiguation?: string };
}

/** Un artículo entero, en texto plano con los títulos de sección. `null` si no existe o es una desambiguación. */
async function fetchArticle(hit: WikiHit, signal?: AbortSignal): Promise<{ title: string; text: string; url: string; thumbnail: string | null } | null> {
  const data = (await getJson(
    api(hit.lang, {
      action: 'query',
      prop: 'extracts|info|pageimages|pageprops',
      titles: hit.title,
      redirects: '1',
      explaintext: '1',
      exsectionformat: 'wiki',
      inprop: 'url',
      pithumbsize: '240',
      ppprop: 'disambiguation',
    }),
    signal,
  )) as { query?: { pages?: WikiPage[] } };
  const page = data.query?.pages?.[0];
  if (!page || page.missing || !page.extract || page.pageprops?.disambiguation !== undefined) return null;
  return {
    title: page.title ?? hit.title,
    text: page.extract,
    url: page.fullurl ?? `https://${hit.lang}.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
    thumbnail: page.thumbnail?.source ?? null,
  };
}

/** Secciones que no traen curiosidades: referencias, enlaces, listas de obras… (por cómo empieza el título). */
const SKIP_SECTION =
  /^(referencia|nota|enlace|bibliograf|vease|fuente|obra|publicacion|filmograf|discograf|galeria|cita|lectura|libro|novela|comic|historieta|escrito|traduccion al|ediciones|references|notes|external|further|see also|works|bibliography|sources|selected|gallery|publications|novels|books)/;

/** Palabras que suelen anunciar algo curioso (sin tildes, como las deja `fold`). */
const JUICY =
  /\b(curios\w*|anecdot\w*|inspir\w*|basad\w*|adapta\w*|pelicula\w*|serie|premi\w*|galardon\w*|seudonimo|pseudonimo|rechaz\w*|prohib\w*|censur\w*|manuscrit\w*|vendi\w*|ventas|millones|traduci\w*|idiomas|homenaje|dedic\w*|record|exito|polemic\w*|plagi\w*|secreto|nunca|unic\w*|primer\w*|escribio|tardo|origen|nombre|apodo|infancia|inspired|based|adapted|film|movie|award\w*|prize|pseudonym|pen name|rejected|banned|censor\w*|manuscript|sold|sales|million\w*|translated|languages|dedicated|controvers\w*|secret|never|only|first|wrote|nickname|childhood)\b/;

/** Frases que no se entienden solas, porque se refieren a algo dicho antes. */
const NEEDS_CONTEXT = /^(este|esta|estos|estas|esto|ello|ella|ellos|ellas|el mismo|la misma|dicho|dicha|tambien|sin embargo|por ello|por eso|this|these|those|it|he|she|they|however|also)\b/;

/** Abreviaturas tras las que un punto no acaba la frase. */
const ABBR = new Set(['sr', 'sra', 'dr', 'dra', 'st', 'mr', 'mrs', 'ms', 'jr', 'vol', 'cap', 'pág', 'pp', 'etc', 'aprox', 'núm', 'ed', 'eds', 'vs', 'ee', 'uu', 'p', 'ca', 'c']);

/** Parte un párrafo en frases sin cortar en iniciales («J. R. R. Tolkien») ni abreviaturas. */
export function splitSentences(paragraph: string): string[] {
  const out: string[] = [];
  let start = 0;
  const re = /[.!?…]+["'»”)]*\s+(?=[«"¿¡(]?[A-ZÁÉÍÓÚÑ0-9])/g;
  for (let m = re.exec(paragraph); m; m = re.exec(paragraph)) {
    const before = paragraph.slice(start, m.index).match(/(\S+)$/)?.[1] ?? '';
    const word = before.replace(/^[(«"]+/, '').toLowerCase();
    if (word.length === 1 || ABBR.has(word) || /^([a-záéíóú]\.)+[a-záéíóú]$/i.test(word)) continue;
    out.push(paragraph.slice(start, m.index + m[0].length).trim());
    start = m.index + m[0].length;
  }
  const last = paragraph.slice(start).trim();
  if (last) out.push(last);
  return out;
}

/**
 * Saca del texto de un artículo su primer párrafo y las frases más curiosas. Prefiere las
 * que no se entienden sin contexto y las que traen datos (cifras, premios, adaptaciones…).
 */
export function extractFacts(text: string, max = 12): { summary: string; facts: string[] } {
  const sections: { heading: string; level: number; body: string[] }[] = [{ heading: '', level: 1, body: [] }];
  // Wikipedia deja espacios de ancho cero tras las llamadas a notas: estorban para cortar frases.
  for (const raw of text.replace(/\r\n?/g, '\n').replace(/[\u200b\u200e\u200f\ufeff]/g, '').split('\n')) {
    const line = raw.trim();
    const h = line.match(/^(=+)\s*(.+?)\s*=+$/);
    if (h) sections.push({ heading: fold(h[2]), level: h[1].length, body: [] });
    else if (line) sections.at(-1)!.body.push(line);
  }
  // Las subsecciones de una sección descartada (más «=») también se descartan.
  let skipLevel: number | null = null;
  const kept: { intro: boolean; paragraph: string }[] = [];
  for (const [i, s] of sections.entries()) {
    if (i > 0 && !(skipLevel !== null && s.level > skipLevel)) skipLevel = SKIP_SECTION.test(s.heading) ? s.level : null;
    if (skipLevel !== null) continue;
    // Solo párrafos de verdad: las listas son líneas cortas o sin punto final.
    for (const p of s.body) if (p.length >= 60 && /[.!?…»”)]$/.test(p)) kept.push({ intro: i === 0, paragraph: p });
  }

  const firstIntro = kept.find((k) => k.intro)?.paragraph ?? kept[0]?.paragraph ?? '';
  const summarySentences = splitSentences(firstIntro);
  let summary = '';
  for (const s of summarySentences) {
    if (summary && summary.length + s.length > 480) break;
    summary = summary ? `${summary} ${s}` : s;
  }
  const inSummary = new Set(splitSentences(summary));

  const seen = new Set<string>();
  const scored: { s: string; score: number; i: number }[] = [];
  let i = 0;
  for (const k of kept) {
    for (const s of splitSentences(k.paragraph)) {
      const key = fold(s);
      if (inSummary.has(s) || seen.has(key) || s.length < 50 || s.length > 320) continue;
      seen.add(key);
      let score = k.intro ? 0 : 1;
      if (JUICY.test(key)) score += 3;
      if (/\d/.test(s)) score += 1;
      if (NEEDS_CONTEXT.test(key)) score -= 3;
      scored.push({ s, score, i: i++ });
    }
  }
  const facts = scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, max)
    .map((x) => x.s);
  return { summary, facts };
}

/** Quita lo que Wikipedia deja en el texto plano: pronunciaciones vacías «( )», espacios dobles… */
function tidy(s: string): string {
  return decodeEntities(s)
    .replace(/[\u200b\u200e\u200f\ufeff]/g, '')
    .replace(/\(\s*[;,]?\s*\)/g, '')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export interface Search {
  /** Lo que se busca en Wikipedia («Rebeca Daphne du Maurier»). */
  query: string;
  /** Cómo debería llamarse el artículo («Rebeca»); si no se dice, la búsqueda. */
  wanted?: string;
  /** Si se busca un libro (un artículo «(novela)» gana). */
  book?: boolean;
}

/**
 * Busca en Wikipedia (en español y, si no hay nada, en inglés) y devuelve las curiosidades
 * del primer artículo que encaje. `skip` son artículos ya vistos («lang:título», para «no es
 * este»). `null` si no se encuentra nada.
 */
export async function findCuriosities({ query, wanted = query, book = false }: Search, signal?: AbortSignal, skip: string[] = []): Promise<Curiosities | null> {
  for (const lang of ['es', 'en'] as const) {
    const hits = rankHits(await searchWiki(query, lang, signal), wanted, book).filter((h) => !skip.includes(`${h.lang}:${h.title}`));
    for (const hit of hits.slice(0, 3)) {
      const article = await fetchArticle(hit, signal);
      if (!article) continue;
      const { summary, facts } = extractFacts(article.text);
      if (!summary && facts.length === 0) continue;
      const found: Curiosities = {
        title: article.title,
        url: article.url,
        lang,
        summary: tidy(summary),
        facts: facts.map(tidy),
        thumbnail: article.thumbnail,
        translated: 'no',
      };
      return lang === 'en' ? translate(found, signal) : found;
    }
  }
  return null;
}

/** Pasa al español lo que vino de la Wikipedia inglesa; si no se puede, se queda en inglés. */
async function translate(c: Curiosities, signal?: AbortSignal): Promise<Curiosities> {
  try {
    const facts = c.facts.slice(0, 6);
    const [summary, joined] = await Promise.all([toSpanish(c.summary, signal), facts.length ? toSpanish(facts.join('\n'), signal) : Promise.resolve('')]);
    const lines = joined.split('\n').map((l) => l.trim()).filter(Boolean);
    return { ...c, summary, facts: lines.length === facts.length ? lines : facts, translated: lines.length === facts.length ? 'si' : 'fallo' };
  } catch {
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    return { ...c, translated: 'fallo' };
  }
}
