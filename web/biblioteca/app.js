import {
  ESTADOS, aId, claveIsbn, conceptosDe, escribirLibro, estadisticas, estadoObra, exportarLecturas, filtrar, idNuevo, isbnValido, leerLibro, libroNuevo,
  limpiarIsbn, obraNueva, portadaDe, portadaValida, resumenEstado,
} from "./modelo.js";
import { almacenEjemplo, almacenGitHub } from "./almacen.js";
import { buscarIsbn } from "./isbn.js";
import { escanearIsbn } from "./escaner.js";
import { EJEMPLO } from "./ejemplo.js";

const yaml = window.jsyaml;
const CLAVE_TOKEN = "biblioteca.token";
const CLAVE_VISTA = "biblioteca.vista";
const CLAVE_LECTURAS = "biblioteca.lecturas"; // la lee ../datos.js
const CREAR_TOKEN = "https://github.com/settings/personal-access-tokens/new?name=biblioteca&contents=write"
  + "&description=" + encodeURIComponent("Leer y guardar mis libros en biblioteca-datos");

const $ = (id) => document.getElementById(id);
const contenido = $("contenido");
const esEjemplo = new URLSearchParams(location.search).has("ejemplo");

let almacen = null;
let libros = [];            // { id, version, libro }
let rotos = [];             // { id, error }
let mapa = null;            // ../datos.json, lo que sale del vault
let obrasMapa = [];         // sus obras: estado según Obsidian
let sinGuardar = false;
let hashActual = "";
let vista = "lista";        // lista o estanteria
try { if (localStorage.getItem(CLAVE_VISTA) === "estanteria") vista = "estanteria"; } catch { /* sin storage, la lista */ }
const filtro = { texto: "", estado: "", area: "", autor: "", etiqueta: "" };

// ---------- Utilidades ----------

/** Crea un elemento. El texto entra siempre como texto, nunca como HTML. */
function el(etiqueta, props = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(props)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave === "clase") nodo.className = valor;
    else if (clave.startsWith("on")) nodo.addEventListener(clave.slice(2), valor);
    else nodo.setAttribute(clave, valor === true ? "" : valor);
  }
  nodo.append(...hijos.flat().filter((h) => h !== null && h !== undefined && h !== false));
  return nodo;
}

const anunciar = (texto) => { $("anuncio").textContent = texto; };
const cuenta = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function fecha(texto) {
  const partes = /^(\d{4})-(\d\d)-(\d\d)$/.exec(texto || "");
  if (!partes) return texto || "";
  return new Date(+partes[1], partes[2] - 1, +partes[3])
    .toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
}

function hoy() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
}

function valores(campo) {
  return [...new Set(libros.flatMap(({ libro }) => libro[campo] || []))].sort((a, b) => a.localeCompare(b, "es"));
}

const estrellas = (n) => el("span", { clase: "estrellas", role: "img", "aria-label": `${n} de 5` }, "★".repeat(n) + "☆".repeat(5 - n));
const ficha = (estado, texto) => el("span", { clase: `estado estado-${aId(estado)}` }, texto || mayuscula(estado));

function ordenar() {
  libros.sort((a, b) => (a.libro.autores[0] || "").localeCompare(b.libro.autores[0] || "", "es")
    || a.libro.titulo.localeCompare(b.libro.titulo, "es", { numeric: true }));
}

// ---------- Conectar ----------

function leerToken() {
  try { return localStorage.getItem(CLAVE_TOKEN); } catch { return null; }
}

function pintarConexion(error = "") {
  document.title = "Biblioteca";
  $("resumen").textContent = "";
  $("btn-desconectar").hidden = !leerToken();
  const campo = el("input", { id: "token", type: "password", autocomplete: "off", required: true, spellcheck: "false" });
  const aviso = el("p", { clase: "mensaje es-error", role: "alert" }, error);
  contenido.replaceChildren(el("section", { clase: "tarjeta conexion" },
    el("h2", { clase: "h2-mando dominio-obras" }, "Conecta tus libros"),
    el("p", {}, "Los libros están en un repo privado de GitHub. Hace falta un token que solo llegue a ese repo:"),
    el("ol", {},
      el("li", {}, el("a", { href: CREAR_TOKEN, target: "_blank", rel: "noopener" }, "Crea el token en GitHub"), "."),
      el("li", {}, "En «Repository access», elige «Only select repositories» y marca solo biblioteca-datos."),
      el("li", {}, "En «Permissions», «Contents» tiene que estar en «Read and write»."),
      el("li", {}, "Pégalo aquí. Se guarda solo en este navegador.")),
    el("form", {
      clase: "conexion-form",
      async onsubmit(ev) {
        ev.preventDefault();
        const token = campo.value.trim();
        try { localStorage.setItem(CLAVE_TOKEN, token); } catch { /* sin storage vale para esta visita */ }
        await conectar(token);
      },
    },
    el("label", { for: "token" }, "Token"), campo,
    el("button", { clase: "boton principal-boton" }, "Conectar")),
    error && aviso,
    el("p", {}, el("a", { href: "?ejemplo" }, "Ver un ejemplo sin conectar"))));
}

