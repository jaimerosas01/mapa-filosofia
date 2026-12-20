// Ejecutar con: node --test tests/*.test.mjs
// js-yaml se baja del mismo CDN que la web y se comprueba con la misma huella.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { deGoogle, deOpenLibrary } from "../web/biblioteca/isbn.js";
import {
  autorDelMapa, claveIsbn, conceptosDe, escribirLibro, estadisticas, estadoObra, exportarLecturas, filtrar, idNuevo, isbnValido, leerLibro, libroNuevo, limpiarIsbn, mesesDesde, portadaDe,
  resumenEstado,
} from "../web/biblioteca/modelo.js";
import { EJEMPLO } from "../web/biblioteca/ejemplo.js";

const html = await readFile(new URL("../web/biblioteca/index.html", import.meta.url), "utf8");
const [, url, huella] = /src="(https:[^"]+js-yaml[^"]+)" integrity="sha384-([^"]+)"/.exec(html);
const codigo = await (await fetch(url)).text();
assert.equal(createHash("sha384").update(codigo).digest("base64"), huella, "la huella de js-yaml no coincide");
const contexto = {};
vm.runInThisContext(`(function (exports, module) {${codigo}\n})`)(contexto, { exports: contexto });
const yaml = contexto;

const leer = (cabecera, notas = "") => leerLibro(`---\n${cabecera}\n---\n${notas}`, yaml);

test("un libro mínimo tiene una obra pendiente con su mismo título", () => {
  const l = leer("titulo: Ética a Nicómaco");
  assert.equal(l.obras.length, 1);
  assert.equal(l.obras[0].titulo, "Ética a Nicómaco");
  assert.equal(l.obras[0].estado, "pendiente");
  assert.deepEqual(l.avisos, []);
});

test("las fechas se quedan como texto y un valor suelto vale como lista", () => {
  const l = leer("titulo: X\nautores: Platón\ncomprado: 2026-12-01\nobras:\n  - estado: Leido\n    fin: 2025");
  assert.equal(l.comprado, "2026-12-01");
  assert.deepEqual(l.autores, ["Platón"]);
  assert.equal(l.obras[0].estado, "leído");
  assert.equal(l.obras[0].fin, "2025");
});

test("lo que no encaja avisa y no rompe el libro", () => {
  const l = leer("titulo: X\npaginas: muchas\nobras:\n  - estado: a medias\n    valoracion: 9");
  assert.equal(l.avisos.length, 3);
  assert.equal(l.obras[0].estado, "pendiente");
});

test("un fichero roto da un error con su línea", () => {
  assert.throws(() => leer("titulo: X\nautores: [a"), /línea/);
  assert.throws(() => leer("autores: [a]"), /titulo/);
  assert.throws(() => leerLibro("sin cabecera", yaml), /---/);
});

test("escribir y volver a leer conserva todo, también los campos desconocidos", () => {
  const l = leer(`titulo: "2001: una odisea"
autores: [Arthur C. Clarke]
isbn: "9788424900816"
prestado: { a: Ana, desde: 2026-12-01 }
color: azul
obras:
  - titulo: Uno
    estado: leído
    capitulo: 3
    citas:
      - texto: |
          Primera línea: con dos puntos
          ---
          "comillas" # y almohadilla
        pagina: 12`, "Me gustó\n\n---\n\nmucho\n");
  const texto = escribirLibro(l, yaml);
  assert.deepEqual(leerLibro(texto, yaml), l);
  assert.equal(escribirLibro(leerLibro(texto, yaml), yaml), texto);
  assert.equal(l.otros.color, "azul");
  assert.equal(l.obras[0].otros.capitulo, 3);
  assert.match(texto, /^editorial:$/m);
  for (const ejemplo of Object.values(EJEMPLO)) {
    const libro = leerLibro(ejemplo, yaml);
    assert.deepEqual(libro.avisos, []);
    assert.deepEqual(leerLibro(escribirLibro(libro, yaml), yaml), libro);
  }
});

test("ISBN: validación, ceros perdidos y equivalencia entre 10 y 13", () => {
  assert.ok(isbnValido("9788424900816"));
  assert.ok(isbnValido("8424900812"));
  assert.ok(isbnValido("080442957X"));
  assert.ok(!isbnValido("9788424900817"));
  assert.ok(!isbnValido(""));
  assert.equal(limpiarIsbn("978-84-249-0081-6"), "9788424900816");
  assert.equal(leer("titulo: X\nisbn: 0192834274").isbn, "0192834274");
  assert.equal(claveIsbn("9788424900816"), claveIsbn("84-249-0081-2"));
});

test("el estado de la nota manda sobre el del libro", () => {
  const mapa = [{ id: "laques", titulo: "Laques", estado: "Leído" }];
  const l = leer('titulo: D\nobras:\n  - titulo: Laques\n    nota: "[[Laques]]"\n  - titulo: Ion');
  assert.deepEqual(estadoObra(l.obras[0], mapa), { estado: "leído", deObsidian: true });
  assert.deepEqual(estadoObra(l.obras[0], []), { estado: "pendiente", deObsidian: false });
  assert.deepEqual(resumenEstado(l, mapa), { estado: "pendiente", estados: ["leído", "pendiente"], leidas: 1, total: 2 });
});

