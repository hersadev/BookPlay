/**
 * Comprueba las reglas de la biblioteca sin abrir la app:
 *   - alta de libros, repetidos y libros ya leídos
 *   - el sorteo solo elige entre los pendientes no excluidos y es uniforme
 *   - con un libro en lectura no se puede sortear otro hasta terminarlo o abandonarlo
 *   - puntuación y notas opcionales al cerrar
 *   - importación de copias rotas o con varios libros en lectura
 * Uso: npm run verify
 */
import {
  addBook,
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
ok(JSON.stringify(parseLibrary(JSON.parse(JSON.stringify(lib)))) === JSON.stringify(lib), 'exportar e importar da lo mismo');

if (failures) {
  console.error(`\n${failures} de ${checks} comprobaciones fallaron`);
  process.exit(1);
}
console.log(`✓ ${checks} comprobaciones correctas`);