async function conectar(token) {
  almacen = esEjemplo ? almacenEjemplo(EJEMPLO) : almacenGitHub(token);
  contenido.replaceChildren(el("p", { clase: "aviso-estado" }, "Cargando tus libros…"));
  try {
    const [ficheros, datosMapa] = await Promise.all([
      almacen.cargar(),
      fetch("../datos.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    mapa = datosMapa;
    obrasMapa = mapa?.obras || [];
    libros = [];
    rotos = [];
    for (const { id, version, texto } of ficheros) {
      try {
        libros.push({ id, version, libro: leerLibro(texto, yaml) });
      } catch (err) {
        rotos.push({ id, error: err.message });
      }
    }
    ordenar();
  } catch (err) {
    almacen = null;
    pintarConexion(err.message);
    return;
  }
  $("btn-desconectar").hidden = esEjemplo;
  $("btn-ejemplo").hidden = !esEjemplo;
  pasarAlMapa();
  navegar();
}

// ---------- Lecturas para el mapa ----------

const lecturas = () => ({ generado: hoy(), lecturas: exportarLecturas(libros, mapa) });

/** Se quedan en este navegador: el repo del mapa es público y los libros no. */
function pasarAlMapa() {
  if (esEjemplo) return;
  try { localStorage.setItem(CLAVE_LECTURAS, JSON.stringify(lecturas())); } catch { /* sin storage, el mapa sale sin ellas */ }
}

function descargarLecturas() {
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(lecturas(), null, 2)}\n`], { type: "application/json" }));
  el("a", { href: url, download: "lecturas.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Navegación ----------

function navegar() {
  if (!almacen) return;
  if (sinGuardar && location.hash !== hashActual && !confirm("Hay cambios sin guardar. ¿Salir sin guardarlos?")) {
    history.replaceState(null, "", hashActual || "#libros");
    return;
  }
  sinGuardar = false;
  hashActual = location.hash;
  const [seccion, resto] = hashActual.slice(1).split("/");
  let id = "";
  try { id = decodeURIComponent(resto || ""); } catch { /* dirección mal escrita: no se encontrará */ }
  const entrada = libros.find((l) => l.id === id);
  $("resumen").textContent = cuenta(libros.length, "libro", "libros") + (esEjemplo ? " de ejemplo" : "");
  for (const [boton, activo] of [["dock-libros", seccion !== "nuevo" && seccion !== "cifras"],
    ["dock-cifras", seccion === "cifras"], ["dock-nuevo", seccion === "nuevo"]]) {
    $(boton).classList.toggle("activa", activo);
    if (activo) $(boton).setAttribute("aria-current", "page"); else $(boton).removeAttribute("aria-current");
  }
  if (seccion === "nuevo") pintarFormulario(null);
  else if (seccion === "cifras") pintarCifras();
  else if (seccion === "libro" && entrada) pintarFicha(entrada);
  else if (seccion === "editar" && entrada) pintarFormulario(entrada);
  else pintarListado();
  if (seccion === "libro" || seccion === "editar" || seccion === "nuevo" || seccion === "cifras") {
    window.scrollTo(0, 0);
    contenido.focus({ preventScroll: true });
  }
}

// ---------- Listado ----------

function tarjetaLibro({ id, libro }) {
  const r = resumenEstado(libro, obrasMapa);
  return el("li", {}, el("a", { clase: "libro", href: `#libro/${encodeURIComponent(id)}` },
    el("span", { clase: "libro-titulo" }, libro.titulo),
    el("span", { clase: "libro-autor" }, libro.autores.join(", ") || "Sin autor"),
    el("span", { clase: "libro-pie" },
      ficha(r.estado),
      r.total > 1 && el("span", {}, `${r.leidas} de ${r.total} obras leídas`),
      libro.prestado && el("span", {}, `Prestado a ${libro.prestado.a}`))));
}

/** La portada o, si no hay o no carga, una hecha con el título. */
function portada(libro) {
  const caja = el("span", { clase: "portada" });
  const hecha = () => caja.replaceChildren(el("span", { clase: "portada-hecha", "aria-hidden": "true" },
    el("span", { clase: "portada-titulo" }, libro.titulo), el("span", {}, libro.autores[0] || "")));
  const src = portadaDe(libro);
  if (src) caja.append(el("img", { src, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onerror: hecha }));
  else hecha();
  return caja;
}

