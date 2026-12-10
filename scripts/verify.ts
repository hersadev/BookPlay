/**
 * Comprueba las reglas de la biblioteca sin abrir la app:
 *   - alta de libros, repetidos y libros ya leídos
 *   - el sorteo solo elige entre los pendientes no excluidos y es uniforme
 *   - con un libro de la ruleta en lectura no se gira otra vez hasta terminarlo o abandonarlo,
 *     pero los elegidos a mano se empiezan cuando se quiera (varios a la vez)
 *   - el cronómetro de lectura: tiempo por libro y por día, también pasada la medianoche
 *   - la velocidad de lectura y el tiempo que falta para terminar un libro
 *   - la cita al azar del inicio y la limpieza del texto leído de una foto (OCR)
 *   - importar desde Goodreads o un CSV propio
 *   - el tema propio (la paleta que sale de un color) y el orden de las secciones del inicio
 *   - las curiosidades de Wikipedia: qué artículo se elige y qué frases se sacan
 *   - otra oportunidad: el sorteado vuelve a «por leer» y sale otro distinto
 *   - puntuación y notas opcionales al cerrar
 *   - progreso por páginas, citas favoritas, reto anual y estadísticas del año
 *   - importación de copias rotas o con varios libros en lectura
 *   - etiquetas, préstamos y lista de deseos
 *   - año y sinopsis (y la limpieza de las descripciones de Open Library y Google Books)
 *   - medidas de los lomos y preferencias de apariencia
 *   - cuándo traducir una sinopsis y cómo se trocea para el traductor
 *   - portadas hechas con una foto propia (y el recorte con perspectiva de sus bordes)
 *   - la frase y la cantidad de confeti al terminar un libro, según las estrellas
 *   - sorteo por largo, papeletas para los olvidados y orden de las sagas
 *   - el trato (femenino, masculino o neutro) con el que habla la app
 *   - la estantería repartida en bibliotecas por saga o por autor
 *   - páginas leídas cada día, rachas de lectura, géneros y estadísticas por mes
 *   - los logros: escalones, progreso hasta el siguiente y los recién conseguidos
 * Uso: npm run verify
 */
import { achievements, newUnlocks } from '../src/engine/achievements';
import {
  addBook,
  addQuote,
  goalPace,
  progress,
  readingYears,
  removeQuote,
  setGoal,
  setProgress,
  yearStats,
  addWish,
  allTags,
  giveBack,
  gotWish,
  lend,
  lentBooks,
  removeWish,
  updateWish,
  visibleWishes,
  withAnyTag,
  backToPending,
  drawnBook,
  readingBooks,
  startTimer,
  stopTimer,
  timeOf,
  timerSeconds,
  booksByDay,
  secondsByDay,
  MIN_SESSION,
  MAX_SESSION,
  draw,
  drawCandidates,
  DRAW_CHANCES,
  redraw,
  emptyLibrary,
  findDuplicate,
  finish,
  LibraryError,
  markRead,
  parseLibrary,
  rename,
  segun,
  removeBook,
  stats,
  updateBook,
  visibleBooks,
  allSeries,
  cleanSeries,
  tickets,
  MAX_TICKETS,
  TICKET_DAYS,
  waitingFor,
  waitingInSeries,
  withLength,
  start,
  startable,
  groupBooks,
  LOOSE_GROUP,
  advance,
  cleanGenre,
  dayKey,
  genreOf,
  genreSuggestions,
  pagesByDay,
  pagesOn,
  shiftDay,
  streak,
  MIN_SPEED_SECONDS,
  pace,
  readingSpeed,
  speedOf,
  allQuotes,
  randomQuote,
} from '../src/engine/library';
import { importBooks, parseCsv, parseImportDate, readBooksCsv, splitSeriesTitle } from '../src/engine/csvImport';
import { tidyOcr } from '../src/services/ocr';
import { cleanHex, contrast, paletteCss, paletteFor } from '../src/services/palette';
import { formatIsbn, isbn10to13, looksLikeIsbn, normalizeIsbn } from '../src/engine/isbn';
import { cleanSynopsis, cleanYear, MAX_PHOTO, MAX_SYNOPSIS } from '../src/engine/library';
import { CHEERS, cheerFor, partySize, say } from '../src/engine/cheers';
import { packRows, spineSize, SPINE_MAX, SPINE_MIN } from '../src/engine/spines';
import { tidyDescription } from '../src/services/bookInfo';
import { clampQuad, defaultQuad, isConvex, mapPoint, quadSize, rotateQuad, squareToQuad, warpQuad, type Quad } from '../src/engine/perspective';
import { DEFAULT_LOOK, isDark, moveSection, parseLook } from '../src/services/look';
import { looksSpanish, splitForTranslation } from '../src/services/translate';
import { extractFacts, rankHits, splitSentences } from '../src/services/curiosities';
import type { Library, Trato } from '../src/types';

let failures = 0;
let checks = 0;

function ok(cond: unknown, msg: string) {
  checks++;
  if (!cond) {
    failures++;
    console.error(`✗ ${msg}`);
  }
}

function throws(fn: () => unknown, msg: string) {
  try {
    fn();
    ok(false, `${msg} (no lanzó error)`);
  } catch (e) {
    ok(e instanceof LibraryError, `${msg} (lanzó otro tipo de error: ${String(e)})`);
  }
}

// --- Alta ---
throws(() => emptyLibrary('   '), 'una biblioteca necesita nombre');
let lib: Library = emptyLibrary('  Lucía   María ');
ok(lib.owner === 'Lucía María', 'el nombre se limpia de espacios');

const titles = ['Orgullo y prejuicio', 'Mujercitas', 'Jane Eyre', 'Rebeca', 'Cumbres borrascosas'];
for (const title of titles) lib = addBook(lib, { title, author: 'Autora' }).library;
lib = addBook(lib, { title: 'El principito', alreadyRead: true }).library;
throws(() => addBook(lib, { title: '   ' }), 'no se añade un libro sin título');
ok(lib.books.length === 6, 'hay seis libros');
ok(drawCandidates(lib).length === 5, 'los ya leídos no entran en el sorteo');
ok(findDuplicate(lib, 'orgullo Y PREJUICIO', '') !== undefined, 'detecta repetidos sin mirar mayúsculas');
ok(findDuplicate(lib, 'Cumbres  borrascosas!', 'autora') !== undefined, 'detecta repetidos sin mirar signos');
ok(findDuplicate(lib, 'Orgullo y prejuicio', 'Otra persona') === undefined, 'mismo título y otro autor no es repetido');
ok(addBook(lib, { title: 'X', cover: 'javascript:alert(1)' }).book.cover === null, 'solo se aceptan portadas http(s)');

// --- Sorteo con exclusiones ---
const ids = drawCandidates(lib).map((b) => b.id);
const excluded = ids.slice(0, 3);
for (let i = 0; i < 200; i++) {
  const { book } = draw(lib, excluded);
  ok(!excluded.includes(book.id) && ids.includes(book.id), 'el sorteo respeta las exclusiones');
}
throws(() => draw(lib, ids), 'no se sortea si se excluyen todos');

// Uniforme: con 5 candidatos, cada uno sale ~20 % de las veces.
const counts = new Map<string, number>();
const N = 20_000;
for (let i = 0; i < N; i++) {
  const { book } = draw(lib);
  counts.set(book.id, (counts.get(book.id) ?? 0) + 1);
}
ok(counts.size === 5, 'todos los pendientes pueden salir');
for (const c of counts.values()) ok(Math.abs(c / N - 0.2) < 0.02, `reparto uniforme (${((c / N) * 100).toFixed(1)} %)`);
ok(draw(lib, [], () => 0.999999999).book.id === drawCandidates(lib).at(-1)!.id, 'rand cercano a 1 no se sale del array');

// --- Otra oportunidad ---
{
  ok(DRAW_CHANCES === 3, 'la ruleta da tres oportunidades');
  throws(() => redraw(lib), 'no se gira otra vez sin un libro sorteado');
  const a = draw(lib, excluded);
  for (let i = 0; i < 100; i++) {
    const b = redraw(a.library, excluded);
    ok(b.book.id !== a.book.id && !excluded.includes(b.book.id), 'otra oportunidad no repite ni mete a los excluidos');
    const back = b.library.books.find((x) => x.id === a.book.id)!;
    ok(back.status === 'pendiente' && back.startedAt === null, 'el rechazado vuelve a «por leer»');
    ok(b.library.books.filter((x) => x.status === 'leyendo').length === 1, 'solo queda un libro en lectura');
  }
  const t1 = draw(lib);
  const t2 = redraw(t1.library);
  const t3 = redraw(t2.library, [t1.book.id]);
  ok(new Set([t1.book.id, t2.book.id, t3.book.id]).size === 3, 'tres tiradas, tres libros distintos');
  ok(drawnBook(t3.library)?.id === t3.book.id && drawCandidates(t3.library).length === 4, 'el tercero se queda en lectura');
  const solo = draw(lib, ids.slice(1));
  throws(() => redraw(solo.library, ids.slice(1)), 'sin más libros no hay otra oportunidad');
  ok(drawnBook(solo.library)?.id === solo.book.id, 'y el sorteado se queda');
}

// --- Empezar uno a mano ---
{
  const pick = drawCandidates(lib)[2];
  const s1 = start(lib, pick.id, new Date('2026-12-01T10:00:00Z'));
  ok(readingBooks(s1.library)[0]?.id === pick.id && drawnBook(s1.library) === undefined && s1.book.startedAt === '2026-12-01T10:00:00.000Z', 'elegido a mano pasa a leyendo con su fecha');
  ok(drawCandidates(s1.library).length === drawCandidates(lib).length - 1, 'el elegido sale del sorteo');
  ok(s1.book.via === 'elegido', 'el elegido a mano queda marcado como elegido');
  const s2 = start(s1.library, drawCandidates(s1.library)[0].id);
  ok(readingBooks(s2.library).length === 2, 'se pueden leer varios libros elegidos a la vez');
  const s3 = draw(s2.library);
  ok(s3.book.via === 'ruleta' && readingBooks(s3.library).length === 3, 'con elegidos en lectura se puede girar la ruleta');
  ok(readingBooks(s3.library)[0].id === s3.book.id, 'el de la ruleta sale el primero de las lecturas');
  throws(() => draw(s3.library), 'pero no otra vez mientras se lee el de la ruleta');
  const s4 = start(s3.library, drawCandidates(s3.library)[0].id);
  ok(drawnBook(s4.library)?.id === s3.book.id, 'empezar otro a mano no cambia el de la ruleta');
  const s5 = redraw(s4.library);
  ok(readingBooks(s5.library).filter((b) => b.via === 'elegido').length === 3, 'otra oportunidad no toca a los elegidos');
  const s6 = finish(s5.library, s1.book.id, 'terminado');
  throws(() => draw(s6), 'terminar un elegido no desbloquea la ruleta');
  ok(drawnBook(s6)?.id === s5.book.id, 'y el de la ruleta sigue ahí');
  ok(drawnBook(finish(s6, s5.book.id, 'abandonado')) === undefined, 'cerrar el de la ruleta sí la desbloquea');
  throws(() => start(s1.library, pick.id), 'el que ya se lee no se vuelve a empezar');
  throws(() => start(lib, 'no-existe'), 'no se empieza un libro que no está');
  const prestado = lend(lib, pick.id, 'Marta');
  throws(() => start(prestado, pick.id), 'un libro prestado no se empieza');
  ok(!startable(prestado).some((b) => b.id === pick.id), 'los prestados no se ofrecen para empezar');
  const leido = markRead(lib, pick.id);
  throws(() => start(leido, pick.id), 'un libro leído no se empieza (antes vuelve a «por leer»)');
}

// --- Bloqueo mientras se lee ---
const first = draw(lib, [], () => 0);
lib = first.library;
ok(drawnBook(lib)?.id === first.book.id && first.book.via === 'ruleta', 'el libro sorteado pasa a leyendo, como de la ruleta');
ok(drawnBook(lib)?.startedAt !== null, 'se guarda la fecha de inicio');
ok(drawCandidates(lib).length === 4, 'el que se lee ya no es candidato');
throws(() => draw(lib), 'no se puede sortear con un libro en lectura');
throws(() => finish(lib, drawCandidates(lib)[0].id, 'terminado'), 'solo se cierra un libro en lectura');

