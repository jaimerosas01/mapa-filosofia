# Contrato de la biblioteca: un libro, un Markdown

Los libros viven en el repo privado `biblioteca-datos`, en `libros/<id>.md`. La web (`web/biblioteca/`) los lee y los guarda con la API de GitHub; también se pueden editar a mano. Solo Claude Code cambia este fichero.

**Nada de ese repo se copia a este**, que es público: hay préstamos, compras y citas de traducciones.

## Forma

```yaml
---
titulo: Diálogos I
autores: [Platón]
traductores: [J. Calonge Ruiz]
editorial: Gredos
coleccion: Biblioteca Clásica Gredos
isbn: "9788424900816"
anio: 1981
paginas:
idioma: es
area: filosofía
etiquetas: [Grecia]
portada: https://covers.openlibrary.org/b/id/10230879-M.jpg
comprado: 2026-12-01
ubicacion: Salón, balda 2
prestado: { a: Ana, desde: 2026-12-10 }
obras:
  - titulo: Laques
    estado: leído
    inicio: 2026-11-01
    fin: 2026-11-04
    valoracion: 4
    nota: Laques
    citas:
      - texto: Una frase.
        pagina: 12
---
Qué me gustó. Texto libre.
```

## Reglas

- **Solo `titulo` es obligatorio.** Un campo ausente y uno vacío son lo mismo.
- **`id`**: el nombre del fichero. La web lo crea con autor y título (regla de ids de `vault.md`) y no cambia aunque cambie el título.
- **Las fechas** van como `AAAA-MM-DD`; a mano valen también `2025` o `2025-03`.
- **`isbn`** va entre comillas. Sin guiones al guardar.
- **`autores`, `traductores` y `etiquetas`** son listas; un texto suelto vale como lista de uno.
- **`portada`**: dirección `https` de covers.openlibrary.org o books.google.com. Sin ella se prueba la de Open Library para el ISBN y, si no hay, se dibuja una con el título.
- **`obras`**: un volumen puede llevar varias. Si falta, el libro tiene una sola obra, pendiente y con su mismo título.
- **`estado`**: `pendiente`, `leyendo`, `leído`, `abandonado` o `consulta`.
- **`valoracion`**: de 1 a 5.
- **`nota`**: el nombre de la nota de la obra en el vault.
- **Los campos que no están aquí se conservan** al guardar desde la web. Los comentarios de YAML se pierden.

## Estado

- **Si la obra tiene nota en el vault, manda el estado de la nota.** Se lee de `web/datos.json`, así que cambia al volver a ejecutar `generar.py`. Si la nota aún no está ahí, vale el del libro.
- **El estado del libro no se guarda:** es el primero que tenga alguna de sus obras en este orden: leyendo, pendiente, consulta, abandonado, leído.

## Conceptos y mapa

- **Los conceptos de una obra** son los de su nota en el vault, leídos de `web/datos.json`.
- **El mapa** marca a los autores con obras pendientes. Forma de lo que recibe: «Lecturas» en `datos.md`.

## Cifras

- **Un libro está leído** cuando lo están todas sus obras, y cuenta en el año en que se terminó la última. Si a alguna le falta `fin`, queda «sin fecha».
- **Las páginas** son las de los libros leídos enteros.
- **Esperan en la estantería** los libros con todas sus obras pendientes, desde `comprado`.

## Errores

- Un fichero que no se puede leer se muestra como error en el listado y no afecta a los demás.
- Un valor que no encaja (un número mal escrito, un estado desconocido) avisa en la ficha y cuenta como vacío.
- Al guardar se envía la versión que se leyó. Si el fichero ha cambiado entretanto, GitHub lo rechaza y no se pisa nada.