/** Un bloque por ubicación; si todos los libros están en la misma, sin título. */
function estanteria(entradas) {
  const baldas = new Map();
  for (const e of entradas) {
    const donde = e.libro.ubicacion || "";
    if (!baldas.has(donde)) baldas.set(donde, []);
    baldas.get(donde).push(e);
  }
  const orden = [...baldas].sort(([a], [b]) => (a === "") - (b === "") || a.localeCompare(b, "es", { numeric: true }));
  return orden.map(([donde, suyos]) => el("section", { clase: "balda" },
    orden.length > 1 && el("h2", {}, donde || "Sin ubicación"),
    el("ul", { clase: "portadas" }, suyos.map(({ id, libro }) => el("li", {},
      el("a", { clase: "tomo", href: `#libro/${encodeURIComponent(id)}` }, portada(libro),
        el("span", { clase: "tomo-titulo" }, libro.titulo),
        el("span", { clase: "tenue" }, mayuscula(resumenEstado(libro, obrasMapa).estado))))))));
}

function pintarListado() {
  document.title = "Biblioteca";
  if (!libros.length && !rotos.length) {
    contenido.replaceChildren(el("div", { clase: "tarjeta vacio" },
      el("p", {}, "Todavía no hay libros."),
      el("a", { clase: "boton principal-boton", href: "#nuevo" }, "Añadir el primero")));
    return;
  }
  const lista = el("div", { clase: "resultado" });
  const total = el("p", { clase: "total" });
  const limpiar = el("button", { type: "button", clase: "boton", onclick() {
    for (const clave of Object.keys(filtro)) filtro[clave] = "";
    pintarListado();
  } }, "Quitar filtros");

  function refrescar() {
    const salen = filtrar(libros, filtro, obrasMapa);
    const filtrado = Object.values(filtro).some(Boolean);
    lista.replaceChildren(...(vista === "lista" ? [el("ul", { clase: "libros" }, salen.map(tarjetaLibro))] : estanteria(salen)));
    total.textContent = !filtrado ? "" : salen.length ? `${salen.length} de ${cuenta(libros.length, "libro", "libros")}` : "Ningún libro coincide.";
    limpiar.hidden = !filtrado;
    anunciar(total.textContent);
  }

  function selector(clave, nombre, opciones) {
    if (filtro[clave] && !opciones.some(([v]) => v === filtro[clave])) filtro[clave] = "";
    const s = el("select", { "aria-label": nombre, onchange() { filtro[clave] = s.value; refrescar(); } },
      el("option", { value: "" }, nombre), opciones.map(([v, t]) => el("option", { value: v }, t)));
    s.value = filtro[clave];
    return s;
  }
  const iguales = (lista) => lista.map((v) => [v, v]);

  const vistas = new Map();
  const marcar = () => vistas.forEach((b, clave) => {
    b.classList.toggle("activo", clave === vista);
    b.setAttribute("aria-pressed", String(clave === vista));
  });

  const buscador = el("input", {
    type: "search", clase: "buscador", placeholder: "Título, autor, obra, ISBN…", "aria-label": "Buscar libros",
    oninput() { filtro.texto = buscador.value; refrescar(); },
  });
  buscador.value = filtro.texto;

  contenido.replaceChildren(
    ...rotos.map((r) => el("p", { clase: "mensaje es-error" }, `libros/${r.id}.md no se puede leer: ${r.error}.`)),
    el("div", { clase: "filtros" }, buscador,
      selector("estado", "Estado", [...ESTADOS.map((e) => [e, mayuscula(e)]), ["prestado", "Prestado"]]),
      selector("area", "Área", iguales(valores("area"))),
      selector("autor", "Autor", iguales(valores("autores"))),
      selector("etiqueta", "Etiqueta", iguales(valores("etiquetas")))),
    el("div", { clase: "total-fila" },
      el("div", { clase: "capsula", role: "group", "aria-label": "Cómo verlos" },
        [["lista", "Lista"], ["estanteria", "Estantería"]].map(([clave, nombre]) => {
          const b = el("button", { type: "button", clase: "boton-ctl", onclick() {
            vista = clave;
            try { localStorage.setItem(CLAVE_VISTA, vista); } catch { /* sin storage, solo esta visita */ }
            marcar();
            refrescar();
          } }, nombre);
          vistas.set(clave, b);
          return b;
        })), total, limpiar),
    lista);
  marcar();
  refrescar();
}

// ---------- Ficha ----------

function enlaceObsidian(nota, texto) {
  return el("a", { href: `obsidian://open?vault=${encodeURIComponent("Filosofía")}&file=${encodeURIComponent(nota)}` }, texto);
}