// Terminar sin puntuación ni notas (opcionales)
lib = finish(lib, first.book.id, 'terminado');
let closed = lib.books.find((b) => b.id === first.book.id)!;
ok(closed.status === 'terminado' && closed.rating === null && closed.notes === '', 'se puede terminar sin puntuar ni escribir');
ok(drawnBook(lib) === undefined, 'tras terminar no hay lectura en curso');

// Abandonar con puntuación y notas
const second = draw(lib);
lib = finish(second.library, second.book.id, 'abandonado', { rating: 2.4, notes: '  Muy lento al principio  ' });
closed = lib.books.find((b) => b.id === second.book.id)!;
ok(closed.status === 'abandonado' && closed.rating === 2 && closed.notes === 'Muy lento al principio', 'abandonar guarda puntuación y notas');
ok(drawCandidates(lib).length === 3, 'el abandonado no vuelve al sorteo solo');

// Puntuaciones fuera de rango se descartan
const third = draw(lib);
lib = finish(third.library, third.book.id, 'terminado', { rating: 9 });
ok(lib.books.find((b) => b.id === third.book.id)!.rating === null, 'puntuación fuera de 1-5 se ignora');

// --- Otras transiciones ---
lib = backToPending(lib, second.book.id);
ok(lib.books.find((b) => b.id === second.book.id)!.status === 'pendiente', 'un abandonado puede volver a por leer');
throws(() => backToPending(lib, drawCandidates(lib)[0].id), 'un pendiente no vuelve a pendiente');
const pend = drawCandidates(lib)[0];
lib = markRead(lib, pend.id, { rating: 5 });
ok(lib.books.find((b) => b.id === pend.id)!.status === 'terminado', 'marcar como ya leído');
lib = updateBook(lib, pend.id, { notes: 'Precioso', title: '  Nuevo   título ' });
ok(lib.books.find((b) => b.id === pend.id)!.title === 'Nuevo título', 'editar título');
throws(() => updateBook(lib, pend.id, { title: '' }), 'el título no queda vacío');

// Borrar el libro en lectura libera el sorteo
const fourth = draw(lib);
lib = removeBook(fourth.library, fourth.book.id);
ok(drawnBook(lib) === undefined, 'quitar el libro en lectura desbloquea el sorteo');

const s = stats(lib);
ok(s.total === lib.books.length && s.pendiente + s.leyendo + s.terminado + s.abandonado === s.total, 'las estadísticas cuadran');
ok(visibleBooks(lib, 'todos', 'principito', 'titulo').length === 1, 'la búsqueda ignora mayúsculas');
ok(visibleBooks(lib, 'terminado', '', 'puntuacion')[0].rating === 5, 'ordenar por puntuación');

// --- ISBN ---
ok(normalizeIsbn('978-84-08-17645-9') === '9788408176459', 'ISBN-13 con guiones');
ok(normalizeIsbn('9788408176459') === '9788408176459', 'ISBN-13 sin guiones');
ok(normalizeIsbn('9788408176458') === null, 'ISBN-13 con dígito de control mal');
ok(normalizeIsbn('8408057936') === '9788408057932', 'ISBN-10 se pasa a 13');
ok(normalizeIsbn('0-8044-2957-x') === '9780804429573', 'ISBN-10 con X minúscula');
ok(isbn10to13('0306406152') === '9780306406157', 'conversión 10 → 13 conocida');
ok(normalizeIsbn('8410000000001') === null, 'un EAN que no empieza por 978/979 no es ISBN');
ok(normalizeIsbn(42) === null, 'tipos raros no son ISBN');
ok(looksLikeIsbn('978 84 08 17645 9') && !looksLikeIsbn('1984') && !looksLikeIsbn('Fahrenheit 451'), 'reconoce cuándo han escrito un ISBN');
ok(formatIsbn('9788408176459') === '978-8408176459', 'formato legible');

let withIsbn = emptyLibrary('Ana');
withIsbn = addBook(withIsbn, { title: 'La sombra del viento', isbn: '978-84-08-17645-9', pages: 600 }).library;
ok(withIsbn.books[0].isbn === '9788408176459' && withIsbn.books[0].pages === 600, 'se guarda ISBN y páginas');
ok(addBook(withIsbn, { title: 'X', isbn: '123', pages: -4 }).book.isbn === null, 'ISBN inválido se descarta');
ok(addBook(withIsbn, { title: 'X', pages: 12.5 }).book.pages === null, 'páginas no enteras se descartan');
ok(findDuplicate(withIsbn, 'Otro título cualquiera', '', undefined, '9788408176459') !== undefined, 'mismo ISBN es repetido aunque cambie el título');
ok(parseLibrary({ owner: 'Ana', books: [{ title: 'Viejo' }] }).books[0].isbn === null, 'bibliotecas antiguas sin ISBN se cargan');

// --- Progreso por páginas ---
{
  let p = emptyLibrary('Ana');
  p = addBook(p, { title: 'Largo', pages: 400 }).library;
  p = addBook(p, { title: 'Sin páginas' }).library;
  const largo = p.books.find((b) => b.title === 'Largo')!;
  const sin = p.books.find((b) => b.title === 'Sin páginas')!;
  ok(progress(largo)?.percent === 0, 'un libro con páginas empieza en 0 %');
  ok(progress(sin) === null, 'sin total de páginas no hay porcentaje');
  p = setProgress(p, largo.id, 100);
  ok(progress(p.books.find((b) => b.id === largo.id)!)?.percent === 25, 'página 100 de 400 es un 25 %');
  throws(() => setProgress(p, largo.id, 401), 'no se pasa del total de páginas');
  throws(() => setProgress(p, largo.id, 1.5), 'la página es un número entero');
  throws(() => setProgress(p, sin.id, 10, 0), 'el total de páginas tiene que ser válido');
  p = setProgress(p, sin.id, 30, 120);
  const sinNow = p.books.find((b) => b.id === sin.id)!;
  ok(sinNow.pages === 120 && sinNow.currentPage === 30, 'se puede dar el total y la página a la vez');
  p = updateBook(p, sin.id, { pages: 20 });
  ok(p.books.find((b) => b.id === sin.id)!.currentPage === 20, 'si bajas el total, la página actual no se queda por encima');

  const d = draw(p, [sin.id]);
  ok(d.book.id === largo.id && d.book.currentPage === 100, 'el sorteo conserva la página');
  p = finish(d.library, largo.id, 'terminado');
  ok(p.books.find((b) => b.id === largo.id)!.currentPage === 400, 'al terminar se da por leído entero');
  p = backToPending(p, largo.id);
  ok(p.books.find((b) => b.id === largo.id)!.currentPage === null, 'al volver a «por leer» se empieza de cero');
  const d2 = draw(p, [largo.id]);
  p = finish(setProgress(d2.library, sin.id, 7), sin.id, 'abandonado');
  ok(p.books.find((b) => b.id === sin.id)!.currentPage === 7, 'al abandonar queda la página en la que lo dejaste');
}

// --- Citas ---
{
  let q = addBook(emptyLibrary('Ana'), { title: 'Citable' }).library;
  const id = q.books[0].id;
  throws(() => addQuote(q, id, '   '), 'no se guarda una cita vacía');
  q = addQuote(addQuote(q, id, '  Primera frase  '), id, 'Segunda');
  ok(q.books[0].quotes.join('|') === 'Primera frase|Segunda', 'las citas se guardan limpias y en orden');
  q = removeQuote(q, id, 0);
  ok(q.books[0].quotes.join('|') === 'Segunda', 'se puede borrar una cita');
  throws(() => removeQuote(q, id, 5), 'no se borra una cita que no existe');
}

// --- Reto y estadísticas del año ---
{
  let y = emptyLibrary('Ana');
  const at = (iso: string) => new Date(iso);
  const read = (title: string, author: string, when: string, rating: number | null, pages?: number) => {
    const r = addBook(y, { title, author, pages });
    y = markRead(r.library, r.book.id, { rating }, at(when));
  };
  read('A', 'Le Guin', '2027-01-10T12:00:00', 4, 300);
  read('B', 'le guin', '2027-03-05T12:00:00', 5, 200);
  read('C', 'Austen', '2027-03-20T12:00:00', 5);
  read('D', 'Otro', '2026-06-01T12:00:00', 3, 100);
  const ab = addBook(y, { title: 'E', pages: 500 });
  const drawn = draw(ab.library, [], () => 0, at('2027-02-01T12:00:00'));
  y = finish(setProgress(drawn.library, ab.book.id, 50), ab.book.id, 'abandonado', {}, at('2027-04-01T12:00:00'));

  throws(() => setGoal(y, 2027, 0), 'el reto es de al menos un libro');
  y = setGoal(y, 2027, 24);
  const st = yearStats(y, 2027);
  ok(st.finished.length === 3 && st.abandoned.length === 1, 'cuenta terminados y abandonados del año');
  ok(st.perMonth[0] === 1 && st.perMonth[2] === 2 && st.perMonth.reduce((a, b) => a + b) === 3, 'libros por mes');
  ok(st.pages === 550 && st.withoutPages === 1, 'páginas: terminados más lo leído de los abandonados');
  ok(st.average === 4.7, 'nota media del año');
  ok(st.authors[0]?.name === 'Le Guin' && st.authors[0].books === 2 && st.authors.length === 1, 'autor favorito sin mirar mayúsculas');
  ok(st.best?.title === 'C', 'el mejor puntuado, y si empatan el último');
  ok(st.goal === 24, 'el reto del año');
  ok(yearStats(y, 2026).goal === null && yearStats(y, 2026).finished.length === 1, 'cada año va aparte');
  ok(readingYears(y, at('2027-06-01T12:00:00')).join() === '2027,2026', 'años con lecturas');
  ok(goalPace(24, 12, 2027, at('2027-07-02T12:00:00'))! > -0.5 && goalPace(24, 12, 2027, at('2027-07-02T12:00:00'))! < 0.5, 'a mitad de año, 12 de 24 va al día');
  ok(goalPace(24, 3, 2028, at('2027-07-02T12:00:00')) === null, 'un reto futuro aún no tiene ritmo');
  y = setGoal(y, 2027, null);
  ok(!('2027' in y.goals), 'se puede quitar el reto');
}
// --- Etiquetas ---
let tagged = emptyLibrary('Ana');
tagged = addBook(tagged, { title: 'El nombre del viento', tags: [' Fantasía ', 'fantasia', '#Regalos', '', 'x'.repeat(50)] }).library;
const nv = tagged.books[0];
ok(nv.tags.length === 3 && nv.tags[0] === 'Fantasía' && nv.tags[1] === 'Regalos', `las etiquetas se limpian y no se repiten (${nv.tags.join(', ')})`);
ok(nv.tags[2].length === 30, 'las etiquetas largas se recortan');
tagged = addBook(tagged, { title: 'Mistborn', tags: ['FANTASÍA', 'Firmados'] }).library;
ok(tagged.books[0].tags[0] === 'Fantasía', 'una etiqueta existente conserva su grafía');
tagged = addBook(tagged, { title: 'Sin etiquetas' }).library;
ok(tagged.books[0].tags.length === 0, 'un libro sin etiquetas');
ok(addBook(tagged, { title: 'Y', tags: Array.from({ length: 30 }, (_, i) => `t${i}`) }).book.tags.length === 12, 'como mucho 12 etiquetas');
const tagList = allTags(tagged);
ok(tagList.find((t) => t.tag === 'Fantasía')?.count === 2, 'allTags cuenta los libros de cada etiqueta');
ok(tagList.map((t) => t.tag).join() === [...tagList.map((t) => t.tag)].sort((a, b) => a.localeCompare(b, 'es')).join(), 'allTags va en orden alfabético');
ok(visibleBooks(tagged, 'todos', '', 'titulo', 'fantasia').length === 2, 'filtrar por etiqueta ignora tildes y mayúsculas');
ok(visibleBooks(tagged, 'todos', 'firmados', 'titulo').length === 1, 'la búsqueda también mira las etiquetas');
ok(withAnyTag(drawCandidates(tagged), ['Firmados', 'Regalos']).length === 2, 'sorteo solo entre etiquetas: vale cualquiera de ellas');
ok(withAnyTag(drawCandidates(tagged), []).length === 3, 'sin etiquetas elegidas entran todos');
const mist = tagged.books.find((b) => b.title === 'Mistborn')!;
tagged = updateBook(tagged, mist.id, { tags: ['fantasía', 'Leídos en verano'] });
ok(tagged.books.find((b) => b.id === mist.id)!.tags.join() === 'Fantasía,Leídos en verano', 'editar etiquetas respeta la grafía de otros libros');
tagged = updateBook(tagged, nv.id, { tags: [] });
tagged = updateBook(tagged, mist.id, { tags: ['FANTASÍA'] });
ok(tagged.books.find((b) => b.id === mist.id)!.tags[0] === 'FANTASÍA', 'si nadie más la usa, se puede cambiar la grafía');
ok(!allTags(tagged).some((t) => t.tag === 'Regalos'), 'una etiqueta sin libros desaparece');

