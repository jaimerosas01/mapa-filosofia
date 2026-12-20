(function () {
  "use strict";

  const PASO_X = 240;
  const PASO_Y = 108;
  const PADDING_VISTA = 48;
  const PADDING_SELECCION = 56;
  const FONT_CANON = 13;
  const FONT_LEIDO = 14;
  // Con FONT_CANON = 13, zoom >= 1.0 garantiza >= 13 px reales en pantalla (>= 12 px).
  const ZOOM_LEGIBLE = 1.0;
  const ZOOM_MAX_ENCUADRE = 1.15;
  const ZOOM_MIN = 0.12;
  const ZOOM_MAX = 2.5;
  const DURACION_ANIM = 260;
  const PASO_Y_VECINOS = 84;
  const FILAS_VECINOS = 6;

  function crearHtml(tag, clase, texto) {
    const el = document.createElement(tag);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = texto;
    return el;
  }

  function obtenerTooltip() {
    let tip = document.querySelector(".mapa-tooltip");
    if (!tip) {
      tip = crearHtml("div", "mapa-tooltip");
      tip.setAttribute("role", "tooltip");
      tip.hidden = true;
      document.body.appendChild(tip);
    }

    function posicionar(x, y) {
      if (tip.hidden) return;
      const margen = 14;
      const rect = tip.getBoundingClientRect();
      let left = x + margen;
      let top = y + margen;
      if (left + rect.width > window.innerWidth - 12) {
        left = Math.max(12, x - rect.width - margen);
      }
      if (top + rect.height > window.innerHeight - 12) {
        top = Math.max(12, y - rect.height - margen);
      }
      tip.style.left = left + "px";
      tip.style.top = top + "px";
    }

    function mostrar(lineas, x, y) {
      tip.textContent = "";
      for (const linea of lineas) {
        tip.appendChild(crearHtml("div", linea.clase || "tooltip-linea", linea.texto));
      }
      tip.hidden = false;
      posicionar(x, y);
    }

    function ocultar() {
      tip.hidden = true;
    }

    return { mostrar, posicionar, ocultar };
  }

  function etiquetaCortaAnios(autor) {
    const nac = autor.nacimiento;
    const mue = autor.muerte;
    const f = window.MapaDatos.formatearAnio;
    if (typeof nac === "number" && typeof mue === "number") {
      if (nac < 0 && mue < 0) {
        return Math.abs(nac) + "–" + Math.abs(mue) + " a.C.";
      }
      return f(nac) + "–" + f(mue);
    }
    if (typeof nac === "number") {
      return f(nac) + "–";
    }
    if (typeof mue === "number") {
      return "–" + f(mue);
    }
    return "";
  }

  /**
   * Construye los nodos y aristas para Cytoscape.
   * La arista va del que influye al influido (source -> target).
   */
  function construirElementos(datos) {
    const idsValidos = new Set();
    const entrantes = new Map();
    const salientes = new Map();

    for (const autor of datos.autores) {
      if (!autor || typeof autor.id !== "string") continue;
      idsValidos.add(autor.id);
      entrantes.set(autor.id, []);
      salientes.set(autor.id, []);
    }

    const aristas = [];
    const aristasVistas = new Set();
    const relaciones = [];

    for (const autor of datos.autores) {
      if (!autor || typeof autor.id !== "string") continue;
      const infls = Array.isArray(autor.influencias) ? autor.influencias : [];
      for (const origenId of infls) {
        if (!idsValidos.has(origenId) || origenId === autor.id) continue;
        const clave = origenId + "->" + autor.id;
        if (aristasVistas.has(clave)) continue;
        aristasVistas.add(clave);

        entrantes.get(autor.id).push(origenId);
        salientes.get(origenId).push(autor.id);

        const origen = datos.autoresPorId.get(origenId);
        const implicaLeido = Boolean(autor.leido) || Boolean(origen && origen.leido);

        aristas.push({
          data: {
            id: clave,
            source: origenId,
            target: autor.id,
            implicaLeido,
          },
        });
        relaciones.push({
          origen: origen ? origen.nombre : origenId,
          destino: autor.nombre,
        });
      }
    }

    const nodos = [];
    for (const autor of datos.autores) {
      if (!autor || typeof autor.id !== "string") continue;
      const anios = etiquetaCortaAnios(autor);
      const etiqueta = anios ? autor.nombre + "\n" + anios : autor.nombre;
      nodos.push({
        data: {
          id: autor.id,
          nombre: autor.nombre,
          etiqueta,
          leido: Boolean(autor.leido),
          pendientes: window.MapaDatos.textoPendientes(autor),
          numEntrantes: (entrantes.get(autor.id) || []).length,
          numSalientes: (salientes.get(autor.id) || []).length,
          autor,
        },
      });
    }

    return { nodos, aristas, entrantes, salientes, relaciones };
  }

  /**
   * Calcula posiciones jerárquicas izquierda → derecha según la profundidad
   * en el grafo de influencias (con protección frente a posibles ciclos).
   */
  function calcularPosicionesJerarquicas(autores, entrantes, salientes) {
    const profundidad = new Map();
    const visitando = new Set();

    function obtenerProfundidad(id) {
      if (profundidad.has(id)) return profundidad.get(id);
      if (visitando.has(id)) return 0; // Evitar recursión infinita si hay ciclos
      visitando.add(id);

      const padres = entrantes.get(id) || [];
      let maxPadre = -1;
      for (const p of padres) {
        const dp = obtenerProfundidad(p);
        if (dp > maxPadre) maxPadre = dp;
      }
      visitando.delete(id);
      const d = maxPadre + 1;
      profundidad.set(id, d);
      return d;
    }

    for (const a of autores) {
      if (a && typeof a.id === "string") {
        obtenerProfundidad(a.id);
      }
    }

    // Agrupar por columna de profundidad
    const capas = new Map();
    let maxCapa = 0;
    for (const a of autores) {
      if (!a || typeof a.id !== "string") continue;
      const d = profundidad.get(a.id) || 0;
      if (d > maxCapa) maxCapa = d;
      if (!capas.has(d)) capas.set(d, []);
      capas.get(d).push(a);
    }

    // Orden inicial por nacimiento (null al final) y luego id
    function compararCrono(a, b) {
      const na = typeof a.nacimiento === "number" ? a.nacimiento : Infinity;
      const nb = typeof b.nacimiento === "number" ? b.nacimiento : Infinity;
      if (na !== nb) return na - nb;
      return String(a.id).localeCompare(String(b.id));
    }

    const posiciones = new Map();
    for (let d = 0; d <= maxCapa; d++) {
      const lista = capas.get(d) || [];
      lista.sort(compararCrono);

      // Si no es la primera capa, ordenar por posición media de sus predecesores
      if (d > 0 && lista.length > 1) {
        lista.sort((a, b) => {
          const mediaY = (id) => {
            const padres = entrantes.get(id) || [];
            const ys = padres
              .map((p) => (posiciones.has(p) ? posiciones.get(p).y : null))
              .filter((v) => v !== null);
            if (ys.length === 0) return Infinity;
            return ys.reduce((acc, v) => acc + v, 0) / ys.length;
          };
          const ma = mediaY(a.id);
          const mb = mediaY(b.id);
          if (ma !== mb) return ma - mb;
          return compararCrono(a, b);
        });
      }

      const altoCapa = (lista.length - 1) * PASO_Y;
      lista.forEach((a, idx) => {
        const y = idx * PASO_Y - altoCapa / 2;
        const x = d * PASO_X;
        posiciones.set(a.id, { x, y });
      });
    }

    // Si algún autor está completamente aislado y sin nacimiento, colocarlo abajo a la izquierda
    const aisladosSinFecha = autores.filter(
      (a) =>
        a &&
        typeof a.nacimiento !== "number" &&
        (entrantes.get(a.id) || []).length === 0 &&
        (salientes.get(a.id) || []).length === 0
    );
    if (aisladosSinFecha.length > 0) {
      let maxY = 0;
      for (const pos of posiciones.values()) {
        if (pos.y > maxY) maxY = pos.y;
      }
      aisladosSinFecha.forEach((a, idx) => {
        posiciones.set(a.id, { x: idx * PASO_X, y: maxY + PASO_Y * 1.4 });
      });
    }

    return posiciones;
  }

  const FUENTE = "-apple-system, BlinkMacSystemFont, SF Pro Display, Inter, system-ui, sans-serif";

  /**
   * Lee los colores del tema activo desde las variables CSS de <html>.
   */
  function leerColoresTema() {
    const estilo = getComputedStyle(document.documentElement);
    const leer = (nombre, defecto) => estilo.getPropertyValue(nombre).trim() || defecto;
    return {
      superficie: leer("--superficie", "#ffffff"),
      superficie2: leer("--superficie-2", "#e9e9ee"),
      texto: leer("--texto", "#1c1c1e"),
      texto2: leer("--texto-2", "#636369"),
      pista: leer("--pista", "#dcdce1"),
      autoresRelleno: leer("--autores-relleno", "#7340db"),
      autoresTinta: leer("--autores-tinta", "#ffffff"),
      autoresAcento: leer("--autores-acento", "#7340db"),
      obrasAcento: leer("--obras-acento", "#a85300"),
    };
  }

  function crearEstilosCytoscape() {
    const c = leerColoresTema();
    return [
      {
        selector: "node",
        style: {
          shape: "round-rectangle",
          width: "label",
          height: "label",
          padding: "10px 14px",
          label: "data(etiqueta)",
          "text-wrap": "wrap",
          "text-max-width": "165px",
          "text-valign": "center",
          "text-halign": "center",
          "font-family": FUENTE,
          "font-size": FONT_CANON,
          "font-weight": 500,
          "line-height": 1.32,
          "background-color": c.superficie2,
          "border-color": c.texto2,
          "border-width": 1.5,
          "border-style": "dashed",
          color: c.texto,
          "transition-property": "opacity, border-color, border-width, background-color",
          "transition-duration": "150ms",
        },
      },
      {
        selector: "node[?leido]",
        style: {
          "font-size": FONT_LEIDO,
          "font-weight": 800,
          "background-color": c.autoresRelleno,
          "border-color": c.autoresRelleno,
          "border-width": 2,
          "border-style": "solid",
          color: c.autoresTinta,
        },
      },
      {
        selector: "node[?pendientes]",
        style: {
          "border-color": c.obrasAcento,
          "border-width": 3,
          "border-style": "solid",
        },
      },
      {
        selector: "edge",
        style: {
          width: 1.6,
          "curve-style": "bezier",
          "line-color": c.texto2,
          "line-opacity": 0.55,
          "target-arrow-color": c.texto2,
          "target-arrow-shape": "triangle",
          "arrow-scale": 0.95,
          "transition-property": "opacity, line-color, target-arrow-color, width",
          "transition-duration": "150ms",
        },
      },
      {
        selector: "edge[?implicaLeido]",
        style: {
          width: 2.2,
          "line-color": c.autoresAcento,
          "line-opacity": 0.8,
          "target-arrow-color": c.autoresAcento,
        },
      },
      {
        selector: ".oculto",
        style: {
          display: "none",
        },
      },
      {
        selector: "node.seleccionado",
        style: {
          "border-color": c.texto,
          "border-width": 3.5,
          "border-style": "solid",
          "z-index": 20,
        },
      },
      {
        selector: "edge.entrante-sel",
        style: {
          width: 3,
          "line-color": c.obrasAcento,
          "line-opacity": 1,
          "line-style": "dashed",
          "target-arrow-color": c.obrasAcento,
          "z-index": 15,
        },
      },
      {
        selector: "edge.saliente-sel",
        style: {
          width: 3,
          "line-color": c.autoresAcento,
          "line-opacity": 1,
          "target-arrow-color": c.autoresAcento,
          "z-index": 15,
        },
      },
      {
        selector: "node.vecino-sel",
        style: {
          "border-color": c.texto,
          "border-width": 2.2,
          "z-index": 12,
        },
      },
      {
        selector: "node[?leido].vecino-sel",
        style: {
          "border-color": c.texto,
          "border-width": 2.5,
        },
      },
      {
        selector: "node.foco-teclado",
        style: {
          "border-color": c.superficie,
          "border-width": 3,
          "border-style": "solid",
          "underlay-color": c.texto,
          "underlay-opacity": 1,
          "underlay-padding": 5,
          "underlay-shape": "round-rectangle",
          "z-index": 25,
        },
      },
    ];
  }

  function crearGrafo(contenedor, datos, opciones) {
    const opts = opciones || {};
    const tooltip = obtenerTooltip();

    let cy = null;
    let modoLayout = "jerarquico";
    let seleccionActual = null;
    let posicionesJerarquicas = null;
    let lienzo = null;
    let anuncio = null;
    let idsOrdenados = [];
    let idFocoTeclado = null;

    function lineasTooltipAutor(nodo) {
      const autor = nodo.data("autor");
      const esLeido = Boolean(autor.leido);
      const vida =
        autor.vida || window.MapaDatos.formatearRangoAnios(autor.nacimiento, autor.muerte);
      const lineas = [
        { texto: autor.nombre, clase: "tooltip-titulo" },
        { texto: vida, clase: "tooltip-meta" },
      ];
      if (autor.escuela || autor.epoca) {
        lineas.push({
          texto: [autor.escuela, autor.epoca].filter(Boolean).join(" · "),
          clase: "tooltip-meta",
        });
      }
      const nIn = nodo.data("numEntrantes") || 0;
      const nOut = nodo.data("numSalientes") || 0;
      lineas.push({
        texto: "Influyen en él: " + nIn + " · Influye en: " + nOut,
        clase: "tooltip-meta",
      });
      lineas.push({
        texto: esLeido ? "Leído" : "Por leer",
        clase: "tooltip-estado " + (esLeido ? "estado-leido" : "estado-canon"),
      });
      if (nodo.data("pendientes")) lineas.push({ texto: nodo.data("pendientes"), clase: "tooltip-meta" });
      return lineas;
    }

    function mostrarTooltipNodo(nodo, ev) {
      if (!lienzo || !nodo) return;
      const eOrig = ev && ev.originalEvent ? ev.originalEvent : null;
      const rect = lienzo.getBoundingClientRect();
      const pos = nodo.renderedPosition();
      const x = eOrig ? eOrig.clientX : rect.left + pos.x;
      const y = eOrig ? eOrig.clientY : rect.top + pos.y;
      tooltip.mostrar(lineasTooltipAutor(nodo), x, y);
    }

    function actualizarAnuncioNodo(nodo) {
      if (!anuncio || !nodo) return;
      const autor = nodo.data("autor");
      const esLeido = Boolean(autor.leido);
      const vida =
        autor.vida || window.MapaDatos.formatearRangoAnios(autor.nacimiento, autor.muerte);
      const nIn = nodo.data("numEntrantes") || 0;
      const nOut = nodo.data("numSalientes") || 0;
      anuncio.textContent =
        autor.nombre +
        ", " +
        vida +
        ", " +
        (esLeido ? "leído" : "por leer") +
        (nodo.data("pendientes") ? ", " + nodo.data("pendientes") : "") +
        ". Le influyeron: " +
        nIn +
        ". Influyó en: " +
        nOut +
        ". Pulsa Intro o Espacio para abrir su ficha.";
    }

    function enfocarNodoTeclado(id) {
      if (!cy) return;
      const nodo = cy.getElementById(id);
      if (!nodo || nodo.empty()) return;
      if (nodo.hasClass("oculto")) limpiarSeleccion();
      cy.nodes().removeClass("foco-teclado");
      nodo.addClass("foco-teclado");
      idFocoTeclado = id;
      // Con el grafo ampliado, el autor enfocado puede quedar fuera de la vista
      cy.stop();
      if (cy.zoom() < ZOOM_LEGIBLE) cy.zoom(ZOOM_LEGIBLE);
      cy.center(nodo);
      mostrarTooltipNodo(nodo);
      actualizarAnuncioNodo(nodo);
    }

    function quitarFocoTeclado() {
      if (cy) {
        cy.nodes().removeClass("foco-teclado");
      }
      idFocoTeclado = null;
      tooltip.ocultar();
    }

    let vistaInicializada = false;
    let posicionesBase = new Map();

    function guardarPosiciones() {
      posicionesBase = new Map(cy.nodes().map((n) => [n.id(), { ...n.position() }]));
    }

    /** Vuelve al grafo completo, sin selección ni autores ocultos. */
    function restaurarGrafo() {
      cy.elements().removeClass("oculto seleccionado vecino-sel entrante-sel saliente-sel");
      cy.nodes().positions((n) => posicionesBase.get(n.id()) || n.position());
    }

    /**
     * Deja solo al autor y sus influencias directas: a la izquierda quienes le
     * influyeron y a la derecha aquellos en quienes influyó. En el grafo completo
     * están tan lejos unos de otros que encuadrarlos hace ilegibles los nombres.
     */
    function aislarAutor(nodo) {
      const centro = nodo.position();
      const entrantes = nodo.incomers("node");
      const salientes = nodo.outgoers("node").difference(entrantes);

      function colocar(nodos, sentido) {
        const lista = nodos.sort(
          (a, b) => (a.data("autor").nacimiento || 0) - (b.data("autor").nacimiento || 0)
        );
        const columnas = Math.ceil(lista.length / FILAS_VECINOS);
        const filas = Math.ceil(lista.length / columnas);
        lista.forEach((n, i) => {
          const columna = Math.floor(i / filas);
          const enColumna = Math.min(filas, lista.length - columna * filas);
          n.position({
            x: centro.x + sentido * PASO_X * (columna + 1),
            y: centro.y + ((i % filas) - (enColumna - 1) / 2) * PASO_Y_VECINOS,
          });
        });
      }

      cy.elements().difference(nodo.closedNeighborhood()).addClass("oculto");
      colocar(entrantes, -1);
      colocar(salientes, 1);
    }

    /**
     * Calcula el zoom máximo para encuadrar una colección sin superar maxZoom.
     */
    function zoomParaEncuadrar(eles, padding, maxZoom) {
      if (!cy || !eles || eles.empty()) return ZOOM_LEGIBLE;
      const bb = eles.boundingBox();
      const anchoLienzo = Math.max(120, cy.width() - padding * 2);
      const altoLienzo = Math.max(120, cy.height() - padding * 2);
      const zX = bb.w > 0 ? anchoLienzo / bb.w : maxZoom;
      const zY = bb.h > 0 ? altoLienzo / bb.h : maxZoom;
      const z = Math.min(zX, zY, maxZoom);
      return Math.max(ZOOM_MIN, z);
    }

    function centroDe(eles) {
      const bb = eles.boundingBox();
      return {
        x: (bb.x1 + bb.x2) / 2,
        y: (bb.y1 + bb.y2) / 2,
      };
    }

    /**
     * Elige el nodo leído más próximo al centro del conjunto leído, para garantizar
     * que una vista con zoom legible siempre esté centrada en autores leídos reales.
     */
    function nodoAnclaLeido(nodosLeidos) {
      const xs = [];
      const ys = [];
      nodosLeidos.forEach((n) => {
        const p = n.position();
        xs.push(p.x);
        ys.push(p.y);
      });
      xs.sort((a, b) => a - b);
      ys.sort((a, b) => a - b);
      const medX = xs[Math.floor(xs.length / 2)];
      const medY = ys[Math.floor(ys.length / 2)];

      let mejor = nodosLeidos.first();
      let mejorDist = Infinity;
      nodosLeidos.forEach((n) => {
        const p = n.position();
        const d = Math.hypot(p.x - medX, p.y - medY);
        if (d < mejorDist) {
          mejorDist = d;
          mejor = n;
        }
      });
      return mejor;
    }

    function encuadrarInicial() {
      if (!cy) return;
      const todos = cy.elements();
      if (todos.empty()) return;

      // Si el grafo completo ya se lee a >= 12 px (p. ej. datos.ejemplo.json), mostrarlo entero
      const zoomCompleto = zoomParaEncuadrar(todos, PADDING_VISTA, ZOOM_MAX_ENCUADRE);
      if (zoomCompleto >= ZOOM_LEGIBLE) {
        cy.fit(todos, PADDING_VISTA);
        if (cy.zoom() > ZOOM_MAX_ENCUADRE) {
          cy.zoom({ level: ZOOM_MAX_ENCUADRE, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
        }
        return;
      }

      // Con muchos autores (canon completo), enfocar en los autores leídos con zoom legible
      const nodosLeidos = cy.nodes("[?leido]");
      if (!nodosLeidos.empty()) {
        const zoomLeidos = zoomParaEncuadrar(nodosLeidos, PADDING_VISTA, ZOOM_MAX_ENCUADRE);
        if (zoomLeidos >= ZOOM_LEGIBLE) {
          cy.zoom(Math.min(ZOOM_MAX_ENCUADRE, Math.max(ZOOM_LEGIBLE, zoomLeidos)));
          cy.center(nodosLeidos);
          return;
        }
        const ancla = nodoAnclaLeido(nodosLeidos);
        cy.zoom(ZOOM_LEGIBLE);
        cy.center(ancla);
        return;
      }

      // Sin autores leídos todavía: mostrar la raíz/inicio del grafo a tamaño legible
      const primerNodo = cy.nodes().min((n) => n.position().x).ele;
      cy.zoom(ZOOM_LEGIBLE);
      if (primerNodo && !primerNodo.empty()) {
        cy.center(primerNodo);
      } else {
        cy.center(centroDe(todos));
      }
    }

    function encuadrarAutor(nodo, animar) {
      if (!cy || !nodo || nodo.empty()) return;
      const grupo = nodo.closedNeighborhood("node");
      const margen = Math.min(PADDING_SELECCION, cy.width() * 0.04);
      const targetZoom = zoomParaEncuadrar(grupo, margen, ZOOM_MAX_ENCUADRE);

      cy.stop();
      if (animar) {
        cy.animate({
          zoom: targetZoom,
          center: { eles: grupo },
          duration: DURACION_ANIM,
          easing: "ease-out-cubic",
        });
      } else {
        cy.fit(grupo, margen);
        if (cy.zoom() > ZOOM_MAX_ENCUADRE) {
          cy.zoom(ZOOM_MAX_ENCUADRE);
          cy.center(grupo);
        }
      }
    }

    function inicializar() {
      if (cy) return true;
      contenedor.textContent = "";

      if (typeof window.cytoscape !== "function") {
        const aviso = crearHtml(
          "div",
          "aviso-estado es-error grafo-error",
          "No se pudo cargar la librería Cytoscape.js desde cdn.jsdelivr.net. Comprueba la conexión a internet para ver el grafo de influencias."
        );
        contenedor.appendChild(aviso);
        return false;
      }

      const { nodos, aristas, entrantes, salientes, relaciones } = construirElementos(datos);
      idsOrdenados = nodos.map((n) => n.data.id);

      lienzo = crearHtml("div", "grafo-lienzo");
      lienzo.setAttribute("tabindex", "0");
      lienzo.setAttribute("role", "application");
      lienzo.setAttribute("aria-roledescription", "grafo interactivo");
      lienzo.setAttribute(
        "aria-label",
        "Grafo de influencias entre " +
          nodos.length +
          " autores y " +
          aristas.length +
          " relaciones. Usa las flechas para recorrer los autores, Intro o Espacio para abrir la ficha y Escape para limpiar la selección."
      );
      lienzo.setAttribute("aria-describedby", "grafo-descripcion");
      lienzo.setAttribute("aria-details", "grafo-alternativa");
      contenedor.appendChild(lienzo);

      const alternativa = crearHtml("div", "grafo-alternativa sr-only");
      alternativa.id = "grafo-alternativa";
      const resumenGrafo = crearHtml(
        "p",
        "",
        "Grafo de influencias entre " +
          nodos.length +
          " autores y " +
          aristas.length +
          " relaciones. Cada flecha va del autor que influye al influido."
      );
      resumenGrafo.id = "grafo-descripcion";
      alternativa.appendChild(resumenGrafo);

      alternativa.appendChild(
        crearHtml("h2", "grafo-alternativa-titulo", "Alternativa textual del grafo")
      );
      alternativa.appendChild(
        crearHtml("h3", "grafo-alternativa-subtitulo", "Autores")
      );
      const listaAutores = crearHtml("ul", "grafo-alternativa-lista");
      for (const nodo of nodos) {
        listaAutores.appendChild(
          crearHtml(
            "li",
            "",
            nodo.data.nombre + (nodo.data.leido ? ", leído" : ", por leer")
          )
        );
      }
      alternativa.appendChild(listaAutores);

      alternativa.appendChild(
        crearHtml("h3", "grafo-alternativa-subtitulo", "Relaciones de influencia")
      );
      const listaRelaciones = crearHtml("ul", "grafo-alternativa-lista");
      if (relaciones.length > 0) {
        for (const relacion of relaciones) {
          listaRelaciones.appendChild(
            crearHtml("li", "", relacion.origen + " influye en " + relacion.destino)
          );
        }
      } else {
        listaRelaciones.appendChild(
          crearHtml("li", "", "No hay relaciones de influencia registradas.")
        );
      }
      alternativa.appendChild(listaRelaciones);
      contenedor.appendChild(alternativa);

      anuncio = crearHtml("div", "grafo-anuncio sr-only");
      anuncio.setAttribute("aria-live", "polite");
      contenedor.appendChild(anuncio);

      posicionesJerarquicas = calcularPosicionesJerarquicas(
        datos.autores,
        entrantes,
        salientes
      );

      cy = window.cytoscape({
        container: lienzo,
        elements: [...nodos, ...aristas],
        style: crearEstilosCytoscape(),
        minZoom: ZOOM_MIN,
        maxZoom: ZOOM_MAX,
        wheelSensitivity: 0.25,
        boxSelectionEnabled: false,
        layout: {
          name: "preset",
          positions: (node) => posicionesJerarquicas.get(node.id()) || { x: 0, y: 0 },
          fit: false,
        },
      });

      guardarPosiciones();

      cy.on("tap", "node", (ev) => {
        const id = ev.target.id();
        cy.nodes().removeClass("foco-teclado");
        idFocoTeclado = null;
        tooltip.ocultar();
        window.MapaDatos.emitirSeleccion("autor", id);
      });

      cy.on("tap", (ev) => {
        if (ev.target === cy) {
          quitarFocoTeclado();
          limpiarSeleccion();
        }
      });

      cy.on("mouseover", "node", (ev) => {
        mostrarTooltipNodo(ev.target, ev);
        lienzo.style.cursor = "pointer";
      });

      cy.on("mousemove", "node", (ev) => {
        const eOrig = ev.originalEvent;
        if (eOrig) {
          tooltip.posicionar(eOrig.clientX, eOrig.clientY);
        }
      });

      cy.on("mouseout", "node", () => {
        lienzo.style.cursor = "grab";
        if (idFocoTeclado && document.activeElement === lienzo) {
          const nodo = cy.getElementById(idFocoTeclado);
          if (!nodo.empty()) {
            mostrarTooltipNodo(nodo);
            return;
          }
        }
        tooltip.ocultar();
      });

      cy.on("drag", () => {
        tooltip.ocultar();
      });

      lienzo.addEventListener("focus", () => {
        let focoVisible = true;
        try {
          focoVisible = lienzo.matches(":focus-visible");
        } catch (_err) {
          focoVisible = true;
        }
        if (focoVisible && !idFocoTeclado && idsOrdenados.length > 0) {
          enfocarNodoTeclado(idsOrdenados[0]);
        }
      });

      lienzo.addEventListener("blur", () => {
        quitarFocoTeclado();
      });

      lienzo.addEventListener("keydown", (ev) => {
        if (!cy) return;
        if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
        const total = idsOrdenados.length;
        if (!total) return;

        if (ev.key === "Escape") {
          ev.preventDefault();
          quitarFocoTeclado();
          limpiarSeleccion();
          return;
        }

        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          if (!idFocoTeclado) {
            enfocarNodoTeclado(idsOrdenados[0]);
          } else {
            window.MapaDatos.emitirSeleccion("autor", idFocoTeclado);
          }
          return;
        }

        const actual = idFocoTeclado ? idsOrdenados.indexOf(idFocoTeclado) : -1;
        let siguiente = null;
        if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
          siguiente = actual < 0 ? 0 : (actual + 1) % total;
        } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
          siguiente = actual <= 0 ? total - 1 : actual - 1;
        } else if (ev.key === "Home") {
          siguiente = 0;
        } else if (ev.key === "End") {
          siguiente = total - 1;
        }
        if (siguiente === null) return;
        ev.preventDefault();
        enfocarNodoTeclado(idsOrdenados[siguiente]);
      });

      // Resaltar si ya había una selección hecha en la línea temporal
      aplicarSeleccionVisual();

      // Nota inferior con indicación de dirección de flechas y manejo por teclado
      const nota = crearHtml(
        "p",
        "grafo-nota-pie",
        "Las flechas apuntan del autor que influye al influido. Pulsa un autor para ver solo sus influencias directas, y el fondo o «Centrar» para volver al grafo entero. Arrastra para mover y usa la rueda para acercar o alejar. Con el teclado, recorre los autores con las flechas y abre su ficha con Intro o Espacio."
      );
      contenedor.appendChild(nota);

      return true;
    }

    function limpiarSeleccion() {
      const previa = seleccionActual;
      seleccionActual = null;
      if (!cy) return;
      restaurarGrafo();
      if (previa && previa.tipo === "autor") {
        cy.stop();
        cy.zoom(ZOOM_LEGIBLE);
        cy.center(cy.getElementById(previa.id));
      }
    }

    function aplicarSeleccionVisual() {
      if (!cy) return null;
      restaurarGrafo();

      if (!seleccionActual || seleccionActual.tipo !== "autor") {
        return null;
      }

      const nodo = cy.getElementById(seleccionActual.id);
      if (!nodo || nodo.empty()) return null;

      nodo.addClass("seleccionado");
      nodo.neighborhood("node").addClass("vecino-sel");
      nodo.incomers("edge").addClass("entrante-sel");
      nodo.outgoers("edge").addClass("saliente-sel");
      aislarAutor(nodo);
      return nodo;
    }

    function aplicarLayout(modo) {
      if (!cy) return;
      modoLayout = modo;
      restaurarGrafo();
      if (modo === "fuerzas") {
        cy.layout({
          name: "cose",
          animate: false,
          fit: false,
          padding: PADDING_VISTA,
          idealEdgeLength: 145,
          nodeRepulsion: 16000,
          edgeElasticity: 90,
          gravity: 0.25,
          numIter: 800,
        }).run();
      } else {
        cy.layout({
          name: "preset",
          positions: (node) => posicionesJerarquicas.get(node.id()) || { x: 0, y: 0 },
          fit: false,
        }).run();
      }
      guardarPosiciones();

      const nodoSel = aplicarSeleccionVisual();
      if (nodoSel) {
        encuadrarAutor(nodoSel, true);
      } else {
        encuadrarInicial();
      }

      if (typeof opts.onLayoutChange === "function") {
        opts.onLayoutChange(modoLayout);
      }
    }

    function centrar() {
      if (!cy) return;
      seleccionActual = null;
      restaurarGrafo();
      cy.stop();
      cy.resize();
      cy.animate({
        fit: {
          eles: cy.elements(),
          padding: PADDING_VISTA,
        },
        duration: DURACION_ANIM,
        easing: "ease-out-cubic",
      });
    }

    function mostrar() {
      tooltip.ocultar();
      const ok = inicializar();
      if (!ok || !cy) return;
      requestAnimationFrame(() => {
        cy.resize();
        const nodoSel = aplicarSeleccionVisual();
        if (nodoSel) {
          encuadrarAutor(nodoSel, false);
        } else if (!vistaInicializada) {
          encuadrarInicial();
        }
        vistaInicializada = true;
      });
    }

    // Los colores salen del tema: se reaplican al cambiarlo, sin recargar.
    document.addEventListener("temacambiado", () => {
      if (cy) cy.style(crearEstilosCytoscape());
    });

    document.addEventListener("seleccion", (ev) => {
      seleccionActual = ev.detail || null;
      const nodoSel = aplicarSeleccionVisual();
      if (!nodoSel || !cy) return;
      // Solo encuadrar si el panel del grafo está visible; esperar al reflow de la ficha lateral
      if (!contenedor.hidden) {
        requestAnimationFrame(() => {
          cy.resize();
          encuadrarAutor(nodoSel, true);
        });
      }
    });

    return {
      mostrar,
      centrar,
      aplicarLayout,
      limpiarSeleccion,
      getLayout: () => modoLayout,
    };
  }

  window.MapaGrafo = {
    crearGrafo,
  };
})();