function pintarFicha({ id, libro }) {
  document.title = `${libro.titulo} · Biblioteca`;
  const datos = [
    ["Traductor", libro.traductores.join(", ")], ["Editorial", libro.editorial], ["Colección", libro.coleccion],
    ["Año", libro.anio], ["Páginas", libro.paginas], ["ISBN", libro.isbn], ["Idioma", libro.idioma],
    ["Área", libro.area], ["Etiquetas", libro.etiquetas.join(", ")], ["Comprado", fecha(libro.comprado)],
    ["Ubicación", libro.ubicacion],
    ["Prestado", libro.prestado && `a ${libro.prestado.a}${libro.prestado.desde ? ` desde ${fecha(libro.prestado.desde)}` : ""}`],
  ].filter(([, v]) => v);

  const obras = libro.obras.map((obra) => {
    const { estado, deObsidian } = estadoObra(obra, obrasMapa);
    const conceptos = conceptosDe(obra, mapa);
    const fechas = [obra.inicio && `Empezada: ${fecha(obra.inicio)}`, obra.fin && `Terminada: ${fecha(obra.fin)}`].filter(Boolean);
    return el("li", { clase: "obra" },
      el("div", { clase: "obra-cab" }, el("h3", {}, obra.titulo), ficha(estado), obra.valoracion && estrellas(obra.valoracion)),
      fechas.length > 0 && el("p", { clase: "tenue" }, fechas.join(". ")),
      conceptos.length > 0 && el("details", { clase: "conceptos" },
        el("summary", {}, cuenta(conceptos.length, "concepto", "conceptos")),
        el("dl", {}, conceptos.map((c) => el("div", {}, el("dt", {}, enlaceObsidian(c.nombre, c.nombre)), c.idea && el("dd", {}, c.idea))))),
      obra.nota && el("p", {}, enlaceObsidian(obra.nota, "Abrir la nota en Obsidian"), deObsidian && el("span", { clase: "tenue" }, " (de ella sale el estado)")),
      obra.citas.map((c) => el("blockquote", {}, c.texto, c.pagina && el("footer", {}, `Página ${c.pagina}`))));
  });

  contenido.replaceChildren(
    el("a", { clase: "volver", href: "#libros" }, "Todos los libros"),
    ...libro.avisos.map((a) => el("p", { clase: "mensaje es-error" }, `En libros/${id}.md, ${a}.`)),
    el("article", { clase: "ficha-libro" },
      el("div", { clase: "ficha-cab" },
        portada(libro),
        el("div", { clase: "ficha-titulos" }, el("h2", {}, libro.titulo), el("p", { clase: "ficha-autor" }, libro.autores.join(", "))),
        el("a", { clase: "boton principal-boton", href: `#editar/${encodeURIComponent(id)}` }, "Editar")),
      el("ul", { clase: "obras" }, obras),
      libro.notas && el("div", { clase: "notas" }, libro.notas),
      el("dl", { clase: "datos" }, datos.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, String(v)))))));
}

// ---------- Cifras ----------

function duracion(meses) {
  if (meses === null) return "";
  const anios = Math.floor(meses / 12);
  const resto = meses % 12;
  if (!meses) return "Menos de un mes";
  return [anios && cuenta(anios, "año", "años"), resto && cuenta(resto, "mes", "meses")].filter(Boolean).join(" y ");
}

const miles = (n) => n.toLocaleString("es-ES", { useGrouping: "always" });

/** Barras horizontales de una sola serie, con su cifra escrita en cada fila. */
function barras(filas) {
  const maximo = Math.max(...filas.map((f) => f.n));
  return el("ul", { clase: "barras" }, filas.map((f) => {
    const relleno = el("span", { clase: "barra-relleno" });
    relleno.style.width = `${(f.n / maximo) * 100}%`;
    return el("li", {}, el("span", { clase: "barra-nombre" }, f.nombre),
      el("span", { clase: "barra-pista", "aria-hidden": "true" }, f.n > 0 && relleno),
      el("span", { clase: "barra-cifra" }, f.texto || String(f.n)));
  }));
}

function grupoBarras(titulo, filas, nota) {
  const TOPE = 8;
  const resto = filas.slice(TOPE);
  const visibles = filas.length > TOPE + 1
    ? [...filas.slice(0, TOPE), { nombre: `Otros ${resto.length}`, n: resto.reduce((s, f) => s + f.n, 0) }] : filas;
  return el("section", { clase: "tarjeta cifras-grupo" }, el("h2", {}, titulo),
    visibles.length > 0 && barras(visibles), nota && el("p", { clase: "tenue" }, nota));
}

