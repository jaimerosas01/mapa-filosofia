// El libro: leerlo de su Markdown, escribirlo, calcular su estado y filtrarlo.
// Contrato: contratos/biblioteca.md. Sin DOM ni red, para poder probarlo con node.

export const ESTADOS = ["pendiente", "leyendo", "leído", "abandonado", "consulta"];
// De varias obras con estados distintos, el que se enseña del libro es el primero que aparezca aquí.
const PRIORIDAD = ["leyendo", "pendiente", "consulta", "abandonado", "leído"];

const ORDEN_LIBRO = ["titulo", "autores", "traductores", "editorial", "coleccion", "isbn", "anio", "paginas",
  "idioma", "area", "etiquetas", "portada", "comprado", "ubicacion", "prestado", "obras"];
const ORDEN_OBRA = ["titulo", "estado", "inicio", "fin", "valoracion", "nota", "citas"];

/** Minúsculas, sin tildes y con guiones: la misma regla de ids que contratos/vault.md. */
export function aId(texto) {
  return String(texto ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

const aTexto = (v) => (v === null || v === undefined || typeof v === "object" ? "" : String(v).normalize("NFC").trim());
const aNulo = (v) => aTexto(v) || null;
const aLista = (v) => (Array.isArray(v) ? v : [v]).map(aTexto).filter(Boolean);
const esObjeto = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function aNumero(v, campo, avisos) {
  const texto = aTexto(v);
  if (!texto) return null;
  const n = Number(texto);
  if (Number.isInteger(n)) return n;
  avisos.push(`${campo}: «${texto}» no es un número`);
  return null;
}

/** Quita guiones y espacios. Un ISBN-10 sin comillas pierde sus ceros iniciales en YAML: se reponen. */
export function limpiarIsbn(v) {
  const isbn = aTexto(v).replace(/[\s-]/g, "").toUpperCase();
  return typeof v === "number" && isbn.length < 10 ? isbn.padStart(10, "0") : isbn;
}

export function isbnValido(isbn) {
  if (/^\d{13}$/.test(isbn)) {
    return [...isbn].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
  }
  if (/^\d{9}[\dX]$/.test(isbn)) {
    return [...isbn].reduce((s, c, i) => s + (c === "X" ? 10 : Number(c)) * (10 - i), 0) % 11 === 0;
  }
  return false;
}

/** El mismo libro con ISBN-10 o ISBN-13 da la misma clave. */
export function claveIsbn(isbn) {
  const limpio = limpiarIsbn(isbn);
  return limpio.length === 13 ? limpio.slice(3, 12) : limpio.slice(0, 9);
}

export function obraNueva(titulo = "") {
  return { titulo, estado: "pendiente", inicio: null, fin: null, valoracion: null, nota: null, citas: [], otros: {} };
}

export function libroNuevo() {
  return normalizar({ obras: [{}], idioma: "es" }, "");
}

function loDemas(crudo, conocidos) {
  return Object.fromEntries(Object.entries(crudo).filter(([clave]) => !conocidos.includes(clave)));
}

function normalizarObra(crudo, tituloLibro, avisos) {
  const o = esObjeto(crudo) ? crudo : { titulo: crudo };
  const titulo = aTexto(o.titulo) || tituloLibro;
  const pedido = aId(o.estado);
  const estado = ESTADOS.find((e) => aId(e) === pedido);
  if (pedido && !estado) avisos.push(`${titulo}: estado desconocido «${aTexto(o.estado)}»`);
  let valoracion = aNumero(o.valoracion, `${titulo}: valoracion`, avisos);
  if (valoracion !== null && (valoracion < 1 || valoracion > 5)) {
    avisos.push(`${titulo}: la valoración va de 1 a 5`);
    valoracion = null;
  }
  const citas = (Array.isArray(o.citas) ? o.citas : o.citas ? [o.citas] : [])
    .map((c) => (esObjeto(c) ? { texto: aTexto(c.texto), pagina: aNulo(c.pagina) } : { texto: aTexto(c), pagina: null }))
    .filter((c) => c.texto);
  return {
    titulo, estado: estado || "pendiente", inicio: aNulo(o.inicio), fin: aNulo(o.fin), valoracion,
    nota: aNulo(aTexto(o.nota).replace(/^\[\[|\]\]$/g, "")), citas, otros: loDemas(o, ORDEN_OBRA),
  };
}

function normalizar(crudo, notas) {
  const avisos = [];
  const titulo = aTexto(crudo.titulo);
  const obras = Array.isArray(crudo.obras) && crudo.obras.length ? crudo.obras : [{}];
  const prestado = esObjeto(crudo.prestado)
    ? { a: aTexto(crudo.prestado.a), desde: aNulo(crudo.prestado.desde) }
    : { a: aTexto(crudo.prestado), desde: null };
  return {
    titulo,
    autores: aLista(crudo.autores),
    traductores: aLista(crudo.traductores),
    editorial: aNulo(crudo.editorial),
    coleccion: aNulo(crudo.coleccion),
    isbn: limpiarIsbn(crudo.isbn) || null,
    anio: aNumero(crudo.anio, "anio", avisos),
    paginas: aNumero(crudo.paginas, "paginas", avisos),
    idioma: aNulo(crudo.idioma),
    area: aNulo(crudo.area),
    etiquetas: aLista(crudo.etiquetas),
    portada: aNulo(crudo.portada),
    comprado: aNulo(crudo.comprado),
    ubicacion: aNulo(crudo.ubicacion),
    prestado: prestado.a ? prestado : null,
    obras: obras.map((o) => normalizarObra(o, titulo, avisos)),
    notas: notas.trim(),
    otros: loDemas(crudo, ORDEN_LIBRO),
    avisos,
  };
}

/** Markdown → libro. Lanza un Error con un texto que se puede enseñar. */
export function leerLibro(texto, yaml) {
  const partes = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(texto);
  if (!partes) throw new Error("faltan las dos líneas --- que abren y cierran los datos");
  let crudo;
  try {
    // CORE_SCHEMA deja las fechas como texto, tal como están escritas.
    crudo = yaml.load(partes[1], { schema: yaml.CORE_SCHEMA });
  } catch (err) {
    const linea = err.mark ? ` en la línea ${err.mark.line + 2}` : "";
    throw new Error(`no se entiende${linea} (${err.reason || err.message})`);
  }
  if (!esObjeto(crudo) || !aTexto(crudo.titulo)) throw new Error("no tiene titulo");
  return normalizar(crudo, partes[2]);
}

/** Libro → Markdown. Conserva los campos añadidos a mano que la web no conoce. */
export function escribirLibro(libro, yaml) {
  const datos = {};
  for (const campo of ORDEN_LIBRO) datos[campo] = libro[campo];
  datos.obras = libro.obras.map((o) => {
    const obra = {};
    for (const campo of ORDEN_OBRA) obra[campo] = o[campo];
    return { ...obra, ...o.otros };
  });
  const cabecera = yaml.dump({ ...datos, ...libro.otros }, {
    schema: yaml.CORE_SCHEMA, lineWidth: -1, noRefs: true, styles: { "!!null": "empty" },
  }).replace(/[ \t]+$/gm, "");
  return `---\n${cabecera}---\n${libro.notas ? `\n${libro.notas}\n` : ""}`;
}

export function idNuevo(libro, ocupados) {
  const base = aId(`${libro.autores[0] || ""} ${libro.titulo}`).slice(0, 80).replace(/-+$/, "") || "libro";
  let id = base;
  for (let n = 2; ocupados.has(id); n++) id = `${base}-${n}`;
  return id;
}

/**
 * Si la obra tiene nota en el vault, manda el estado de la nota.
 * `obrasMapa` son las `obras` de ../datos.json.
 */
export function estadoObra(obra, obrasMapa = []) {
  const nota = obra.nota && obrasMapa.find((o) => o.id === aId(obra.nota));
  const deNota = nota && ESTADOS.find((e) => aId(e) === aId(nota.estado));
  return deNota ? { estado: deNota, deObsidian: true } : { estado: obra.estado, deObsidian: false };
}

export function resumenEstado(libro, obrasMapa = []) {
  const estados = libro.obras.map((o) => estadoObra(o, obrasMapa).estado);
  return {
    estado: PRIORIDAD.find((e) => estados.includes(e)),
    estados,
    leidas: estados.filter((e) => e === "leído").length,
    total: estados.length,
  };
}

// Los únicos sitios de donde la página puede cargar imágenes (la CSP de index.html).
const SITIOS_PORTADA = ["covers.openlibrary.org", "books.google.com"];

export function portadaValida(direccion) {
  try {
    const url = new URL(direccion);
    return url.protocol === "https:" && SITIOS_PORTADA.includes(url.hostname);
  } catch {
    return false;
  }
}

/** La portada apuntada o, si no hay, la que Open Library tenga para el ISBN (puede no tenerla). */
export function portadaDe(libro) {
  if (libro.portada) return portadaValida(libro.portada) ? libro.portada : null;
  return isbnValido(libro.isbn || "") ? `https://covers.openlibrary.org/b/isbn/${libro.isbn}-M.jpg?default=false` : null;
}

/** Meses enteros entre una fecha completa y hoy (los dos, AAAA-MM-DD); null si falta el día o es futura. */
export function mesesDesde(fecha, hoy) {
  if (!/^\d{4}-\d\d-\d\d$/.test(fecha || "") || fecha > hoy) return null;
  const [a, m, d] = fecha.split("-").map(Number);
  const [ah, mh, dh] = hoy.split("-").map(Number);
  return (ah - a) * 12 + (mh - m) - (dh < d ? 1 : 0);
}

function repartir(libros, campo) {
  const cuentas = new Map();
  for (const libro of libros) {
    const valores = [].concat(libro[campo] ?? []);
    for (const v of valores.length ? valores : [null]) cuentas.set(v, (cuentas.get(v) || 0) + 1);
  }
  return [...cuentas].map(([nombre, n]) => ({ nombre, n }))
    .sort((a, b) => (a.nombre === null) - (b.nombre === null) || b.n - a.n || a.nombre.localeCompare(b.nombre, "es"));
}

/**
 * Un libro cuenta como leído cuando lo están todas sus obras, y en el año en que se terminó la última.
 * Si a alguna le falta la fecha, va a «sin fecha».
 */
export function estadisticas(entradas, obrasMapa, hoy) {
  const leidos = [];
  const pendientes = [];
  const porAnio = new Map();
  let obrasLeidas = 0;
  let sinFecha = 0;
  for (const { id, libro } of entradas) {
    const r = resumenEstado(libro, obrasMapa);
    obrasLeidas += r.leidas;
    if (r.leidas === r.total) {
      leidos.push(libro);
      const fechas = libro.obras.map((o) => /^\d{4}/.exec(o.fin || "")?.[0]);
      if (fechas.every(Boolean)) {
        const anio = Number(fechas.sort().at(-1));
        const a = porAnio.get(anio) || { anio, libros: 0, paginas: 0, sinPaginas: 0 };
        a.libros += 1;
        a.paginas += libro.paginas || 0;
        a.sinPaginas += libro.paginas ? 0 : 1;
        porAnio.set(anio, a);
      } else {
        sinFecha += 1;
      }
    } else if (r.estados.every((e) => e === "pendiente")) {
      pendientes.push({ id, libro, meses: mesesDesde(libro.comprado, hoy) });
    }
  }
  // Los años sin lecturas entre medias también salen, con un cero.
  const anios = [...porAnio.keys()].sort((a, b) => a - b);
  const serie = [];
  for (let a = anios[0]; a <= anios.at(-1); a++) serie.push(porAnio.get(a) || { anio: a, libros: 0, paginas: 0, sinPaginas: 0 });
  return {
    libros: entradas.length, leidos: leidos.length, obrasLeidas, sinFecha, porAnio: serie,
    paginas: leidos.reduce((s, l) => s + (l.paginas || 0), 0),
    sinPaginas: leidos.filter((l) => !l.paginas).length,
    areas: repartir(entradas.map((e) => e.libro), "area"),
    autores: repartir(entradas.map((e) => e.libro), "autores"),
    pendientes: pendientes.sort((a, b) => (b.meses ?? -1) - (a.meses ?? -1) || a.libro.titulo.localeCompare(b.libro.titulo, "es")),
  };
}

// Nombres que no se parecen al del mapa.
const OTROS_NOMBRES = { "agustin-de-hipona": "san-agustin", "ibn-rushd": "averroes" };

/** «Immanuel Kant» es el «Kant» del mapa y «Tomás de Aquino», su «Santo Tomás de Aquino». */
export function autorDelMapa(nombre, autoresMapa = []) {
  const id = OTROS_NOMBRES[aId(nombre)] || aId(nombre);
  if (!id) return null;
  const iguales = autoresMapa.filter((a) => a.id === id);
  const parecidos = iguales.length ? iguales : autoresMapa.filter((a) => id.endsWith(`-${a.id}`) || a.id.endsWith(`-${id}`));
  return parecidos.length === 1 ? parecidos[0].id : null;
}

/** Una fila por obra, sin notas, citas ni préstamos. Forma: «Lecturas» en contratos/datos.md. */
export function exportarLecturas(entradas, mapa) {
  return entradas.flatMap(({ id, libro }) => libro.obras.map((o) => ({
    autores: libro.autores,
    autoresMapa: [...new Set(libro.autores.map((a) => autorDelMapa(a, mapa?.autores)).filter(Boolean))],
    obra: o.titulo,
    obraMapa: aId(o.nota || o.titulo),
    fecha: o.fin,
    estado: estadoObra(o, mapa?.obras).estado,
    libro: id,
  })));
}

/** Los conceptos del vault que salen en la nota de la obra. */
export function conceptosDe(obra, mapa) {
  const nota = obra.nota && mapa?.obras?.find((o) => o.id === aId(obra.nota));
  return nota ? nota.conceptos.map((id) => mapa.conceptos.find((c) => c.id === id)).filter(Boolean) : [];
}

const plano = (texto) => String(texto ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Un libro sale con un estado si lo tiene alguna de sus obras. */
export function filtrar(libros, filtro, obrasMapa = []) {
  const palabras = plano(filtro.texto).split(/\s+/).filter(Boolean);
  return libros.filter(({ libro }) => {
    if (filtro.estado === "prestado" ? !libro.prestado
      : filtro.estado && !resumenEstado(libro, obrasMapa).estados.includes(filtro.estado)) return false;
    if (filtro.area && libro.area !== filtro.area) return false;
    if (filtro.autor && !libro.autores.includes(filtro.autor)) return false;
    if (filtro.etiqueta && !libro.etiquetas.includes(filtro.etiqueta)) return false;
    if (!palabras.length) return true;
    const donde = plano([libro.titulo, ...libro.autores, ...libro.traductores, libro.editorial, libro.coleccion,
      libro.isbn, libro.area, libro.ubicacion, ...libro.etiquetas, ...libro.obras.map((o) => o.titulo)].join(" "));
    return palabras.every((p) => donde.includes(p) || (/^[\d-]+x?$/.test(p) && donde.includes(p.replace(/-/g, ""))));
  });
}
