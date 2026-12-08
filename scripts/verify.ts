/**
 * Comprueba las reglas de la biblioteca sin abrir la app:
 *   - alta de libros, repetidos y libros ya leídos
 *   - el sorteo solo elige entre los pendientes no excluidos y es uniforme
 *   - con un libro en lectura no se puede sortear otro hasta terminarlo o abandonarlo
 *   - puntuación y notas opcionales al cerrar
 *   - progreso por páginas, citas favoritas, reto anual y estadísticas del año
 *   - importación de copias rotas o con varios libros en lectura
 * Uso: npm run verify
 */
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
  backToPending,
  currentBook,
  draw,
  drawCandidates,
  emptyLibrary,
  findDuplicate,
  finish,
  LibraryError,
  markRead,
  parseLibrary,
  removeBook,
  stats,
  updateBook,
  visibleBooks,
} from '../src/engine/library';
import { formatIsbn, isbn10to13, looksLikeIsbn, normalizeIsbn } from '../src/engine/isbn';
import type { Library } from '../src/types';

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

// --- Bloqueo mientras se lee ---
const first = draw(lib, [], () => 0);
lib = first.library;
ok(currentBook(lib)?.id === first.book.id, 'el libro sorteado pasa a leyendo');
ok(currentBook(lib)?.startedAt !== null, 'se guarda la fecha de inicio');
ok(drawCandidates(lib).length === 4, 'el que se lee ya no es candidato');
throws(() => draw(lib), 'no se puede sortear con un libro en lectura');
throws(() => finish(lib, drawCandidates(lib)[0].id, 'terminado'), 'solo se cierra el libro en lectura');

// Terminar sin puntuación ni notas (opcionales)
lib = finish(lib, first.book.id, 'terminado');
let closed = lib.books.find((b) => b.id === first.book.id)!;
ok(closed.status === 'terminado' && closed.rating === null && closed.notes === '', 'se puede terminar sin puntuar ni escribir');
ok(currentBook(lib) === undefined, 'tras terminar no hay lectura en curso');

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
ok(currentBook(lib) === undefined, 'quitar el libro en lectura desbloquea el sorteo');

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
ok(repaired.books.filter((b) => b.status === 'leyendo').length === 1, 'nunca más de un libro en lectura');
ok(currentBook(repaired)?.title === 'Dos', 'se queda en lectura el más reciente');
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

if (failures) {
  console.error(`\n${failures} de ${checks} comprobaciones fallaron`);
  process.exit(1);
}
console.log(`✓ ${checks} comprobaciones correctas`);