test("filtros y búsqueda sin tildes, también por obra e ISBN con guiones", () => {
  const libros = Object.entries(EJEMPLO).map(([id, t]) => ({ id, libro: leerLibro(t, yaml) }));
  libros[0].libro.isbn = "9788424900816";
  const ids = (f) => filtrar(libros, f).map((l) => l.id.split("-")[0]);
  assert.deepEqual(ids({}), ["platon", "aristoteles", "feynman"]);
  assert.deepEqual(ids({ texto: "PLATON protagoras" }), ["platon"]);
  assert.deepEqual(ids({ texto: "978-84-249" }), ["platon"]);
  assert.deepEqual(ids({ estado: "leído" }), ["platon", "feynman"]);
  assert.deepEqual(ids({ estado: "prestado" }), ["feynman"]);
  assert.deepEqual(ids({ area: "filosofía", etiqueta: "ética" }), ["aristoteles"]);
});

test("los ids no se repiten y salen limpios", () => {
  const l = { ...libroNuevo(), titulo: "Diálogos I", autores: ["Platón"] };
  assert.equal(idNuevo(l, new Set()), "platon-dialogos-i");
  assert.equal(idNuevo(l, new Set(["platon-dialogos-i"])), "platon-dialogos-i-2");
  assert.equal(idNuevo({ ...l, titulo: "論語", autores: [] }, new Set()), "libro");
});

test("catálogos: Open Library y Google Books", () => {
  const ol = { "ISBN:1": { details: { title: "Dia\u0301logos", authors: [{ name: "Plato" }], publishers: ["Gredos"],
    series: ["Biblioteca cla\u0301sica Gredos ;", "37"], publish_date: "1981", languages: [{ key: "/languages/spa" }] } } };
  assert.deepEqual(deOpenLibrary(ol, "1"), { titulo: "Diálogos", autores: ["Platón"], editorial: "Gredos",
    coleccion: "Biblioteca clásica Gredos", anio: 1981, paginas: null, idioma: "es", portada: "" });
  assert.equal(deOpenLibrary({}, "1"), null);
  assert.equal(deGoogle({ totalItems: 0 }), null);
  assert.equal(deGoogle({ items: [{ volumeInfo: { title: "A", subtitle: "b", publishedDate: "2001-02" } }] }).anio, 2001);
});

test("cifras: cuándo está leído un libro, en qué año y quién espera", () => {
  const libros = [
    "titulo: A\npaginas: 100\nautores: [X, Y]\nobras:\n  - { titulo: 1, estado: leído, fin: 2024-12-30 }\n  - { titulo: 2, estado: leído, fin: 2025-01-02 }",
    "titulo: B\nautores: X\narea: física\nobras: [{ estado: leído, fin: 2023 }]",
    "titulo: C\nobras: [{ estado: leído }]",
    "titulo: D\ncomprado: 2026-01-31",
    "titulo: E\nobras: [{ titulo: 1, estado: leído }, { titulo: 2 }]",
    "titulo: F",
  ].map((t, i) => ({ id: String(i), libro: leer(t) }));
  const e = estadisticas(libros, [], "2026-03-30");
  assert.deepEqual([e.libros, e.leidos, e.obrasLeidas, e.sinFecha, e.paginas, e.sinPaginas], [6, 3, 5, 1, 100, 2]);
  assert.deepEqual(e.porAnio.map((a) => [a.anio, a.libros]), [[2023, 1], [2024, 0], [2025, 1]]);
  assert.deepEqual(e.pendientes.map((p) => [p.libro.titulo, p.meses]), [["D", 1], ["F", null]]);
  assert.deepEqual(e.autores, [{ nombre: "X", n: 2 }, { nombre: "Y", n: 1 }, { nombre: null, n: 4 }]);
  assert.deepEqual(estadisticas([], [], "2026-03-30").porAnio, []);
  assert.equal(mesesDesde("2025", "2026-03-30"), null);
  assert.equal(mesesDesde("2027-01-01", "2026-03-30"), null);
});

test("portadas: solo de sitios permitidos, y por ISBN si no hay", () => {
  assert.equal(portadaDe(leer("titulo: X\nportada: https://malo.example/a.jpg")), null);
  assert.equal(portadaDe(leer("titulo: X")), null);
  assert.match(portadaDe(leer('titulo: X\nisbn: "9788424900816"')), /isbn\/9788424900816-M/);
  assert.match(portadaDe(leer("titulo: X\nportada: https://covers.openlibrary.org/b/id/1-M.jpg")), /id\/1-M/);
});

test("mapa: autores que se escriben de otra forma, lecturas y conceptos", async () => {
  const mapa = JSON.parse(await readFile(new URL("../web/datos.json", import.meta.url), "utf8"));
  const casos = { Kant: "kant", "Immanuel Kant": "kant", "José Ortega y Gasset": "ortega-y-gasset", "Tomás de Aquino": "santo-tomas-de-aquino",
    "Agustín de Hipona": "san-agustin", "Simone de Beauvoir": "beauvoir", "Richard P. Feynman": null, "": null };
  for (const [nombre, id] of Object.entries(casos)) assert.equal(autorDelMapa(nombre, mapa.autores), id, nombre);

  const libro = leer("titulo: D\nautores: [Platón]\nprestado: Ana\nobras:\n  - { titulo: Laques, nota: Laques, estado: pendiente }\n  - { titulo: Fedro, fin: 2026-01-02 }");
  const filas = exportarLecturas([{ id: "d", libro }], mapa);
  assert.deepEqual(filas[1], { autores: ["Platón"], autoresMapa: ["platon"], obra: "Fedro", obraMapa: "fedro", fecha: "2026-01-02", estado: "pendiente", libro: "d" });
  assert.equal(filas[0].estado, "leído");
  assert.ok(!JSON.stringify(filas).includes("Ana"));
  assert.ok(conceptosDe(libro.obras[0], mapa).some((c) => c.nombre === "Andreia" && c.idea));
  assert.deepEqual(conceptosDe(libro.obras[1], mapa), []);
  assert.deepEqual(exportarLecturas([{ id: "d", libro }], null)[0].autoresMapa, []);
});
