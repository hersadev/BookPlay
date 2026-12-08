/**
 * Comprueba las reglas de la biblioteca sin abrir la app:
 *   - alta de libros, repetidos y libros ya leídos
 *   - el sorteo solo elige entre los pendientes no excluidos y es uniforme
 *   - con un libro en lectura no se puede sortear otro hasta terminarlo o abandonarlo
 *   - otra oportunidad: el sorteado vuelve a «por leer» y sale otro distinto
 *   - puntuación y notas opcionales al cerrar
 *   - progreso por páginas, citas favoritas, reto anual y estadísticas del año
 *   - importación de copias rotas o con varios libros en lectura
 *   - etiquetas, préstamos y lista de deseos
 *   - filtros rápidos del sorteo (cortos, autor, los que más esperan) y sorteo ponderado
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
  currentBook,
  draw,
  drawCandidates,
  drawChances,
  drawWeight,
  filterDraw,
  authorsOf,
  MAX_DRAW_WEIGHT,
  SHORT_BOOK,
  DRAW_CHANCES,
  redraw,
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
  ok(currentBook(t3.library)?.id === t3.book.id && drawCandidates(t3.library).length === 4, 'el tercero se queda en lectura');
  const solo = draw(lib, ids.slice(1));
  throws(() => redraw(solo.library, ids.slice(1)), 'sin más libros no hay otra oportunidad');
  ok(currentBook(solo.library)?.id === solo.book.id, 'y el sorteado se queda');
}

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
const full = { ...lent, books: tagged.books.concat(lent.books), wishes: wl.wishes };
ok(JSON.stringify(parseLibrary(JSON.parse(JSON.stringify(full)))) === JSON.stringify(full), 'exportar e importar con etiquetas, préstamos y deseos');
const old = parseLibrary({ owner: 'Ana', books: [{ title: 'Viejo', status: 'leyendo', loan: { to: 'Marta', since: '2026-01-01' } }, { title: 'Otro', tags: 'no', loan: { to: '' } }] });
ok(old.wishes.length === 0 && old.books.every((b) => Array.isArray(b.tags)), 'copias antiguas sin etiquetas ni deseos se cargan');
ok(old.books[0].loan === null, 'el libro en lectura no puede estar prestado');
ok(old.books[1].loan === null && old.books[1].tags.length === 0, 'préstamos y etiquetas rotos se descartan');
const wishIds = parseLibrary({ owner: 'Ana', books: [{ id: 'x', title: 'A' }], wishes: [{ id: 'x', title: 'B' }, { title: '' }, null] });
ok(wishIds.wishes.length === 1 && wishIds.wishes[0].id !== 'x', 'los deseos no comparten id con los libros');

// --- Filtros rápidos y sorteo ponderado ---
{
  const now = new Date('2027-06-01T12:00:00');
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  let q: Library = emptyLibrary('Ana');
  q = addBook(q, { title: 'Corto', author: 'Ana María Matute', pages: 120 }, ago(10)).library;
  q = addBook(q, { title: 'Justo', author: 'ana maria matute', pages: SHORT_BOOK }, ago(400)).library;
  q = addBook(q, { title: 'Largo', author: 'Galdós', pages: 900 }, ago(800)).library;
  q = addBook(q, { title: 'Sin páginas', author: '' }, ago(5000)).library;
  const pool = drawCandidates(q);
  // Los libros nuevos van delante: se comparan los títulos ordenados.
  const names = (bs: { title: string }[]) => bs.map((b) => b.title).sort().join('|');
  ok(names(filterDraw(pool, { short: true }, now)) === 'Corto|Justo', 'cortos: hasta SHORT_BOOK páginas y sin los que no tienen páginas');
  ok(names(filterDraw(pool, { author: 'ANA MARÍA MATUTE' }, now)) === 'Corto|Justo', 'por autor sin mirar mayúsculas ni tildes');
  ok(names(filterDraw(pool, { waiting: true }, now)) === 'Justo|Largo|Sin páginas', 'los que llevan más de un año esperando');
  ok(names(filterDraw(pool, { short: true, waiting: true }, now)) === 'Justo', 'los filtros se suman');
  ok(filterDraw(pool, {}, now).length === 4, 'sin filtros entran todos');
  const au = authorsOf(pool);
  ok(au.length === 2 && au[0].name === 'Ana María Matute' && au[0].count === 2 && au[1].name === 'Galdós', 'autores agrupados y sin anónimos');

  const byTitle = (t: string) => pool.find((b) => b.title === t)!;
  ok(drawWeight(byTitle('Corto'), ago(10)) === 1, 'un libro recién llegado pesa 1');
  ok(Math.abs(drawWeight(byTitle('Justo'), now) - (1 + 400 / 365)) < 1e-9, 'el peso crece con los días de espera');
  ok(drawWeight(byTitle('Sin páginas'), now) === MAX_DRAW_WEIGHT, 'el peso tiene un tope');
  const flat = drawChances(pool, false, now);
  ok([...flat.values()].every((p) => Math.abs(p - 0.25) < 1e-9), 'sin ponderar, todos igual');
  const weighted = drawChances(pool, true, now);
  ok(Math.abs([...weighted.values()].reduce((a, p) => a + p, 0) - 1) < 1e-9, 'las probabilidades suman 1');
  ok(weighted.get(byTitle('Sin páginas').id)! > weighted.get(byTitle('Corto').id)!, 'el que más espera tiene más probabilidad');

  // Uno nuevo (peso 1) contra uno que espera desde hace años (peso 3): 25 % y 75 %.
  let duo: Library = emptyLibrary('Ana');
  duo = addBook(duo, { title: 'Nuevo' }, now).library;
  duo = addBook(duo, { title: 'Viejo' }, ago(3000)).library;
  const old = duo.books.find((b) => b.title === 'Viejo')!.id;
  let olds = 0;
  for (let i = 0; i < N; i++) if (draw(duo, [], undefined, now, true).book.id === old) olds++;
  ok(Math.abs(olds / N - 0.75) < 0.02, `ponderado: el que espera sale ~75 % (${((olds / N) * 100).toFixed(1)} %)`);
  let unweighted = 0;
  for (let i = 0; i < N; i++) if (draw(duo, [], undefined, now).book.id === old) unweighted++;
  ok(Math.abs(unweighted / N - 0.5) < 0.02, 'sin ponderar sigue siendo al 50 %');
  // En la lista va primero el último añadido (Viejo, peso 3) y luego Nuevo (peso 1).
  ok(draw(duo, [], () => 0.999999999, now, true).book.title === 'Nuevo', 'ponderado: rand cercano a 1 no se sale del array');
  ok(draw(duo, [], () => 0.7, now, true).book.title === 'Viejo', 'ponderado: el viejo ocupa los 3/4 primeros');
  ok(draw(duo, [old], undefined, now, true).book.title === 'Nuevo', 'ponderado respeta las exclusiones');
  const first = draw(duo, [], () => 0, now, true);
  ok(first.book.title === 'Viejo' && redraw(first.library, [], () => 0, now, true).book.title === 'Nuevo', 'otra oportunidad ponderada no repite');
}

if (failures) {
  console.error(`\n${failures} de ${checks} comprobaciones fallaron`);
  process.exit(1);
}
console.log(`✓ ${checks} comprobaciones correctas`);