function pintarCifras() {
  document.title = "Cifras · Biblioteca";
  const e = estadisticas(libros, obrasMapa, hoy());
  if (!e.libros) { pintarListado(); return; }
  const cifra = (n, nombre) => el("div", {}, el("dd", {}, miles(n)), el("dt", {}, nombre));
  const conNombre = (filas, falta) => filas.map((f) => ({ ...f, nombre: f.nombre ?? falta }));
  const faltan = (n) => (n ? `, sin contar ${cuenta(n, "libro", "libros")} que no las ${n === 1 ? "tiene" : "tienen"} puestas` : "");
  const pendientes = el("ol", { clase: "esperas" }, e.pendientes.map(({ id, libro, meses }) => el("li", {},
    el("a", { href: `#libro/${encodeURIComponent(id)}` }, libro.titulo, el("span", { clase: "tenue" }, libro.autores.join(", "))),
    el("span", {}, duracion(meses) || (libro.comprado ? `Desde ${fecha(libro.comprado)}` : "Sin fecha de compra")))));

  contenido.replaceChildren(
    el("dl", { clase: "totales" },
      cifra(e.leidos, e.leidos === 1 ? "libro leído entero" : "libros leídos enteros"),
      cifra(e.obrasLeidas, e.obrasLeidas === 1 ? "obra leída" : "obras leídas"),
      e.paginas > 0 && cifra(e.paginas, `páginas${faltan(e.sinPaginas)}`),
      cifra(e.pendientes.length, e.pendientes.length === 1 ? "libro sin empezar" : "libros sin empezar")),
    el("div", { clase: "cifras" },
      grupoBarras("Leídos por año", e.porAnio.map((a) => ({
        nombre: String(a.anio), n: a.libros,
        texto: a.paginas ? `${a.libros} (${miles(a.paginas)} páginas${a.sinPaginas ? " o más" : ""})` : String(a.libros),
      })), e.sinFecha ? `${cuenta(e.sinFecha, "libro leído no tiene", "libros leídos no tienen")} fecha de fin.` : !e.leidos && "Todavía no hay libros leídos enteros."),
      e.pendientes.length > 0 && el("section", { clase: "tarjeta cifras-grupo" }, el("h2", {}, "Esperando en la estantería"), pendientes),
      grupoBarras("Libros por área", conNombre(e.areas, "Sin área")),
      grupoBarras("Libros por autor", conNombre(e.autores, "Sin autor"))),
    el("button", { type: "button", clase: "boton descargar", onclick: descargarLecturas }, "Descargar lecturas (JSON)"));
}

// ---------- Formulario ----------

let contador = 0;

function campo(nombre, valor, opciones = {}) {
  const { tipo = "text", clase, sugerencias, ...resto } = opciones;
  const id = `campo-${++contador}`;
  // Una fecha incompleta escrita a mano («2025») no cabe en un campo de fecha: se deja como texto.
  const real = tipo === "date" && valor && !/^\d{4}-\d\d-\d\d$/.test(valor) ? "text" : tipo;
  const entrada = real === "area" ? el("textarea", { id, rows: 4, ...resto }) : el("input", { id, type: real, ...resto });
  entrada.value = valor ?? "";
  const lista = sugerencias?.length ? el("datalist", { id: `${id}-lista` }, sugerencias.map((s) => el("option", { value: s }))) : null;
  if (lista) entrada.setAttribute("list", lista.id);
  return { entrada, nodo: el("div", { clase: `campo ${clase || ""}` }, el("label", { for: id }, nombre), entrada, lista) };
}

function campoEleccion(nombre, valor, opciones, resto = {}) {
  const id = `campo-${++contador}`;
  const entrada = el("select", { id, ...resto }, opciones.map(([v, t]) => el("option", { value: v }, t)));
  entrada.value = valor ?? "";
  return { entrada, nodo: el("div", { clase: "campo" }, el("label", { for: id }, nombre), entrada) };
}

const texto = (c) => c.entrada.value.trim() || null;
const numero = (c) => (c.entrada.value.trim() ? Number(c.entrada.value) : null);
const lista = (c) => c.entrada.value.split(",").map((t) => t.trim()).filter(Boolean);

function editorCita(cita) {
  const t = campo("Cita", cita.texto, { tipo: "area", rows: 2, clase: "ancho" });
  const p = campo("Página", cita.pagina, { inputmode: "numeric" });
  const nodo = el("div", { clase: "cita rejilla" }, t.nodo, p.nodo,
    el("button", { type: "button", clase: "boton", onclick() { nodo.remove(); sinGuardar = true; } }, "Quitar cita"));
  return { nodo, leer: () => ({ texto: t.entrada.value.trim(), pagina: texto(p) }) };
}

