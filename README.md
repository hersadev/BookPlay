# BookPlay

Una estantería para los libros que tienes en papel. Escribes el título, la app busca la portada y lo
coloca en tu estantería. Cuando no sabes qué leer, el azar elige por ti.

**Pruébala:** https://hersadev.github.io/BookPlay/

## Qué hace

- **Tu biblioteca, con tu nombre.** La primera vez te pregunta cómo te llamas y monta «La biblioteca de…».
- **Añadir libros con portada.** Busca en Open Library (con preferencia por ediciones en español) y,
  si hay cupo, en Google Books. Eliges la portada de tu edición o te inventa una pastel con el título.
  Puedes marcar los libros que ya habías leído para que no entren en el sorteo.
- **Decidir la siguiente lectura al azar** entre todos tus libros por leer. Antes de sortear puedes
  dejar fuera los que no te apetezcan *esa vez*; la próxima vez vuelven a entrar todos.
- **Un libro cada vez.** El libro que sale pasa a «leyendo» y no se puede sortear otro hasta
  marcarlo como **terminado** o **abandonado**.
- **Puntuación y notas** (opcionales) al cerrar un libro, terminado o abandonado. Se pueden editar después.
- Filtros (por leer, leyendo, leídos, abandonados), búsqueda y orden por título, autor o puntuación.
- **Copia de seguridad.** Los datos se guardan en el navegador (`localStorage`). Desde el menú ⋯
  puedes exportarlos a un JSON e importarlos en otro dispositivo.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5176
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción en `dist/` |
| `npm run preview` | Sirve el build para probarlo |
| `npm run typecheck` | Comprueba los tipos |
| `npm run verify` | Prueba las reglas: sorteo, exclusiones, bloqueo, cierre e importación |

## Estructura

- `src/engine/library.ts`: reglas de la biblioteca, sin React (sorteo, estados, validación de copias).
- `src/services/covers.ts`: búsqueda de portadas.
- `src/services/storage.ts`: guardado local, exportar e importar.
- `src/components/`: pantallas y diálogos.
- `scripts/verify.ts`: comprobaciones de las reglas.

## Despliegue

Cada push a `main` pasa los tipos y `verify`, construye y publica en GitHub Pages
(`.github/workflows/deploy.yml`).