// --- Préstamos ---
let lent = emptyLibrary('Ana');
for (const title of ['Uno', 'Dos', 'Tres']) lent = addBook(lent, { title }).library;
const [l3, l2, l1] = lent.books;
throws(() => lend(lent, l1.id, '   '), 'un préstamo necesita a quién');
throws(() => lend(lent, l1.id, 'Marta', new Date('nada')), 'un préstamo necesita una fecha válida');
throws(() => giveBack(lent, l1.id), 'no se devuelve lo que no está prestado');
lent = lend(lent, l1.id, '  Marta  ', new Date('2026-11-01T12:00:00Z'));
lent = lend(lent, l2.id, 'Luis', new Date('2026-10-01T12:00:00Z'));
const loanUno = lent.books.find((b) => b.id === l1.id)!.loan;
ok(loanUno?.to === 'Marta' && loanUno.since === '2026-11-01T12:00:00.000Z', 'se apunta a quién y desde cuándo');
ok(drawCandidates(lent).length === 1 && drawCandidates(lent)[0].id === l3.id, 'los prestados no entran en el sorteo');
ok(stats(lent).lent === 2, 'las estadísticas cuentan los prestados');
ok(visibleBooks(lent, 'prestados', '', 'titulo').length === 2, 'filtro de prestados');
ok(lentBooks(lent)[0].id === l2.id, 'primero el que lleva más tiempo prestado');
const reading = draw(lent).library;
throws(() => lend(reading, l3.id, 'Marta'), 'no se presta el libro que se está leyendo');
lent = giveBack(lent, l1.id);
ok(lent.books.find((b) => b.id === l1.id)!.loan === null && drawCandidates(lent).length === 2, 'al devolverlo vuelve al sorteo');
lent = lend(lent, l2.id, 'Luis');
ok(lentBooks(lent).length === 1, 'prestar otra vez cambia el préstamo, no lo duplica');

// --- Lista de deseos ---
let wl = emptyLibrary('Ana');
wl = addBook(wl, { title: 'Rebeca', author: 'Daphne du Maurier' }).library;
throws(() => addWish(wl, { title: '  ' }), 'un deseo necesita título');
throws(() => addWish(wl, { title: 'rebeca', author: 'Daphne du Maurier' }), 'no se desea lo que ya está en la estantería');
const w1 = addWish(wl, { title: 'Circe', author: 'Madeline Miller', isbn: '978-84-08-17645-9', cover: 'javascript:x' });
wl = w1.library;
ok(w1.wish.isbn === '9788408176459' && w1.wish.cover === null, 'los deseos se limpian como los libros');
throws(() => addWish(wl, { title: 'CIRCE' }), 'no se repite un deseo');
wl = addWish(wl, { title: 'La canción de Aquiles', author: 'Madeline Miller' }).library;
ok(wl.wishes.length === 2 && wl.books.length === 1, 'los deseos van aparte de la estantería');
ok(drawCandidates(wl).length === 1 && stats(wl).total === 1, 'los deseos no entran en el sorteo ni en las cuentas');
ok(visibleWishes(wl, 'aquiles').length === 1, 'buscar en los deseos');
wl = updateWish(wl, w1.wish.id, { notes: 'La vi en la Casa del Libro', title: ' Circe ' });
ok(wl.wishes.find((w) => w.id === w1.wish.id)!.notes === 'La vi en la Casa del Libro', 'editar un deseo');
throws(() => updateWish(wl, w1.wish.id, { title: '' }), 'un deseo no se queda sin título');
const got = gotWish(wl, w1.wish.id);
ok(got.library.wishes.length === 1 && got.book.status === 'pendiente' && got.book.isbn === '9788408176459', '«ya lo tengo» lo pasa a la estantería por leer');
ok(drawCandidates(got.library).some((b) => b.id === got.book.id), 'y entra en el sorteo');
const bought = addBook(wl, { title: 'La canción de Aquiles', author: 'Madeline Miller' });
ok(bought.fulfilled?.title === 'La canción de Aquiles' && bought.library.wishes.length === 1, 'añadir a la estantería un deseo lo quita de la lista');
ok(addBook(wl, { title: 'Otro', isbn: '9788408176459' }).fulfilled?.id === w1.wish.id, 'el ISBN también cumple un deseo');
wl = removeWish(wl, w1.wish.id);
throws(() => removeWish(wl, w1.wish.id), 'no se borra un deseo que no existe');

// --- Importación ---
throws(() => parseLibrary(null), 'rechaza null');
throws(() => parseLibrary({ owner: 'Ana' }), 'rechaza sin libros');
throws(() => parseLibrary({ books: [] }), 'rechaza sin nombre');
const repaired = parseLibrary({
  owner: 'Ana',
  books: [
    { id: 'a', title: 'Uno', status: 'leyendo', startedAt: '2026-01-01T00:00:00Z' },
    { id: 'a', title: 'Dos', status: 'leyendo', startedAt: '2026-02-01T00:00:00Z' },
    { title: '' },
    { title: 'Tres', status: 'raro', rating: 'cinco', cover: 'ftp://x' },
    'basura',
  ],
});
ok(repaired.books.length === 3, 'descarta libros sin título');
ok(new Set(repaired.books.map((b) => b.id)).size === 3, 'ids repetidos se rehacen');
ok(repaired.books.filter((b) => b.status === 'leyendo').length === 2, 'se pueden importar varios libros en lectura');
ok(repaired.books.filter((b) => b.via === 'ruleta').length === 1, 'nunca más de un libro de la ruleta');
ok(drawnBook(repaired)?.title === 'Dos', 'se queda como de la ruleta el más reciente; el otro, como elegido');
const tres = repaired.books.find((b) => b.title === 'Tres')!;
ok(tres.status === 'pendiente' && tres.rating === null && tres.cover === null, 'campos raros se normalizan');
ok(repaired.books.every((b) => Array.isArray(b.quotes) && b.pages === null) && JSON.stringify(repaired.goals) === '{}', 'copias antiguas sin citas, páginas ni reto');
const odd = parseLibrary({
  owner: 'Ana',
  goals: { 2027: 24, 2028: -1, raro: 5, 2029: 2.5 },
  books: [{ title: 'P', pages: 100, currentPage: 900, quotes: ['  hola ', '', 7] }],
});
ok(JSON.stringify(odd.goals) === '{"2027":24}', 'retos raros se descartan');
ok(odd.books[0].currentPage === 100 && odd.books[0].quotes.join('|') === 'hola', 'página y citas se normalizan al importar');
ok(JSON.stringify(parseLibrary(JSON.parse(JSON.stringify(lib)))) === JSON.stringify(lib), 'exportar e importar da lo mismo');
const full = { ...lent, books: tagged.books.concat(lent.books), wishes: wl.wishes };
ok(JSON.stringify(parseLibrary(JSON.parse(JSON.stringify(full)))) === JSON.stringify(full), 'exportar e importar con etiquetas, préstamos y deseos');
const old = parseLibrary({ owner: 'Ana', books: [{ title: 'Viejo', status: 'leyendo', loan: { to: 'Marta', since: '2026-01-01' } }, { title: 'Otro', tags: 'no', loan: { to: '' } }] });
ok(old.wishes.length === 0 && old.books.every((b) => Array.isArray(b.tags)), 'copias antiguas sin etiquetas ni deseos se cargan');
ok(old.books[0].loan === null, 'el libro en lectura no puede estar prestado');
ok(old.books[1].loan === null && old.books[1].tags.length === 0, 'préstamos y etiquetas rotos se descartan');
const wishIds = parseLibrary({ owner: 'Ana', books: [{ id: 'x', title: 'A' }], wishes: [{ id: 'x', title: 'B' }, { title: '' }, null] });
ok(wishIds.wishes.length === 1 && wishIds.wishes[0].id !== 'x', 'los deseos no comparten id con los libros');

// --- Año y sinopsis ---
{
  const now = new Date('2026-12-08T12:00:00Z');
  ok(cleanYear(1813, now) === 1813 && cleanYear(2027, now) === 2027, 'años válidos, hasta el que viene');
  ok([0, -5, 2028, 1813.5, '1813', NaN, null].every((y) => cleanYear(y, now) === null), 'años raros se descartan');
  ok(cleanSynopsis('  Uno\r\n\r\n\r\n\r\nDos   tres \n cuatro ') === 'Uno\n\nDos tres\ncuatro', 'la sinopsis se limpia sin perder los párrafos');
  ok(cleanSynopsis('x'.repeat(MAX_SYNOPSIS + 50)).length === MAX_SYNOPSIS && cleanSynopsis(42) === '', 'la sinopsis tiene tope y solo acepta texto');

  let yl = emptyLibrary('Ana');
  const yb = addBook(yl, { title: 'Orgullo y prejuicio', year: 1813, synopsis: '  Elizabeth Bennet…  ', pages: 432 }, now);
  ok(yb.book.year === 1813 && yb.book.synopsis === 'Elizabeth Bennet…', 'el alta guarda año y sinopsis');
  ok(addBook(yl, { title: 'Sin datos' }, now).book.year === null && addBook(yl, { title: 'Sin datos' }, now).book.synopsis === '', 'sin datos, año vacío y sinopsis en blanco');
  yl = updateBook(yb.library, yb.book.id, { year: 1814, synopsis: 'Otra' });
  ok(yl.books[0].year === 1814 && yl.books[0].synopsis === 'Otra', 'se editan el año y la sinopsis');
  yl = updateBook(yl, yb.book.id, { year: null, synopsis: '' });
  ok(yl.books[0].year === null && yl.books[0].synopsis === '' && yl.books[0].pages === 432, 'se pueden borrar sin tocar lo demás');

  const yw = addWish(yl, { title: 'Circe', year: 2018, synopsis: 'Hija de Helios', pages: 400 }, now);
  ok(yw.wish.year === 2018 && yw.wish.synopsis === 'Hija de Helios', 'los deseos guardan año y sinopsis');
  const ywu = updateWish(yw.library, yw.wish.id, { year: 2019, pages: 410 });
  ok(ywu.wishes[0].year === 2019 && ywu.wishes[0].pages === 410, 'y se editan');
  const yg = gotWish(ywu, yw.wish.id, now);
  ok(yg.book.year === 2019 && yg.book.synopsis === 'Hija de Helios' && yg.book.pages === 410, '«¡Ya lo tengo!» se lleva el año y la sinopsis');

  const yOld = parseLibrary({ owner: 'Ana', books: [{ title: 'Viejo' }], wishes: [{ title: 'Deseo' }] });
  ok(yOld.books[0].year === null && yOld.books[0].synopsis === '' && yOld.wishes[0].year === null && yOld.wishes[0].synopsis === '', 'copias sin año ni sinopsis se cargan');
  const yBad = parseLibrary({ owner: 'Ana', books: [{ title: 'Raro', year: 'mil', synopsis: { value: 'x' } }] });
  ok(yBad.books[0].year === null && yBad.books[0].synopsis === '', 'año y sinopsis rotos se descartan');
  ok(JSON.stringify(parseLibrary(JSON.parse(JSON.stringify(yg.library)))) === JSON.stringify(yg.library), 'exportar e importar con año y sinopsis');
}

// --- Descripciones de Open Library y Google Books ---
{
  const ol =
    'Pride and Prejudice is an 1813 [novel of manners](https://en.wikipedia.org/wiki/Novel_of_manners) by **Jane Austen**. ([source][1])\r\n\r\nMr. Bennet has five daughters.\r\n\r\n----------\r\nAlso contained in:\r\n\r\n - [Complete Novels](https://openlibrary.org/works/OL1W)\r\n\r\n  [1]: https://en.wikipedia.org/wiki/Pride_and_Prejudice';
  ok(
    tidyDescription(ol) === 'Pride and Prejudice is an 1813 novel of manners by Jane Austen.\n\nMr. Bennet has five daughters.',
    'Open Library: fuera enlaces, negritas, notas y lo que va tras la raya',
  );
  ok(tidyDescription({ type: '/type/text', value: 'Texto en <i>objeto</i>' }) === 'Texto en objeto', 'acepta la descripción en forma de objeto');
  ok(tidyDescription('<p>Primera &amp; única</p><p>Dos<br>líneas &#233;pico &quot;ya&quot;</p>') === 'Primera & única\n\nDos\nlíneas épico "ya"', 'Google Books: fuera HTML y entidades');
  ok(tidyDescription(undefined) === '' && tidyDescription(7) === '' && tidyDescription({}) === '', 'sin descripción, sinopsis vacía');
}