function editorObra(obra, alQuitar) {
  const { estado, deObsidian } = estadoObra(obra, obrasMapa);
  const titulo = campo("Título de la obra", obra.titulo, { clase: "ancho solo-varias" });
  const eleccion = campoEleccion(deObsidian ? "Estado (según Obsidian)" : "Estado", estado,
    ESTADOS.map((e) => [e, mayuscula(e)]), { disabled: deObsidian });
  const valoracion = campoEleccion("Valoración", obra.valoracion,
    [["", "Sin valorar"], ...[5, 4, 3, 2, 1].map((n) => [n, "★".repeat(n)])]);
  const inicio = campo("Empezada", obra.inicio, { tipo: "date" });
  const fin = campo("Terminada", obra.fin, { tipo: "date" });
  const nota = campo("Nota en Obsidian", obra.nota, { clase: "ancho", sugerencias: obrasMapa.map((o) => o.titulo) });
  eleccion.entrada.addEventListener("change", () => {
    if (eleccion.entrada.value === "leyendo" && !inicio.entrada.value) inicio.entrada.value = hoy();
    if (eleccion.entrada.value === "leído" && !fin.entrada.value && obra.estado === "leyendo") fin.entrada.value = hoy();
  });
  const citas = el("div", { clase: "citas" });
  const editores = new Map();
  const ponerCita = (c) => { const e = editorCita(c); editores.set(e.nodo, e); citas.append(e.nodo); return e; };
  obra.citas.forEach(ponerCita);
  const nodo = el("fieldset", { clase: "tarjeta bloque-obra" },
    el("legend", { clase: "sr-only" }, "Obra"),
    el("div", { clase: "rejilla" }, titulo.nodo, eleccion.nodo, valoracion.nodo, inicio.nodo, fin.nodo, nota.nodo),
    citas,
    el("div", { clase: "botones" },
      el("button", { type: "button", clase: "boton", onclick() {
        ponerCita({ texto: "", pagina: "" }).nodo.querySelector("textarea").focus();
      } }, "Añadir cita"),
      el("button", { type: "button", clase: "boton solo-varias", onclick: () => alQuitar(nodo) }, "Quitar obra")));
  return {
    nodo, titulo: titulo.entrada,
    leer: () => ({
      titulo: titulo.entrada.value.trim(),
      estado: deObsidian ? obra.estado : eleccion.entrada.value,
      valoracion: numero(valoracion), inicio: texto(inicio), fin: texto(fin), nota: texto(nota),
      citas: [...citas.children].map((n) => editores.get(n).leer()).filter((c) => c.texto),
      otros: obra.otros,
    }),
  };
}

