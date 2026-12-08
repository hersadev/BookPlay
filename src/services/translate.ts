/**
 * Traduce las sinopsis al español (casi todas las de Open Library están en inglés).
 *
 * 1. El traductor del propio navegador (Chrome lo trae en el dispositivo: privado, sin cupo),
 *    si ya tiene descargado el modelo inglés → español.
 * 2. MyMemory (https://mymemory.translated.net): gratis, sin clave y con CORS; detecta el
 *    idioma. Admite unos 500 bytes por petición, así que el texto va por trozos, frase a frase.
 *    Sin registrarse da unas 5000 palabras al día por conexión.
 */
import { cleanSynopsis } from '../engine/library';
import { decodeEntities, getJson } from './bookInfo';

export class TranslateError extends Error {}

// Palabras muy frecuentes de cada idioma, para saber si hace falta traducir.
const ES = new Set(
  'el la los las del que y en un una es por con para su sus se al lo como más pero le les ha han este esta estos cuando muy sin sobre también entre hasta donde desde porque todo era fue ser son está están sólo solo hay nos mi tu ya qué cómo'.split(' '),
);
const FOREIGN = new Set(
  [
    // inglés
    'the and of to in is that it for with as his her was on by she are be this an from at which who their has have but not they its into when were been would will after about what him them there one',
    // francés
    'les des du et est une dans pour avec qui sur pas il elle ce cette ses au aux sont mais leur',
    // alemán
    'der die und ist nicht ein eine mit von zu den das sich auf für dem des im',
    // portugués e italiano (lo que no comparten con el español)
    'não uma com dos das ao seu sua il della che non sono gli nel per',
  ]
    .join(' ')
    .split(' '),
);

/** ¿Está ya en español? Un texto vacío cuenta como que sí (no hay nada que traducir). */
export function looksSpanish(text: string): boolean {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  let es = /[ñ¿¡]/i.test(text) ? 3 : 0;
  let other = 0;
  for (const w of words.slice(0, 400)) {
    if (ES.has(w)) es++;
    else if (FOREIGN.has(w)) other++;
  }
  return es >= other;
}

/** ¿Parece inglés? (para el traductor del navegador, que necesita saber el idioma de origen). */
function looksEnglish(text: string): boolean {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const en = words.filter((w) => ['the', 'and', 'of', 'to', 'is', 'was', 'his', 'her', 'with', 'that'].includes(w)).length;
  return en >= Math.max(3, words.length / 25);
}

const bytes = (s: string) => new TextEncoder().encode(s).length;

/**
 * Parte un párrafo en trozos de como mucho `max` bytes, cortando entre frases y, si una
 * frase sola no cabe, entre palabras.
 */
export function splitForTranslation(paragraph: string, max = 450): string[] {
  const sentences = paragraph.match(/[^.!?…]+(?:[.!?…]+["'»”)]*|$)\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const out: string[] = [];
  let cur = '';
  const push = (piece: string) => {
    const next = cur ? `${cur} ${piece}` : piece;
    if (bytes(next) <= max) cur = next;
    else {
      if (cur) out.push(cur);
      cur = piece;
    }
  };
  for (const sentence of sentences) {
    if (bytes(sentence) <= max) push(sentence);
    else for (const word of sentence.split(/\s+/)) push(bytes(word) > max ? word.slice(0, max / 4) : word);
  }
  if (cur) out.push(cur);
  return out;
}

/** Aplica `fn` a cada párrafo no vacío, conservando los saltos de línea. */
async function byParagraph(text: string, fn: (p: string) => Promise<string>): Promise<string> {
  const out: string[] = [];
  for (const p of text.split('\n')) out.push(p.trim() ? await fn(p) : p);
  return out.join('\n');
}

/** Rechaza si la promesa no termina a tiempo (el traductor del navegador a veces no contesta nunca). */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

interface BuiltInTranslator {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(o: { sourceLanguage: string; targetLanguage: string }): Promise<{ translate(s: string): Promise<string>; destroy?(): void }>;
}

async function builtIn(text: string, signal?: AbortSignal): Promise<string | null> {
  const T = (globalThis as { Translator?: BuiltInTranslator }).Translator;
  if (!T || !looksEnglish(text)) return null;
  const langs = { sourceLanguage: 'en', targetLanguage: 'es' };
  // Solo si el modelo ya está: descargarlo exige un toque del usuario y tarda.
  if ((await within(T.availability(langs), 1500)) !== 'available') return null;
  const translator = await within(T.create(langs), 3000);
  try {
    return await byParagraph(text, async (p) => {
      if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      return within(translator.translate(p), 10000);
    });
  } finally {
    translator.destroy?.();
  }
}

interface MyMemoryAnswer {
  responseData?: { translatedText?: string };
  responseStatus?: number | string;
  quotaFinished?: boolean;
}

async function myMemory(text: string, signal?: AbortSignal): Promise<string> {
  return byParagraph(text, async (p) => {
    const parts: string[] = [];
    for (const chunk of splitForTranslation(p)) {
      const params = new URLSearchParams({ q: chunk, langpair: 'Autodetect|es' });
      const data = (await getJson(`https://api.mymemory.translated.net/get?${params}`, signal, 12000)) as MyMemoryAnswer;
      const out = data.responseData?.translatedText ?? '';
      if (data.quotaFinished || /MYMEMORY WARNING/i.test(out)) {
        throw new TranslateError('Por hoy se han acabado las traducciones gratuitas. Prueba mañana.');
      }
      if (Number(data.responseStatus) !== 200 || !out.trim()) throw new TranslateError('El traductor no ha respondido bien.');
      parts.push(decodeEntities(out).trim());
    }
    return parts.join(' ');
  });
}

/**
 * Devuelve el texto en español. Si ya lo está, tal cual. Lanza TranslateError (o el error
 * de red) si no se ha podido traducir.
 */
export async function toSpanish(text: string, signal?: AbortSignal): Promise<string> {
  if (!text.trim() || looksSpanish(text)) return text;
  const local = await builtIn(text, signal).catch(() => null);
  if (signal?.aborted) return text;
  if (local?.trim()) return cleanSynopsis(local);
  try {
    return cleanSynopsis(await myMemory(text, signal));
  } catch (e) {
    if (e instanceof TranslateError || signal?.aborted) throw e;
    throw new TranslateError('No se ha podido conectar con el traductor.');
  }
}