// --- Lomos ---
{
  const thin = spineSize({ id: 'a', title: 'Corto', pages: 80 });
  const fat = spineSize({ id: 'b', title: 'Largo', pages: 1200 });
  ok(thin.width === SPINE_MIN && fat.width === SPINE_MAX, 'el grosor sale de las páginas, con tope');
  ok(spineSize({ id: 'c', title: 'Medio', pages: 440 }).width > thin.width, 'más páginas, lomo más ancho');
  const same = spineSize({ id: 'x', title: 'Sin páginas' });
  ok(JSON.stringify(same) === JSON.stringify(spineSize({ id: 'x', title: 'Sin páginas', pages: null })), 'sin páginas, siempre el mismo lomo');
  let allOk = true;
  for (let i = 0; i < 300; i++) {
    const s = spineSize({ id: `id${i}`, title: `Libro ${i}`, pages: i % 3 ? null : i * 7 });
    if (s.width < SPINE_MIN || s.width > SPINE_MAX || s.height < 0.8 || s.height > 1) allOk = false;
  }
  ok(allOk, 'anchos y altos siempre dentro de los márgenes');

  const rows = packRows([30, 30, 30, 30, 30], 100, 3);
  ok(JSON.stringify(rows) === '[[0,1,2],[3,4]]', 'reparte en baldas sin pasarse del ancho');
  ok(JSON.stringify(packRows([30, 30, 30], 96, 3)) === '[[0,1,2]]', 'cabe justo con los huecos');
  ok(JSON.stringify(packRows([150, 20], 100, 3)) === '[[0],[1]]', 'un lomo enorme va solo y no se pierde');
  ok(packRows([], 100, 3).length === 0, 'sin libros, sin baldas');
  const many = Array.from({ length: 57 }, (_, i) => 22 + (i % 30));
  ok(packRows(many, 340, 3).flat().join() === many.map((_, i) => i).join(), 'todos los lomos, en orden, una sola vez');
}

// --- Apariencia ---
{
  ok(JSON.stringify(parseLook(null)) === JSON.stringify(DEFAULT_LOOK), 'sin preferencias, la de siempre');
  const read = parseLook({ theme: 'menta', mode: 'oscuro', shelf: 'lomos', group: 'sagas' });
  ok(read.theme === 'menta' && read.mode === 'oscuro' && read.shelf === 'lomos' && read.group === 'sagas', 'se leen las preferencias');
  ok(read.sections.join() === 'lectura,cita,resumen,estanteria' && read.hidden.length === 0, 'las preferencias de antes llevan el inicio de siempre');
  ok(parseLook({ theme: 'menta' }).group === 'ninguno', 'las preferencias de antes, sin agrupar, siguen igual');
  const weird = parseLook({ theme: 'negro', mode: 1, shelf: 'pila', group: 'editoriales' });
  ok(weird.theme === 'rosa' && weird.mode === 'auto' && weird.shelf === 'portadas' && weird.group === 'ninguno', 'valores raros vuelven a los de siempre');
  ok(read.simple === null, 'quien no ha elegido modo, aún no lo tiene (se le pregunta)');
  ok(parseLook({ simple: true }).simple === true && parseLook({ simple: false }).simple === false, 'se lee el modo sencillo o completo');
  ok(parseLook({ simple: 'si' }).simple === null, 'un modo raro cuenta como sin elegir');
  ok(isDark('oscuro', false) && !isDark('claro', true) && isDark('auto', true) && !isDark('auto', false), 'el modo automático sigue al sistema');
}