function pintarFormulario(entrada) {
  const libro = entrada ? entrada.libro : libroNuevo();
  document.title = `${entrada ? `Editar ${libro.titulo}` : "Añadir libro"} · Biblioteca`;

  const c = {
    isbn: campo("ISBN", libro.isbn, { inputmode: "numeric", autocomplete: "off" }),
    titulo: campo("Título", libro.titulo, { required: true, clase: "ancho" }),
    autores: campo("Autores, separados por comas", libro.autores.join(", "), { clase: "ancho", sugerencias: valores("autores") }),
    traductores: campo("Traductores, separados por comas", libro.traductores.join(", "), { clase: "ancho", sugerencias: valores("traductores") }),
    editorial: campo("Editorial", libro.editorial, { sugerencias: valores("editorial") }),
    coleccion: campo("Colección", libro.coleccion, { sugerencias: valores("coleccion") }),
    anio: campo("Año de la edición", libro.anio, { tipo: "number", step: 1, inputmode: "numeric" }),
    paginas: campo("Páginas", libro.paginas, { tipo: "number", min: 1, step: 1, inputmode: "numeric" }),
    idioma: campo("Idioma", libro.idioma, { sugerencias: valores("idioma") }),
    area: campo("Área", libro.area, { sugerencias: valores("area") }),
    etiquetas: campo("Etiquetas, separadas por comas", libro.etiquetas.join(", "), { clase: "ancho" }),
    portada: campo("Portada (dirección de la imagen)", libro.portada, { tipo: "url", clase: "ancho" }),
    comprado: campo("Comprado el", libro.comprado, { tipo: "date" }),
    ubicacion: campo("Ubicación", libro.ubicacion, { sugerencias: valores("ubicacion") }),
    prestado: campo("Prestado a", libro.prestado?.a),
    desde: campo("Prestado desde", libro.prestado?.desde, { tipo: "date" }),
    notas: campo("Qué me gustó", libro.notas, { tipo: "area", rows: 5, clase: "ancho" }),
  };

  // --- ISBN ---
  const avisoIsbn = el("p", { clase: "mensaje", role: "status" });
  const botonIsbn = el("button", { type: "button", clase: "boton", onclick: rellenar }, "Rellenar datos");
  c.isbn.entrada.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); rellenar(); }
  });

  const botonEscanear = el("button", { type: "button", clase: "boton principal-boton", async onclick() {
    const leido = await escanearIsbn();
    if (!leido || !botonEscanear.isConnected) return;
    c.isbn.entrada.value = leido;
    sinGuardar = true;
    rellenar();
  } }, "Escanear código");

  async function rellenar() {
    const isbn = limpiarIsbn(c.isbn.entrada.value);
    if (!isbnValido(isbn)) {
      avisoIsbn.textContent = "Ese ISBN no es correcto: revisa los números.";
      return;
    }
    const repetido = libros.find((l) => l !== entrada && l.libro.isbn && claveIsbn(l.libro.isbn) === claveIsbn(isbn));
    const yaEsta = repetido ? [`Ya tienes este libro: ${repetido.libro.titulo}. `] : [];
    botonIsbn.disabled = true;
    avisoIsbn.textContent = "Buscando…";
    const { datos, fuente, fallo } = await buscarIsbn(isbn);
    botonIsbn.disabled = false;
    if (!datos) {
      avisoIsbn.replaceChildren(...yaEsta, fallo
        ? "No lo he encontrado, y alguno de los catálogos no ha respondido. Rellénalo a mano o prueba más tarde."
        : "No está en Open Library ni en Google Books. Rellénalo a mano.");
      return;
    }
    // Solo se rellenan los huecos: lo que ya habías escrito no se pisa.
    const propuesta = { ...datos, autores: datos.autores.join(", ") };
    const puestos = Object.entries(propuesta).filter(([clave, v]) => {
      const hueco = !c[clave].entrada.value.trim() || (clave === "idioma" && !entrada);
      if (v && hueco) c[clave].entrada.value = v;
      return v && hueco;
    });
    sinGuardar = true;
    avisoIsbn.replaceChildren(...yaEsta, puestos.length
      ? `Datos de ${fuente}. Repásalos antes de guardar.` : `${fuente} no añade nada a lo que ya hay.`);
  }

  // --- Obras ---
  const bloque = el("div", { clase: "bloque-obras" });
  const editores = new Map();
  const contar = () => bloque.classList.toggle("una-sola", bloque.children.length === 1);
  function ponerObra(obra) {
    const e = editorObra(obra, (nodo) => {
      if (!confirm("¿Quitar esta obra del libro?")) return;
      nodo.remove();
      sinGuardar = true;
      contar();
    });
    editores.set(e.nodo, e);
    bloque.append(e.nodo);
    contar();
    return e;
  }
  libro.obras.forEach(ponerObra);

  const aviso = el("p", { clase: "mensaje es-error", role: "alert" });
  const guardar = el("button", { clase: "boton principal-boton" }, "Guardar");

  async function alGuardar(ev) {
    ev.preventDefault();
    const titulo = c.titulo.entrada.value.trim();
    const isbn = limpiarIsbn(c.isbn.entrada.value);
    aviso.textContent = "";
    if (!titulo) { aviso.textContent = "Falta el título."; c.titulo.entrada.focus(); return; }
    if (isbn && !isbnValido(isbn)) { aviso.textContent = "El ISBN no es correcto: corrígelo o déjalo vacío."; c.isbn.entrada.focus(); return; }
    if (texto(c.portada) && !portadaValida(texto(c.portada))) {
      aviso.textContent = "La portada solo puede venir de covers.openlibrary.org o books.google.com.";
      c.portada.entrada.focus();
      return;
    }
    const obras = [...bloque.children].map((n) => editores.get(n).leer());
    // Con una sola obra, su título es el del libro salvo que ya fuera distinto.
    if (obras.length === 1 && (!obras[0].titulo || obras[0].titulo === libro.titulo)) obras[0].titulo = titulo;
    if (obras.some((o) => !o.titulo)) { aviso.textContent = "Hay una obra sin título."; return; }
    const a = texto(c.prestado);
    const nuevo = {
      titulo, isbn: isbn || null, autores: lista(c.autores), traductores: lista(c.traductores), editorial: texto(c.editorial),
      coleccion: texto(c.coleccion), anio: numero(c.anio), paginas: numero(c.paginas), idioma: texto(c.idioma), area: texto(c.area),
      etiquetas: lista(c.etiquetas), portada: texto(c.portada), comprado: texto(c.comprado), ubicacion: texto(c.ubicacion),
      prestado: a ? { a, desde: texto(c.desde) } : null, obras, notas: c.notas.entrada.value.trim(),
      otros: libro.otros, avisos: [],
    };
    const id = entrada ? entrada.id : idNuevo(nuevo, new Set([...libros, ...rotos].map((l) => l.id)));
    guardar.disabled = true;
    guardar.textContent = "Guardando…";
    try {
      const version = await almacen.guardar(id, escribirLibro(nuevo, yaml), entrada?.version, `${entrada ? "Editar" : "Añadir"}: ${titulo}`);
      if (entrada) Object.assign(entrada, { version, libro: nuevo }); else libros.push({ id, version, libro: nuevo });
      ordenar();
      pasarAlMapa();
      irA(`#libro/${encodeURIComponent(id)}`);
      anunciar("Guardado");
    } catch (err) {
      aviso.textContent = `No se ha guardado. ${err.message}`;
      guardar.disabled = false;
      guardar.textContent = "Guardar";
    }
  }

  async function alBorrar() {
    if (!confirm(`¿Borrar «${libro.titulo}» de tu biblioteca?`)) return;
    try {
      await almacen.borrar(entrada.id, entrada.version, `Borrar: ${libro.titulo}`);
      libros.splice(libros.indexOf(entrada), 1);
      pasarAlMapa();
      irA("#libros");
      anunciar("Borrado");
    } catch (err) {
      aviso.textContent = `No se ha borrado. ${err.message}`;
    }
  }

  const rejilla = (...campos) => el("div", { clase: "rejilla" }, campos.map((x) => x.nodo));
  contenido.replaceChildren(
    el("a", { clase: "volver", href: entrada ? `#libro/${encodeURIComponent(entrada.id)}` : "#libros" }, entrada ? "Volver a la ficha" : "Todos los libros"),
    el("form", { clase: "formulario", novalidate: true, onsubmit: alGuardar, oninput() { sinGuardar = true; } },
      el("h2", { clase: "h2-mando dominio-obras" }, entrada ? "Editar libro" : "Añadir libro"),
      el("section", { clase: "tarjeta grupo" },
        el("div", { clase: "fila-isbn" }, c.isbn.nodo, botonIsbn, botonEscanear), avisoIsbn,
        rejilla(c.titulo, c.autores, c.traductores, c.editorial, c.coleccion, c.anio, c.paginas, c.idioma, c.area, c.etiquetas, c.portada)),
      el("h2", { clase: "h2-mando dominio-obras" }, "Lectura"),
      bloque,
      el("button", { type: "button", clase: "boton", onclick() {
        // Al pasar a varias, la primera deja de heredar el título del libro: hay que ponerle el suyo.
        const primera = editores.get(bloque.children[0]);
        if (bloque.children.length === 1 && !primera.titulo.value) primera.titulo.value = c.titulo.entrada.value;
        ponerObra(obraNueva()).titulo.focus();
        sinGuardar = true;
      } }, "Añadir otra obra de este volumen"),
      el("section", { clase: "tarjeta grupo" }, rejilla(c.notas)),
      el("h2", { clase: "h2-mando dominio-obras" }, "Mi ejemplar"),
      el("section", { clase: "tarjeta grupo" }, rejilla(c.ubicacion, c.comprado, c.prestado, c.desde)),
      aviso,
      el("div", { clase: "botones" }, guardar,
        entrada && el("button", { type: "button", clase: "boton", onclick: alBorrar }, "Borrar libro"))));
}

function irA(hash) {
  sinGuardar = false;
  history.replaceState(null, "", hash);
  navegar();
}

// ---------- Arranque ----------

const oscuroSistema = matchMedia("(prefers-color-scheme: dark)");
function pintarTema() {
  const tema = document.documentElement.getAttribute("data-tema") || (oscuroSistema.matches ? "oscuro" : "claro");
  $("btn-tema").setAttribute("aria-pressed", String(tema === "oscuro"));
  $("btn-tema").setAttribute("aria-label", tema === "oscuro" ? "Tema oscuro activo; cambiar a tema claro" : "Tema claro activo; cambiar a tema oscuro");
  $("btn-tema-texto").textContent = mayuscula(tema);
  return tema;
}
$("btn-tema").addEventListener("click", () => {
  const nuevo = pintarTema() === "oscuro" ? "claro" : "oscuro";
  document.documentElement.setAttribute("data-tema", nuevo);
  try { localStorage.setItem("tema", nuevo); } catch { /* sin storage, solo esta visita */ }
  pintarTema();
});
oscuroSistema.addEventListener("change", pintarTema);
pintarTema();

$("btn-ejemplo").addEventListener("click", () => { location.href = location.pathname; });
$("btn-desconectar").addEventListener("click", () => {
  if (!confirm("¿Quitar el token de este navegador? Tus libros siguen en GitHub.")) return;
  sinGuardar = false;
  try { [CLAVE_TOKEN, CLAVE_LECTURAS].forEach((clave) => localStorage.removeItem(clave)); } catch { /* no había nada guardado */ }
  location.reload();
});
// Sin esto, el enlace de salto cambiaría el #hash y con él la pantalla.
document.querySelector(".salto-contenido").addEventListener("click", (ev) => { ev.preventDefault(); contenido.focus(); });
window.addEventListener("hashchange", navegar);
window.addEventListener("beforeunload", (ev) => { if (sinGuardar) ev.preventDefault(); });

const token = leerToken();
if (!yaml) contenido.replaceChildren(el("p", { clase: "aviso-estado es-error" }, "No se ha podido cargar js-yaml. Comprueba la conexión y recarga."));
else if (esEjemplo || token) conectar(token);
else pintarConexion();