// --- Traducción ---
{
  ok(looksSpanish('Elizabeth Bennet, la segunda de cinco hermanas, conoce al orgulloso señor Darcy.'), 'el español no se traduce');
  ok(looksSpanish('Una niña que lee.') && looksSpanish(''), 'textos cortos o vacíos tampoco');
  ok(!looksSpanish('Pride and Prejudice is an 1813 novel of manners written by Jane Austen. The novel follows the character development of Elizabeth Bennet.'), 'el inglés sí');
  ok(!looksSpanish('Le Petit Prince est une œuvre de langue française, la plus connue d’Antoine de Saint-Exupéry. Il est publié en 1943.'), 'el francés también');
  ok(!looksSpanish('Die Geschichte ist nicht nur für Kinder, sondern auch für Erwachsene und das ist gut.'), 'y el alemán');

  const para = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} talks about the book.`).join(' ');
  const parts = splitForTranslation(para, 120);
  const enc = (t: string) => new TextEncoder().encode(t).length;
  ok(parts.length > 1 && parts.every((x) => enc(x) <= 120), 'los trozos no pasan del tope');
  ok(parts.join(' ') === para, 'trocear no pierde ni cambia texto');
  ok(parts.every((x) => x.endsWith('.')), 'se corta entre frases');
  const long = `${'palabra '.repeat(60).trim()}.`;
  const wordParts = splitForTranslation(long, 100);
  ok(wordParts.every((x) => enc(x) <= 100) && wordParts.join(' ') === long, 'una frase larguísima se corta entre palabras');
  ok(splitForTranslation('Sin punto final').join() === 'Sin punto final', 'una frase sin punto también sale');
  ok(JSON.stringify(splitForTranslation('¿Qué? ¡Sí! Vale… «Eso.» Fin')) === '["¿Qué? ¡Sí! Vale… «Eso.» Fin"]', 'signos y comillas no se pierden');
}

// --- Portada con foto propia ---
{
  const jpeg = `data:image/jpeg;base64,${'A'.repeat(4000)}==`;
  ok(addBook(emptyLibrary('A'), { title: 'Foto', cover: jpeg }).book.cover === jpeg, 'una foto propia vale como portada');
  ok(addBook(emptyLibrary('A'), { title: 'Foto', cover: 'data:image/webp;base64,AAAA' }).book.cover !== null, 'también en WebP');
  ok(addBook(emptyLibrary('A'), { title: 'Foto', cover: 'data:image/svg+xml;base64,AAAA' }).book.cover === null, 'pero no un SVG');
  ok(addBook(emptyLibrary('A'), { title: 'Foto', cover: 'data:text/html;base64,AAAA' }).book.cover === null, 'ni otra cosa que no sea imagen');
  ok(addBook(emptyLibrary('A'), { title: 'Foto', cover: 'data:image/jpeg;base64,AA<script>' }).book.cover === null, 'ni un base64 con basura');
  const huge = `data:image/jpeg;base64,${'A'.repeat(MAX_PHOTO)}`;
  ok(addBook(emptyLibrary('A'), { title: 'Foto', cover: huge }).book.cover === null, 'ni una foto sin reducir');
  const back = parseLibrary(JSON.parse(JSON.stringify(addBook(emptyLibrary('A'), { title: 'Foto', cover: jpeg }).library)));
  ok(back.books[0].cover === jpeg, 'la foto sobrevive a exportar e importar');
}

// --- Recorte de los bordes de la foto ---
{
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const sameQuad = (a: Quad, b: Quad) => a.every((p, i) => near(p.x, b[i].x) && near(p.y, b[i].y));
  const tilted: Quad = [{ x: 30, y: 10 }, { x: 180, y: 40 }, { x: 170, y: 290 }, { x: 10, y: 260 }];
  const m = squareToQuad(tilted);
  const corners = [mapPoint(m, 0, 0), mapPoint(m, 1, 0), mapPoint(m, 1, 1), mapPoint(m, 0, 1)] as Quad;
  ok(sameQuad(corners, tilted), 'las esquinas del recorte caen justo en las marcadas');
  const rect: Quad = [{ x: 10, y: 20 }, { x: 110, y: 20 }, { x: 110, y: 170 }, { x: 10, y: 170 }];
  const c = mapPoint(squareToQuad(rect), 0.5, 0.5);
  ok(near(c.x, 60) && near(c.y, 95), 'un recorte recto es una simple escala');

  const d = defaultQuad(1200, 1600, 2 / 3);
  const ds = quadSize(d);
  ok(near(ds.width / ds.height, 2 / 3) && isConvex(d), 'el recorte de partida tiene forma de portada');
  ok(d.every((p) => p.x > 0 && p.x < 1200 && p.y > 0 && p.y < 1600), 'y deja las esquinas dentro de la foto');
  const wide = quadSize(defaultQuad(1600, 900, 2 / 3));
  ok(wide.height < 900 && near(wide.width / wide.height, 2 / 3), 'también en una foto apaisada');

  ok(isConvex(tilted), 'un recorte torcido vale');
  ok(!isConvex([tilted[1], tilted[0], tilted[2], tilted[3]]), 'uno con las esquinas cruzadas no');
  ok(!isConvex([tilted[0], tilted[3], tilted[2], tilted[1]]), 'ni uno del revés');
  ok(!isConvex([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 100 }]), 'ni uno con una esquina metida hacia dentro');
  ok(sameQuad(clampQuad([{ x: -5, y: -5 }, { x: 900, y: 0 }, { x: 900, y: 900 }, { x: 0, y: 900 }], 200, 300), [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 300 }, { x: 0, y: 300 }]), 'las esquinas no se salen de la foto');

  // Girar la foto (200 × 300) a la derecha: la esquina de arriba-izquierda sigue siéndolo y el recorte sigue derecho.
  const r = rotateQuad(rect, 300);
  ok(isConvex(r) && sameQuad(r, [{ x: 130, y: 10 }, { x: 280, y: 10 }, { x: 280, y: 110 }, { x: 130, y: 110 }]), 'girar la foto gira el recorte con ella');
  ok(sameQuad(rotateQuad(rotateQuad(rotateQuad(rotateQuad(tilted, 300), 200), 300), 200), tilted), 'cuatro giros dejan el recorte como estaba');

  // Una foto de 4 × 4 con un cuadrado rojo arriba a la izquierda y el resto azul.
  const px = new Uint8ClampedArray(4 * 4 * 4);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const o = (y * 4 + x) * 4;
      const red = x < 2 && y < 2;
      px.set(red ? [255, 0, 0, 255] : [0, 0, 255, 255], o);
    }
  }
  const src = { width: 4, height: 4, data: px };
  const whole = warpQuad(src, [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }], 4, 4);
  ok(whole.every((v, i) => v === px[i]), 'recortar la foto entera la deja igual');
  const corner = warpQuad(src, [{ x: 0.5, y: 0.5 }, { x: 1.5, y: 0.5 }, { x: 1.5, y: 1.5 }, { x: 0.5, y: 1.5 }], 2, 3);
  ok(corner.length === 2 * 3 * 4 && [0, 4, 8, 12, 16, 20].every((o) => corner[o] === 255 && corner[o + 2] === 0), 'recortar solo el cuadrado rojo da todo rojo, estirado a la forma pedida');
}

// --- Fiesta al terminar ---
{
  const texts = (n: 0 | 1 | 2 | 3 | 4 | 5, trato: Trato | null = null) => CHEERS[n].map((c) => say(c, trato));
  ok(texts(5).includes(cheerFor(5, null, () => 0)) && texts(1).includes(cheerFor(1, null, () => 0.99)), 'la frase va con las estrellas');
  ok(texts(0).includes(cheerFor(null)) && texts(0).includes(cheerFor(7)), 'sin puntuar (o con algo raro) hay frase igual');
  ok(cheerFor(3, null, () => 0.9999999) === texts(3).at(-1), 'el azar no se sale de la lista');
  const last = (n: 0 | 1 | 2 | 3 | 4 | 5) => (CHEERS[n].length - 0.5) / CHEERS[n].length;
  ok(cheerFor(1, 'femenino', () => last(1)).includes('campeona') && cheerFor(1, 'masculino', () => last(1)).includes('campeón'), 'la frase con género sigue el trato');
  ok(cheerFor(1, null, () => last(1)) === cheerFor(1, 'neutro', () => last(1)) && !cheerFor(1, 'neutro', () => last(1)).includes('campe'), 'sin trato, la forma neutra');
  ok(([0, 1, 2, 3, 4, 5] as const).every((n) => CHEERS[n].some((c) => typeof c !== 'string')), 'cada puntuación tiene una frase con género');
  ok(
    ([0, 1, 2, 3, 4, 5] as const).every((n) => CHEERS[n].every((c) => typeof c === 'string' || new Set(Object.values(c)).size === 3)),
    'las tres formas de cada frase son distintas',
  );
  const sizes = [1, 2, 3, 4, 5].map((n) => partySize(n));
  ok(sizes.every((x, i) => i === 0 || (x.pieces > sizes[i - 1].pieces && x.fancy > sizes[i - 1].fancy)), 'más estrellas, más fiesta');
  ok(!sizes[2].rain && sizes[3].rain && sizes[4].rain, 'con 4 y 5 estrellas llueve confeti');
  ok(JSON.stringify(partySize(null)) === JSON.stringify(partySize(3)), 'sin puntuar es como tres estrellas');
}

// --- Largo del libro ---
{
  let l = emptyLibrary('A');
  for (const [title, pages] of [['Corto', 120], ['Justo', 249], ['Medio', 250], ['Medio2', 450], ['Largo', 451], ['Sin', null]] as const) {
    l = addBook(l, { title, pages }).library;
  }
  const names = (bs: { title: string }[]) => bs.map((b) => b.title).sort().join();
  const all = drawCandidates(l);
  ok(names(withLength(all, 'corto')) === 'Corto,Justo', 'corto: menos de 250 páginas');
  ok(names(withLength(all, 'medio')) === 'Medio,Medio2', 'medio: de 250 a 450');
  ok(names(withLength(all, 'largo')) === 'Largo', 'largo: más de 450');
  ok(withLength(all, null).length === 6, 'sin filtro entran todos, también los que no tienen páginas');
}

// --- Papeletas para los olvidados ---
{
  const now = new Date('2027-06-01T12:00:00');
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  let l = emptyLibrary('A');
  l = addBook(l, { title: 'Nuevo' }, ago(0)).library;
  l = addBook(l, { title: 'Medio año' }, ago(TICKET_DAYS)).library;
  l = addBook(l, { title: 'Viejísimo' }, ago(TICKET_DAYS * 20)).library;
  const byTitle = (t: string) => l.books.find((b) => b.title === t)!;
  ok(tickets(byTitle('Nuevo'), now) === 1, 'un libro recién añadido tiene una papeleta');
  ok(tickets(byTitle('Medio año'), now) === 2, 'medio año en la estantería suma una');
  ok(tickets(byTitle('Viejísimo'), now) === MAX_TICKETS, `no pasa de ${MAX_TICKETS} papeletas`);

  // Con 1 + 2 + 5 papeletas, salen 1/8, 2/8 y 5/8 de las veces.
  const counts = new Map<string, number>();
  const N = 24_000;
  for (let i = 0; i < N; i++) {
    const { book } = draw(l, [], undefined, now, true);
    counts.set(book.title, (counts.get(book.title) ?? 0) + 1);
  }
  for (const [t, want] of [['Nuevo', 1 / 8], ['Medio año', 2 / 8], ['Viejísimo', 5 / 8]] as const) {
    const got = (counts.get(t) ?? 0) / N;
    ok(Math.abs(got - want) < 0.02, `«${t}» sale según sus papeletas (${(got * 100).toFixed(1)} % y se esperaba ${(want * 100).toFixed(1)} %)`);
  }
  ok(draw(l, [], () => 0.999999999, now, true).book.title === l.books.at(-1)!.title, 'con papeletas, rand cercano a 1 no se sale');
  ok(draw(l, [byTitle('Viejísimo').id], () => 0.99, now, true).book.title !== 'Viejísimo', 'con papeletas se respetan las exclusiones');
  const first = draw(l, [], () => 0.99, now, true);
  ok(redraw(first.library, [], () => 0.99, now, true).book.id !== first.book.id, 'otra oportunidad con papeletas no repite');
}

// --- Sagas ---
{
  ok(cleanSeries({ name: '  ', number: 2 }) === null, 'sin nombre no hay saga');
  ok(cleanSeries({ name: 'Saga', number: -1 })?.number === null, 'un tomo negativo no vale');
  ok(cleanSeries({ name: 'Saga', number: 1.55 })?.number === 1.6, 'el tomo se queda con un decimal');
  ok(cleanSeries({ name: 'Saga', number: 0 })?.number === 0, 'el tomo 0 vale (precuelas)');
  ok(cleanSeries({ name: 'Saga', number: '2' }) !== null && cleanSeries({ name: 'Saga', number: '2' })!.number === null, 'el tomo tiene que ser un número');

  let l = emptyLibrary('A');
  l = addBook(l, { title: 'Tomo 3', series: { name: 'Mistborn', number: 3 } }).library;
  l = addBook(l, { title: 'Tomo 1', series: { name: 'Mistborn', number: 1 } }).library;
  l = addBook(l, { title: 'Tomo 2', series: { name: 'mistborn', number: 2 } }).library;
  l = addBook(l, { title: 'Relato', series: { name: 'Mistborn', number: null } }).library;
  l = addBook(l, { title: 'Suelto' }).library;
  const t = (title: string) => l.books.find((b) => b.title === title)!;
  ok(t('Tomo 2').series!.name === 'Mistborn', 'el nombre de la saga se escribe como la primera vez');
  ok(allSeries(l).join() === 'Mistborn', 'las sagas no se repiten');
  const cands = () => drawCandidates(l).map((b) => b.title).sort().join();
  ok(cands() === 'Relato,Suelto,Tomo 1', 'solo entra el primer tomo sin leer (y los que no tienen número)');
  ok(waitingFor(l, t('Tomo 3'))?.title === 'Tomo 1', 'el tomo 3 espera al primero que falta');
  ok(waitingInSeries(l).length === 2, 'dos tomos esperan');

  // Se lee el 1: entra el 2, pero el 3 sigue esperando.
  const d = draw(l, drawCandidates(l).filter((b) => b.title !== 'Tomo 1').map((b) => b.id));
  ok(d.book.title === 'Tomo 1', 'sale el primer tomo');
  l = finish(d.library, d.book.id, 'terminado');
  ok(cands() === 'Relato,Suelto,Tomo 2', 'leído el 1, entra el 2');
  // Un tomo abandonado también deja pasar al siguiente.
  l = finish(draw(l, drawCandidates(l).filter((b) => b.title !== 'Tomo 2').map((b) => b.id)).library, t('Tomo 2').id, 'abandonado');
  ok(cands() === 'Relato,Suelto,Tomo 3', 'abandonar un tomo deja pasar al siguiente');

  // Un tomo anterior prestado y sin leer sigue cerrando el paso.
  let p = emptyLibrary('A');
  p = addBook(p, { title: 'Uno', series: { name: 'S', number: 1 } }).library;
  p = addBook(p, { title: 'Dos', series: { name: 'S', number: 2 } }).library;
  p = lend(p, p.books.find((b) => b.title === 'Uno')!.id, 'Ana');
  ok(drawCandidates(p).length === 0, 'el 2 no sale mientras el 1 está prestado sin leer');

  // Si no tienes el tomo anterior, no se espera a nada.
  let q = addBook(emptyLibrary('A'), { title: 'Cuatro', series: { name: 'S', number: 4 } }).library;
  ok(drawCandidates(q).length === 1, 'sin el tomo anterior en la estantería, el libro entra');
  // Quitar la saga lo libera; cambiarla pasa por updateBook.
  q = addBook(q, { title: 'Tres', series: { name: 'S', number: 3 } }).library;
  ok(drawCandidates(q).length === 1, 'con el 3 por leer, el 4 espera');
  q = updateBook(q, q.books.find((b) => b.title === 'Tres')!.id, { series: null });
  ok(drawCandidates(q).length === 2, 'sin saga, el libro ya no cuenta como tomo');

  // Orden por autor: los tomos van seguidos y en orden.
  let o = emptyLibrary('A');
  for (const [title, n] of [['C', 3], ['A', 1], ['Z', null], ['B', 2]] as const) {
    o = addBook(o, { title, author: 'Autora', series: n === null ? null : { name: 'Saga', number: n } }).library;
  }
  o = addBook(o, { title: 'Aaa suelto', author: 'Autora' }).library;
  ok(visibleBooks(o, 'todos', '', 'autor').map((b) => b.title).join() === 'A,B,C,Aaa suelto,Z', 'por autor, las sagas van en orden de tomo y los sueltos detrás');
  ok(visibleBooks(o, 'todos', 'saga', 'titulo').length === 3, 'se busca por el nombre de la saga');

  const back = parseLibrary(JSON.parse(JSON.stringify(l)));
  ok(back.books.find((b) => b.title === 'Tomo 3')!.series?.number === 3, 'la saga sobrevive a exportar e importar');
  const old = parseLibrary({ owner: 'A', books: [{ title: 'Viejo' }] });
  ok(old.books[0].series === null, 'las copias antiguas, sin sagas, se leen igual');
}

// --- Bibliotecas por saga y por autor ---
{
  let l = emptyLibrary('A');
  const add = (title: string, author: string, series: { name: string; number: number | null } | null = null) => {
    l = addBook(l, { title, author, series }).library;
  };
  add('El imperio final', 'Brandon Sanderson', { name: 'Mistborn', number: 1 });
  add('El héroe de las eras', 'Brandon Sanderson', { name: 'Mistborn', number: 3 });
  add('El pozo de la ascensión', 'Brandon Sanderson', { name: 'mistborn', number: 2 });
  add('Elantris', 'brandon sanderson');
  add('Harry Potter y la piedra filosofal', 'J. K. Rowling', { name: 'Harry Potter', number: 1 });
  add('Rayuela', 'Julio Cortázar');
  add('Ficciones', 'Jorge Luis Borges');
  add('Anónimo', '');
  const id = (title: string) => l.books.find((b) => b.title === title)!.id;
  l = markRead(l, id('El imperio final'));
  const all = visibleBooks(l, 'todos', '', 'recientes');

  const sagas = groupBooks(l, all, 'sagas');
  ok(sagas.map((g) => g.name).join() === 'Harry Potter,Mistborn,Libros sueltos', 'por sagas: una biblioteca por saga, en orden alfabético, y los sueltos al final');
  const mist = sagas.find((g) => g.name === 'Mistborn')!;
  ok(mist.books.map((b) => b.series!.number).join() === '1,2,3', 'los tomos de cada saga van en orden');
  ok(mist.total === 3 && mist.read === 1, 'cada saga cuenta sus libros y los leídos');
  ok(mist.next?.title === 'El pozo de la ascensión', 'la saga dice qué tomo toca');
  ok(sagas.at(-1)!.key === LOOSE_GROUP && sagas.at(-1)!.books.length === 4, 'los libros sin saga van juntos');

  const autores = groupBooks(l, all, 'autores');
  ok(autores.map((g) => g.name).join() === 'Brandon Sanderson,Otros autores', 'por autores: los autores de un solo libro van juntos');
  ok(autores[0].books.map((b) => b.title).join() === 'El imperio final,El pozo de la ascensión,El héroe de las eras,Elantris', 'en un autor, sus sagas en orden y luego lo demás (sin fijarse en mayúsculas)');
  ok(autores[1].books.length === 4, 'los autores sueltos y los libros sin autor van al final');

  // Con filtros, la biblioteca enseña lo que se ve pero cuenta la saga entera.
  const pending = groupBooks(l, visibleBooks(l, 'pendiente', '', 'recientes'), 'sagas');
  const mistPending = pending.find((g) => g.name === 'Mistborn')!;
  ok(mistPending.books.length === 2 && mistPending.total === 3 && mistPending.read === 1, 'con un filtro se ven solo sus libros, pero el progreso es de toda la saga');
  ok(groupBooks(l, visibleBooks(l, 'todos', 'rayuela', 'recientes'), 'autores').map((g) => g.name).join() === 'Julio Cortázar', 'si solo queda un autor de un libro, lleva su propia biblioteca');
  ok(groupBooks(l, [], 'sagas').length === 0, 'sin libros no hay bibliotecas');
  ok(groupBooks(l, visibleBooks(l, 'todos', 'anonimo', 'recientes'), 'autores')[0].name === 'Sin autor', 'los libros sin autor van a «Sin autor»');
}

// --- Trato ---
{
  ok(emptyLibrary('Ana').trato === null, 'sin elegir, el trato queda por preguntar');
  ok(emptyLibrary('Ana', 'femenino').trato === 'femenino', 'el trato se guarda al crear la biblioteca');
  const t = rename(emptyLibrary('Ana', 'femenino'), 'Alex', 'neutro');
  ok(t.owner === 'Alex' && t.trato === 'neutro', 'nombre y trato se cambian juntos');
  ok(rename(t, 'Alex B').trato === 'neutro', 'cambiar solo el nombre conserva el trato');
  ok(parseLibrary({ owner: 'Ana', books: [] }).trato === null, 'las copias antiguas, sin trato, se cargan y se pregunta');
  ok(parseLibrary({ owner: 'Ana', books: [], trato: 'otro' }).trato === null, 'un trato raro se descarta');
  const m = emptyLibrary('Leo', 'masculino');
  ok(JSON.stringify(parseLibrary(JSON.parse(JSON.stringify(m)))) === JSON.stringify(m), 'el trato sobrevive a exportar e importar');
  const hola = { femenino: 'lectora', masculino: 'lector', neutro: 'amante de los libros' };
  ok(segun('femenino', hola) === 'lectora' && segun('masculino', hola) === 'lector' && segun(null, hola) === 'amante de los libros', 'segun elige la forma y, sin trato, la neutra');
}

// --- Diario de lectura, rachas, géneros y estadísticas por mes ---
{
  const at = (iso: string) => new Date(iso);
  ok(dayKey(at('2027-03-05T23:30:00')) === '2027-03-05', 'el día va en hora local');
  ok(shiftDay('2027-03-01', -1) === '2027-02-28' && shiftDay('2028-02-28', 1) === '2028-02-29', 'sumar y restar días cruza meses y bisiestos');
  ok(shiftDay('2027-03-28', 1) === '2027-03-29' && shiftDay('2027-10-31', 1) === '2027-11-01', 'los cambios de hora no se saltan días');

  let r = emptyLibrary('Ana');
  r = addBook(r, { title: 'Dune', author: 'Herbert', pages: 600, genre: 'ciencia ficcion' }).library;
  const dune = r.books[0];
  ok(dune.genre === 'Ciencia ficción', 'el género se escribe como en la lista de sugeridos');
  r = start(r, dune.id, at('2027-03-01T09:00:00')).library;

  // Páginas leídas: se suman desde donde ibas.
  r = advance(r, dune.id, 30, undefined, at('2027-03-01T22:00:00'));
  r = advance(r, dune.id, 20, undefined, at('2027-03-01T23:00:00'));
  ok(r.books[0].currentPage === 50, 'las páginas leídas mueven la página actual');
  ok(pagesOn(r, dune.id, '2027-03-01') === 50 && r.log.length === 1, 'dos apuntes el mismo día se juntan');
  throws(() => advance(r, dune.id, 0), 'hay que leer al menos una página');
  throws(() => advance(r, dune.id, 2.5), 'las páginas leídas son un número entero');
  throws(() => advance(r, dune.id, 551), 'no se leen más páginas de las que quedan');

  // Mi edición tiene más páginas que la de internet.
  r = advance(r, dune.id, 600, 700, at('2027-03-02T21:00:00'));
  ok(r.books[0].pages === 700 && r.books[0].currentPage === 650, 'se puede cambiar el total a la vez que se apunta');
  ok(pagesOn(r, dune.id, '2027-03-02') === 600, 'lo leído se apunta en su día');
  throws(() => setProgress(r, dune.id, 10, 0), 'el total nuevo tiene que ser válido');
  throws(() => advance(r, dune.id, 5, 600), 'el total no puede quedar por debajo de lo que llevas');

  // Corregir hacia atrás descuenta del día, sin dejarlo en negativo.
  r = setProgress(r, dune.id, 640, undefined, at('2027-03-02T22:00:00'));
  ok(pagesOn(r, dune.id, '2027-03-02') === 590, 'si la página baja, se descuenta de ese día');
  r = setProgress(r, dune.id, 0, undefined, at('2027-03-03T10:00:00'));
  ok(pagesOn(r, dune.id, '2027-03-03') === 0 && r.log.every((e) => e.pages > 0), 'un día nunca queda en negativo');
  r = setProgress(r, dune.id, 640, undefined, at('2027-03-03T11:00:00'));
  ok(pagesOn(r, dune.id, '2027-03-03') === 640, 'volver a avanzar se apunta de nuevo');

  // Apuntar «ayer» deja el diario en orden.
  r = advance(r, dune.id, 5, undefined, at('2027-02-27T20:00:00'));
  ok(r.log.map((e) => e.date).join() === '2027-02-27,2027-03-01,2027-03-02,2027-03-03', 'el diario va en orden de fecha');

  // Rachas.
  const s1 = streak(r, at('2027-03-03T12:00:00'));
  ok(s1.current === 3 && s1.best === 3 && s1.today, 'tres días seguidos (el 27 de febrero queda suelto)');
  const s2 = streak(r, at('2027-03-04T08:00:00'));
  ok(s2.current === 3 && !s2.today, 'si hoy aún no has leído, la racha sigue viva');
  const s3 = streak(r, at('2027-03-05T08:00:00'));
  ok(s3.current === 0 && s3.best === 3, 'un día sin leer rompe la racha, pero queda la mejor');
  ok(streak(emptyLibrary('A')).current === 0 && streak(emptyLibrary('A')).best === 0, 'sin diario no hay racha');
  ok(pagesByDay(r).get('2027-03-02') === 590, 'páginas de cada día');

  // Al terminar, lo que faltaba se cuenta hoy si ibas apuntando.
  r = finish(r, dune.id, 'terminado', { rating: 5 }, at('2027-03-04T21:00:00'));
  ok(pagesOn(r, dune.id, '2027-03-04') === 700 - 645, 'al terminar, las páginas que faltaban cuentan ese día');
  let q = addBook(r, { title: 'Sin apuntar', pages: 300 }).library;
  const sinApuntar = q.books[0];
  q = finish(start(q, sinApuntar.id, at('2027-03-05T09:00:00')).library, sinApuntar.id, 'terminado', {}, at('2027-03-06T09:00:00'));
  ok(!q.log.some((e) => e.bookId === sinApuntar.id), 'si no ibas apuntando, terminarlo no mete el libro entero en un día');

  // Géneros.
  ok(cleanGenre('   ') === null && cleanGenre('Space opera') === 'Space opera', 'géneros vacíos fuera; se puede poner uno nuevo');
  q = addBook(q, { title: 'Etiquetado', tags: ['Regalos', 'fantasía'] }).library;
  ok(genreOf(q.books[0]) === 'fantasía', 'sin género, vale una etiqueta que sea un género');
  ok(genreOf(addBook(q, { title: 'Nada', tags: ['Regalos'] }).book) === null, 'una etiqueta cualquiera no es un género');
  q = updateBook(q, q.books[0].id, { genre: 'CIENCIA FICCIÓN' });
  ok(q.books[0].genre === 'Ciencia ficción', 'al editar, el género toma la grafía de la estantería');
  ok(genreSuggestions(q).filter((g) => g === 'Ciencia ficción').length === 1, 'las sugerencias no repiten géneros');
  ok(visibleBooks(q, 'todos', 'ciencia', 'recientes').length === 2, 'se busca también por género');

  // Estadísticas de un mes.
  const m = yearStats(q, 2027, 2);
  ok(m.month === 2 && m.finished.length === 2, 'terminados del mes');
  ok(m.pagesRead === 50 + 590 + 640 + 55 && m.readingDays === 4, 'páginas y días de lectura del mes, según el diario');
  ok(m.genres[0]?.name === 'Ciencia ficción' && m.withoutGenre === 1, 'géneros del mes y los que no tienen');
  ok(yearStats(q, 2027, 1).pagesRead === 5 && yearStats(q, 2027, 1).finished.length === 0, 'cada mes va aparte');
  const y = yearStats(q, 2027);
  ok(y.pagesPerMonth[1] === 5 && y.pagesPerMonth[2] === m.pagesRead, 'páginas de cada mes del año');
  ok(y.monthGenres[2] === 'Ciencia ficción' && y.monthGenres[0] === null, 'el género de cada mes');

  // El diario viaja en las copias y se repara si viene roto.
  ok(JSON.stringify(parseLibrary(JSON.parse(JSON.stringify(q)))) === JSON.stringify(q), 'exportar e importar con diario y géneros');
  const broken = parseLibrary({
    owner: 'Ana',
    books: [{ title: 'X', genre: 7 }],
    log: [
      { date: '2027-01-02', bookId: 'a', pages: 10 },
      { date: '2027-01-02', bookId: 'a', pages: 5 },
      { date: '2027-02-30', bookId: 'a', pages: 5 },
      { date: 'ayer', bookId: 'a', pages: 5 },
      { date: '2027-01-01', bookId: '', pages: 5 },
      { date: '2027-01-01', bookId: 'a', pages: -3 },
      { date: '2027-01-01', bookId: 'b', pages: 3 },
      null,
    ],
  });
  ok(broken.books[0].genre === null, 'un género raro se descarta');
  ok(JSON.stringify(broken.log) === JSON.stringify([{ date: '2027-01-01', bookId: 'b', pages: 3 }, { date: '2027-01-02', bookId: 'a', pages: 15 }]), 'el diario se limpia, se junta y se ordena');
  ok(parseLibrary({ owner: 'Ana', books: [] }).log.length === 0, 'las copias antiguas, sin diario, se cargan');
  ok(readingYears(parseLibrary({ owner: 'A', books: [], log: [{ date: '2025-05-05', bookId: 'x', pages: 3 }] }), at('2027-01-01T12:00:00')).includes(2025), 'los años con diario salen en las estadísticas');
}

// --- Cronómetro de lectura y calendario de portadas ---
{
  const at = (iso: string) => new Date(iso);
  let r = emptyLibrary('Ana');
  r = addBook(r, { title: 'Uno', pages: 300 }).library;
  r = addBook(r, { title: 'Dos', pages: 200 }).library;
  r = addBook(r, { title: 'Tres' }).library;
  const [tres, dos, uno] = r.books;
  throws(() => startTimer(r, uno.id), 'el cronómetro solo va con libros en lectura');
  r = start(r, uno.id, at('2027-05-01T09:00:00')).library;
  r = start(r, dos.id, at('2027-05-01T09:00:00')).library;

  r = startTimer(r, uno.id, at('2027-05-01T10:00:00'));
  ok(r.timer?.bookId === uno.id && timerSeconds(r.timer, at('2027-05-01T10:01:30')) === 90, 'el cronómetro cuenta desde que se le da al play');
  ok(startTimer(r, uno.id, at('2027-05-01T10:30:00')) === r, 'darle otra vez al play del mismo libro no lo reinicia');
  // Cambiar de libro para el de antes y lo apunta.
  r = startTimer(r, dos.id, at('2027-05-01T10:45:00'));
  ok(r.timer?.bookId === dos.id && timeOf(r, uno.id) === 45 * 60, 'poner el de otro libro para el anterior y apunta su tiempo');
  ok(pagesByDay(r).get('2027-05-01') === 0, 'un día solo con cronómetro sale con 0 páginas');
  ok(streak(r, at('2027-05-01T20:00:00')).today, 'y cuenta para la racha');
  r = stopTimer(r, at('2027-05-01T10:45:30'));
  ok(r.timer === null && timeOf(r, dos.id) === 0, 'menos de un minuto no se apunta');

  // Pasada la medianoche, el tiempo se reparte entre los dos días.
  r = startTimer(r, dos.id, at('2027-05-01T23:30:00'));
  r = stopTimer(r, at('2027-05-02T00:20:00'));
  ok(secondsByDay(r).get('2027-05-01') === 45 * 60 + 30 * 60 && secondsByDay(r).get('2027-05-02') === 20 * 60, 'el tiempo se reparte entre días');
  ok(timeOf(r, dos.id) === 50 * 60, 'y se suma en el libro');

  // Si se olvidó pararlo: se apunta lo que se diga, y nunca más del tope.
  r = startTimer(r, uno.id, at('2027-05-03T08:00:00'));
  const forgot = stopTimer(r, at('2027-05-04T08:00:00'));
  ok(timeOf(forgot, uno.id) === 45 * 60 + MAX_SESSION, 'una sesión olvidada no pasa del tope');
  ok(timeOf(stopTimer(r, at('2027-05-04T08:00:00'), 30 * 60), uno.id) === 75 * 60, 'se puede apuntar el tiempo de verdad');
  ok(timeOf(stopTimer(r, at('2027-05-04T08:00:00'), 0), uno.id) === 45 * 60, 'o no apuntar nada');
  ok(MIN_SESSION === 60, 'la sesión mínima es un minuto');

  // Páginas y tiempo el mismo día van en la misma entrada.
  r = stopTimer(r, at('2027-05-03T08:40:00'));
  r = advance(r, uno.id, 30, undefined, at('2027-05-03T09:00:00'));
  const may3 = r.log.filter((e) => e.date === '2027-05-03');
  ok(may3.length === 1 && may3[0].pages === 30 && may3[0].seconds === 40 * 60, 'páginas y tiempo del mismo día se juntan');
  r = setProgress(r, uno.id, 0, undefined, at('2027-05-03T09:10:00'));
  ok(r.log.some((e) => e.date === '2027-05-03' && e.pages === 0 && e.seconds === 40 * 60), 'quitar las páginas no borra el tiempo');

  // Terminar con el cronómetro en marcha lo para y apunta el rato.
  r = startTimer(r, dos.id, at('2027-05-05T18:00:00'));
  r = finish(r, dos.id, 'terminado', {}, at('2027-05-05T18:30:00'));
  ok(r.timer === null && timeOf(r, dos.id) === 80 * 60, 'terminar el libro para su cronómetro');
  ok(!r.log.some((e) => e.bookId === dos.id && e.pages > 0), 'si solo usaste el cronómetro, terminarlo no mete el libro entero en un día');

  // Quitar el libro o devolverlo a la ruleta no deja el cronómetro colgado.
  r = startTimer(r, uno.id, at('2027-05-06T10:00:00'));
  ok(removeBook(r, uno.id).timer === null, 'quitar el libro para su cronómetro');
  const d = draw(addBook(stopTimer(r, at('2027-05-06T10:30:00')), { title: 'Cuatro' }).library, [], () => 0, at('2027-05-06T11:00:00'));
  const redrawn = redraw(startTimer(d.library, d.book.id, at('2027-05-06T11:00:00')), [], () => 0, at('2027-05-06T11:05:00'));
  ok(redrawn.library.timer === null && timeOf(redrawn.library, d.book.id) === 0, 'otra oportunidad descarta el cronómetro del rechazado');

  // Calendario: el libro del día es el que más se leyó (un minuto cuenta como una página).
  r = stopTimer(r, at('2027-05-06T10:30:00'));
  r = start(r, tres.id, at('2027-05-06T09:00:00')).library;
  r = advance(r, tres.id, 20, undefined, at('2027-05-06T21:00:00'));
  const day = booksByDay(r).get('2027-05-06')!;
  ok(day.length === 2 && day[0].bookId === uno.id && day[1].bookId === tres.id, 'el libro del día es el que más se leyó');
  ok(booksByDay(r).get('2027-05-01')![0].bookId === uno.id && booksByDay(r).get('2027-05-02')![0].bookId === dos.id, '45 minutos ganan a 30, y cada día tiene el suyo');

  // Horas en las estadísticas y en las copias.
  ok(yearStats(r, 2027, 4).secondsRead === r.log.reduce((n, e) => n + (e.seconds ?? 0), 0), 'horas leídas del mes');
  // (Con la hora de verdad: un cronómetro que empieza en el futuro se descarta al importar.)
  r = startTimer(r, uno.id, new Date());
  ok(JSON.stringify(parseLibrary(JSON.parse(JSON.stringify(r)))) === JSON.stringify(r), 'exportar e importar con tiempo y cronómetro en marcha');
  const bad = parseLibrary({
    owner: 'Ana',
    books: [{ id: 'a', title: 'A', status: 'pendiente' }, { id: 'b', title: 'B', status: 'leyendo', via: 'raro' }],
    timer: { bookId: 'a', since: '2027-01-01T00:00:00Z' },
    log: [{ date: '2027-01-01', bookId: 'b', pages: 0, seconds: 120 }, { date: '2027-01-01', bookId: 'b', seconds: -5 }, { date: '2027-01-02', bookId: 'b', pages: 0, seconds: 0 }],
  });
  ok(bad.timer === null, 'el cronómetro de un libro que no se lee se descarta');
  ok(bad.books[1].via === 'ruleta' && bad.books[0].via === null, 'sin saber de dónde salió, una lectura cuenta como de la ruleta');
  ok(JSON.stringify(bad.log) === JSON.stringify([{ date: '2027-01-01', bookId: 'b', pages: 0, seconds: 120 }]), 'el tiempo del diario se limpia');
  ok(parseLibrary({ owner: 'A', books: [{ id: 'b', title: 'B', status: 'leyendo' }], timer: { bookId: 'b', since: '2999-01-01T00:00:00Z' } }).timer === null, 'un cronómetro del futuro se descarta');
}

// --- Velocidad de lectura ---
{
  const at = (iso: string) => new Date(iso);
  let r = emptyLibrary('Ana');
  r = addBook(r, { title: 'Rápido', pages: 300 }).library;
  r = addBook(r, { title: 'Lento', pages: 400 }).library;
  r = addBook(r, { title: 'Sin total' }).library;
  const [sinTotal, lento, rapido] = r.books;
  for (const b of r.books) r = start(r, b.id, at('2027-03-01T08:00:00')).library;
  ok(speedOf(r) === null && pace(r, rapido) === null, 'sin cronómetro no hay velocidad');

  // Rápido: 30 páginas en media hora (60 págs./hora).
  r = startTimer(r, rapido.id, at('2027-03-01T10:00:00'));
  r = stopTimer(r, at('2027-03-01T10:30:00'));
  r = advance(r, rapido.id, 30, undefined, at('2027-03-01T10:31:00'));
  ok(speedOf(r, rapido.id)?.pagesPerHour === 60, 'páginas por hora con el tiempo y las páginas del mismo día');
  const p = pace(r, r.books.find((b) => b.id === rapido.id)!);
  ok(p?.own && p.pagesLeft === 270 && p.secondsLeft === 270 * 60, 'lo que falta, a esa velocidad');

  // Un libro sin datos propios usa la media.
  const pl = pace(r, r.books.find((b) => b.id === lento.id)!);
  ok(pl && !pl.own && pl.pagesPerHour === 60 && pl.pagesLeft === 400, 'sin datos del libro, la velocidad de todos');
  ok(pace(r, r.books.find((b) => b.id === sinTotal.id)!)?.secondsLeft === null, 'sin total de páginas no se sabe lo que falta');

  // Poco tiempo no basta para dar una velocidad.
  ok(readingSpeed([{ date: '2027-03-01', bookId: 'x', pages: 10, seconds: MIN_SPEED_SECONDS - 60 }]) === null, 'con menos de un rato cronometrado, sin velocidad');
  // Días con páginas pero sin cronómetro (o al revés) no cuentan.
  ok(
    readingSpeed([
      { date: '2027-03-01', bookId: 'x', pages: 20, seconds: 1800 },
      { date: '2027-03-02', bookId: 'x', pages: 50 },
      { date: '2027-03-03', bookId: 'x', pages: 0, seconds: 3600 },
    ])?.pagesPerHour === 40,
    'solo cuentan los días con páginas y tiempo',
  );
  ok(
    readingSpeed([
      { date: '2027-03-01', bookId: 'x', pages: 20, seconds: 1800 },
      { date: '2027-03-02', bookId: 'x', pages: 500, seconds: 120 },
    ])?.pagesPerHour === 40,
    'un día imposible (500 páginas en 2 minutos) no cuenta',
  );

  // Lento: 20 páginas en una hora; su velocidad es la suya, no la media.
  r = startTimer(r, lento.id, at('2027-03-02T21:00:00'));
  r = stopTimer(r, at('2027-03-02T22:00:00'));
  r = advance(r, lento.id, 20, undefined, at('2027-03-02T22:00:00'));
  ok(pace(r, r.books.find((b) => b.id === lento.id)!)?.pagesPerHour === 20, 'cada libro va a su ritmo');
  ok(speedOf(r)?.pagesPerHour === Math.round((50 / 5400) * 3600), 'la media junta todos los libros');
  ok(yearStats(r, 2027).speed?.pagesPerHour === 33 && yearStats(r, 2027, 1).speed === null, 'la velocidad del año y de un mes sin datos');
}

// --- Cita al azar ---
{
  let r = emptyLibrary('Ana');
  r = addBook(r, { title: 'Uno' }).library;
  r = addBook(r, { title: 'Dos' }).library;
  ok(allQuotes(r).length === 0 && randomQuote(allQuotes(r)) === null, 'sin citas no hay cita al azar');
  const [dos, uno] = r.books;
  r = addQuote(r, uno.id, 'Primera');
  r = addQuote(r, uno.id, 'Segunda');
  r = addQuote(r, dos.id, 'Tercera');
  const all = allQuotes(r);
  ok(all.length === 3 && all.some((q) => q.book.id === dos.id && q.index === 0 && q.text === 'Tercera'), 'todas las citas, con su libro y su posición');
  let changed = true;
  for (let i = 0; i < 50 && changed; i++) {
    const cur = all[i % 3];
    const next = randomQuote(all, cur);
    changed = next !== null && (next.book.id !== cur.book.id || next.index !== cur.index);
  }
  ok(changed, '«Otra» nunca repite la que se ve');
  ok(randomQuote(all.slice(0, 1), all[0])?.text === all[0].text, 'con una sola cita, sale esa');
}

// --- Texto leído de una foto (OCR) ---
{
  ok(tidyOcr('Era el mejor de los tiem-\npos, era el peor de los\ntiempos.') === 'Era el mejor de los tiempos, era el peor de los tiempos.', 'une las palabras cortadas y las líneas');
  ok(tidyOcr('  127  \n— Hola , dijo ella .\n|||\n') === '— Hola, dijo ella.', 'quita números de página, ruido y espacios antes de la puntuación');
  ok(tidyOcr('« Nadie  sabe »\n\n¿ Por qué ?') === '«Nadie sabe» ¿Por qué?', 'arregla los espacios dentro de comillas y preguntas');
  ok(tidyOcr('Madrid-\nBarcelona') === 'Madrid- Barcelona', 'un guion antes de mayúscula no es una palabra cortada');
  ok(tidyOcr('x'.repeat(5000)).length === 1000, 'no pasa del largo de una cita');
}

// --- Importar desde Goodreads o un CSV ---
{
  const now = new Date('2027-06-01T12:00:00');
  ok(
    JSON.stringify(parseCsv('a,b\n"uno, dos","con ""comillas"""\r\n"varias\nlíneas",x\n\n')) === JSON.stringify([['a', 'b'], ['uno, dos', 'con "comillas"'], ['varias\nlíneas', 'x']]),
    'CSV con comas, comillas y saltos de línea dentro',
  );
  ok(parseCsv('﻿Título;Autor\nDune;Herbert')[1][1] === 'Herbert', 'CSV de Excel en español (punto y coma y BOM)');
  ok(parseCsv('a\tb\n1\t2')[1][1] === '2', 'CSV con tabuladores');
  ok(parseImportDate('2023/05/14', now)?.startsWith('2023-05-14') && parseImportDate('14/05/2023', now)?.startsWith('2023-05-14'), 'fechas de Goodreads y a la española');
  ok(parseImportDate('31/02/2023', now) === null && parseImportDate('2030-01-01', now) === null && parseImportDate('', now) === null, 'fechas imposibles o futuras no valen');
  const s1 = splitSeriesTitle('The Final Empire (Mistborn, #1)');
  ok(s1.title === 'The Final Empire' && s1.series?.name === 'Mistborn' && s1.series.number === 1, 'la saga que Goodreads pone en el título');
  ok(splitSeriesTitle('Edgedancer (The Stormlight Archive #2.5)').series?.number === 2.5 && splitSeriesTitle('Libro (sin saga)').series === null, 'tomos intermedios y paréntesis que no son saga');

  const goodreads = [
    'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies',
    '1,"The Final Empire (Mistborn, #1)",Brandon Sanderson,"Sanderson, Brandon",,"=""0765311786""","=""9780765311788""",5,4.46,Tor,Hardcover,541,2006,2006,2023/05/14,2023/01/02,"fantasy, favorites","fantasy (#1)",read,Genial.<br/>De lo mejor,,,1,0',
    '2,Dune,Frank Herbert,"Herbert, Frank",,"=""""","=""""",0,4.25,Ace,Paperback,,1990,1965,,2024/02/01,currently-reading,,currently-reading,,,,0,0',
    '3,Rebeca,Daphne du Maurier,"du Maurier, Daphne",,"=""""","=""""",0,4.2,,,400,,1938,,2024/03/01,to-read,,to-read,,,,0,0',
    '4,El túnel,Ernesto Sabato,,,,,2,3.9,,,160,,1948,2022/08/01,2022/07/01,dnf,,read,,,Muy oscuro,1,0',
  ].join('\n');
  const gr = readBooksCsv(goodreads, now);
  ok(gr.source === 'goodreads' && gr.rows.length === 4 && gr.skipped === 0, 'se reconoce la exportación de Goodreads');
  const [mist, dune, rebeca, tunel] = gr.rows;
  ok(mist.title === 'The Final Empire' && mist.series?.name === 'Mistborn' && mist.isbn === '9780765311788', 'título sin la saga y el ISBN sin el «=""»');
  ok(mist.status === 'terminado' && mist.rating === 5 && mist.endedAt?.startsWith('2023-05-14') && mist.pages === 541 && mist.year === 2006, 'leído, con nota, fecha, páginas y año');
  ok(mist.tags.join() === 'Fantasy,Favorites' && mist.notes === 'Genial.\nDe lo mejor', 'estanterías como etiquetas y reseña sin HTML');
  ok(dune.status === 'leyendo' && dune.rating === null && dune.year === 1965 && dune.tags.length === 0, 'leyendo, con el año de la obra original');
  ok(rebeca.status === 'pendiente' && rebeca.toRead, '«to-read» es un «Quiero leer»');
  ok(tunel.status === 'abandonado' && tunel.notes === 'Muy oscuro' && tunel.rating === 2, 'la estantería «dnf» es un abandonado, con sus notas privadas');

  let lib = emptyLibrary('Ana');
  lib = addBook(lib, { title: 'Dune', author: 'Frank Herbert' }).library;
  const res = importBooks(lib, gr.rows, { toRead: 'deseos' }, now);
  ok(res.repeated === 1 && res.added.terminado === 1 && res.added.abandonado === 1 && res.wishes === 1 && res.added.pendiente === 0, 'no repite los que ya tienes y los «Quiero leer» van a deseos');
  const m = res.library.books.find((b) => b.title === 'The Final Empire')!;
  ok(m.cover === 'https://covers.openlibrary.org/b/isbn/9780765311788-L.jpg?default=false' && m.series?.number === 1 && m.addedAt.startsWith('2023-01-02'), 'portada por ISBN, saga y fecha de alta');
  ok(res.library.wishes[0]?.title === 'Rebeca', 'el deseo, en la lista de deseos');
  ok(yearStats(res.library, 2023).finished.length === 1 && yearStats(res.library, 2027).finished.length === 0, 'cada lectura cuenta en su año, no en el de la importación');
  const shelf = importBooks(emptyLibrary('Ana'), gr.rows, { toRead: 'estanteria' }, now);
  ok(shelf.added.pendiente === 1 && shelf.added.leyendo === 1 && shelf.wishes === 0, 'o a la estantería, por leer');
  const reading = shelf.library.books.find((b) => b.title === 'Dune')!;
  ok(reading.via === 'elegido' && reading.startedAt !== null && drawnBook(shelf.library) === undefined, 'lo que lees entra como elegido, sin ocupar la ruleta');
  ok(importBooks(res.library, gr.rows, { toRead: 'deseos' }, now).repeated === 4, 'importar dos veces no duplica nada');
  ok(parseLibrary(JSON.parse(JSON.stringify(res.library))).books.length === res.library.books.length, 'lo importado pasa la validación de las copias');

  // Una hoja propia, en español.
  const mine = readBooksCsv(
    'Título;Autor;Páginas;Estado;Nota;Saga;Tomo;Género;Fecha de lectura\nNiebla;Unamuno;220;Leído;4;;;Novela;03/02/2021\n;Sin título;;;;;;;\nEl nombre del viento;Patrick Rothfuss;880;por leer;;Crónica del asesino de reyes;1;Fantasía;\nLa sombra;;;deseo;;;;;',
    now,
  );
  ok(mine.source === 'csv' && mine.rows.length === 3 && mine.skipped === 1, 'una hoja propia, saltándose las filas sin título');
  ok(mine.rows[0].status === 'terminado' && mine.rows[0].rating === 4 && mine.rows[0].genre === 'Novela' && mine.rows[0].endedAt?.startsWith('2021-02-03'), 'columnas en español');
  ok(mine.rows[1].series?.name === 'Crónica del asesino de reyes' && mine.rows[1].series.number === 1 && !mine.rows[1].toRead, 'saga y tomo en sus columnas; «por leer» va a la estantería');
  ok(mine.rows[2].status === 'deseo', 'el estado «deseo»');
  ok(readBooksCsv('Title,Date Read\nA,2020-01-01\nB,', now).rows.map((r) => r.status).join() === 'terminado,pendiente', 'sin estado: leído si tiene fecha de lectura');
  throws(() => readBooksCsv('Autor,Páginas\nX,10', now), 'sin columna de título no se puede importar');
  throws(() => readBooksCsv('Título', now), 'un CSV solo con la cabecera no importa nada');
}

// --- Tema propio y orden del inicio ---
{
  ok(cleanHex('#EC4899') === '#ec4899' && cleanHex('rojo') === null && cleanHex('#fff') === null, 'el color propio es un hex de 6 cifras');
  for (const c of ['#ec4899', '#ffff00', '#000000', '#ffffff', '#1e90ff', '#808080']) {
    const p = paletteFor(c);
    const hexes = [...Object.values(p.both), ...Object.values(p.light)].filter((v) => v.startsWith('#'));
    ok(hexes.every((v) => /^#[0-9a-f]{6}$/.test(v)), `la paleta de ${c} son colores válidos`);
    ok(contrast(p.light['--accent-text'], '#ffffff') >= 4.5, `el texto con acento de ${c} se lee sobre blanco`);
    ok(contrast(p.light['--ink'], p.light['--bg']) >= 7, `el texto de ${c} se lee sobre el fondo`);
  }
  const css = paletteCss('#1e90ff');
  ok(css.startsWith(":root[data-theme='propio']{--accent:") && css.includes(":not([data-mode='dark'])"), 'los acentos valen en el modo noche; las superficies solo en claro');
  ok(!/--bg:/.test(css.split(':not(')[0]), 'el fondo del modo noche no se pisa');

  const own = parseLook({ theme: 'propio', custom: '#1E90FF', sections: ['estanteria', 'cita', 'cita', 'raro'], hidden: ['cita', 'estanteria', 'raro'] });
  ok(own.theme === 'propio' && own.custom === '#1e90ff', 'se lee el tema propio con su color');
  ok(own.sections.join() === 'lectura,estanteria,cita,resumen', 'el orden guardado, sin repetidas ni raras, y las que falten en su sitio');
  ok(own.hidden.join() === 'cita', 'la estantería no se puede esconder');
  ok(parseLook({ theme: 'propio', custom: 'azul' }).custom === DEFAULT_LOOK.custom, 'un color raro vuelve al de siempre');
  ok(moveSection(DEFAULT_LOOK.sections, 'resumen', -1).join() === 'lectura,resumen,cita,estanteria', 'subir una sección');
  ok(moveSection(DEFAULT_LOOK.sections, 'lectura', -1) === DEFAULT_LOOK.sections, 'la primera no sube más');
}

// --- Curiosidades de Wikipedia ---
{
  const ss = splitSentences('J. R. R. Tolkien nació en 1892. Vivió en Oxford con el Sr. Lewis (m. 1963). Fin');
  ok(ss[0] === 'J. R. R. Tolkien nació en 1892.' && ss.length === 3, `las iniciales no cortan frases (${JSON.stringify(ss)})`);
  ok(ss[2] === 'Fin', 'la última frase, aunque no lleve punto');

  const text = [
    'Rebeca (título original Rebecca) es una novela de Daphne du Maurier publicada en 1938.\u200b Fue un gran éxito.',
    '== Argumento ==',
    'La novela está narrada por una joven cuyo nombre nunca se revela a lo largo de todo el libro.',
    'Esta frase no se entiende sin la anterior porque habla de algo que no se ha dicho todavía aquí.',
    '== Recepción ==',
    'En Estados Unidos ganó el National Book Award como novela favorita de 1938, y se adaptó al cine.',
    'Lista corta sin punto',
    '== Obras ==',
    'Rebeca (Rebecca, 1938), trad. de Fulano, publicada por una editorial en 1940 y reeditada.',
    '=== Novelas ===',
    'Mi prima Raquel (My Cousin Rachel, 1951), trad. de Mengano, publicada por otra editorial.',
    '== Referencias ==',
    'Du Maurier, D. (1938). Rebecca. Londres: Gollancz. Una referencia larga que acaba en punto.',
  ].join('\n');
  const f = extractFacts(text);
  ok(f.summary.startsWith('Rebeca (título original') && f.summary.endsWith('Fue un gran éxito.'), 'el resumen es el primer párrafo, sin espacios invisibles');
  ok(f.facts[0]?.startsWith('En Estados Unidos ganó'), 'la curiosidad con premios y cifras va primero');
  ok(f.facts.some((x) => x.includes('nunca se revela')), 'entran frases sueltas del artículo');
  ok(!f.facts.some((x) => x.startsWith('Esta frase')), 'fuera las frases que necesitan contexto');
  ok(!f.facts.some((x) => /trad\.|Gollancz|Lista corta/.test(x)), 'fuera listas de obras (y sus subsecciones), referencias y líneas sueltas');

  const hits = ['Daphne du Maurier', 'Rebeca (novela)', 'Rebeca', 'Anexo:Obras de Daphne du Maurier'].map((title) => ({ title, lang: 'es' as const }));
  const book = rankHits(hits, 'Rebeca', true);
  ok(book[0].title === 'Rebeca (novela)', 'para un libro gana el artículo «(novela)» con su nombre');
  ok(!book.some((h) => h.title.startsWith('Anexo')), 'los anexos no se ofrecen');
  ok(rankHits(hits, 'Daphne du Maurier')[0].title === 'Daphne du Maurier', 'para el autor gana su artículo');
}

// --- Logros ---
{
  const at = (iso: string) => new Date(iso);
  let r = emptyLibrary('Ana');
  const ach = (lib: typeof r, id: string) => achievements(lib, at('2027-06-10T12:00:00')).find((a) => a.id === id)!;
  ok(ach(r, 'leidos').level === 0 && ach(r, 'leidos').progress === 0, 'sin libros no hay logros');
  for (let i = 0; i < 12; i++) r = addBook(r, { title: `Libro ${i}`, author: i % 2 ? 'Ana' : 'Luis', pages: i === 0 ? 600 : 100 }).library;
  ok(ach(r, 'anadidos').level === 2 && ach(r, 'anadidos').next?.at === 25, '12 libros añadidos: 1 y 10 conseguidos, el siguiente es 25');
  const before = r;
  for (const b of r.books.slice(-5)) {
    r = start(r, b.id, at('2027-06-01T09:00:00')).library;
    r = finish(r, b.id, 'terminado', { rating: 4 }, at('2027-06-02T09:00:00'));
  }
  const leidos = ach(r, 'leidos');
  ok(leidos.level === 2 && leidos.valueText === '5 libros leídos', '5 terminados: logros de 1 y 5 libros');
  ok(Math.abs(leidos.progress - 0) < 1e-9 && leidos.next?.at === 10, 'la barra cuenta desde el último escalón');
  ok(ach(r, 'tochos').level === 1 && ach(r, 'paginas').value === 1000, 'un libro de 600 páginas es un tocho y las páginas suman');
  ok(ach(r, 'autores').value === 2, 'los autores se cuentan sin repetir');
  const fresh = newUnlocks(before, r, at('2027-06-10T12:00:00'));
  ok(fresh.some((u) => u.text === '5 libros leídos') && !fresh.some((u) => u.text === '1 libro leído'), 'de cada familia se avisa solo del escalón más alto');
  ok(newUnlocks(r, r).length === 0, 'sin cambios no hay logros nuevos');
  r = setGoal(r, 2027, 5);
  ok(ach(r, 'retos').level === 1, 'reto del año cumplido');
  const nuevo = r.books.find((b) => b.status === 'pendiente')!;
  r = start(r, nuevo.id, at('2027-06-03T09:00:00')).library;
  r = startTimer(r, nuevo.id, at('2027-06-03T10:00:00'));
  r = stopTimer(r, at('2027-06-03T11:30:00'));
  ok(ach(r, 'horas').value === 1.5 && ach(r, 'horas').level === 1, 'hora y media con el cronómetro: logro de la primera hora');
}

if (failures) {
  console.error(`\n${failures} de ${checks} comprobaciones fallaron`);
  process.exit(1);
}
console.log(`✓ ${checks} comprobaciones correctas`);
