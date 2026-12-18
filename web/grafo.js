(function () {
  "use strict";

  const PASO_X = 220;
  const PASO_Y = 104;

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

    function mostrar(lineas, x, y) {
      tip.textContent = "";
      for (const linea of lineas) {
        tip.appendChild(crearHtml("div", linea.clase || "tooltip-linea", linea.texto));
      }
      tip.hidden = false;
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

    function ocultar() {
      tip.hidden = true;
    }

    return { mostrar, ocultar };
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
          numEntrantes: (entrantes.get(autor.id) || []).length,
          numSalientes: (salientes.get(autor.id) || []).length,
          autor,
        },
      });
    }

    return { nodos, aristas, entrantes, salientes };
  }

  /**
   * Calcula posiciones jerárquicas izquierda → derecha según la profundidad
   * en el grafo de influencias (con protección frente a posibles ciclos).
   */
  function calcularPosicionesJerarquicas(autores, entrantes, salientes) {
    const porId = new Map();
    for (const a of autores) {
      if (a && typeof a.id === "string") porId.set(a.id, a);
    }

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

      // Si no es la primera capa, ordenar ligeramente por posición media de sus predecesores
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
        // Desplazamiento vertical sutil para evitar líneas completamente rectas y colisiones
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

  function crearEstilosCytoscape() {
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
          "text-max-width": "155px",
          "text-valign": "center",
          "text-halign": "center",
          "font-family": "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
          "font-size": 12,
          "font-weight": 500,
          "line-height": 1.35,
          "background-color": "#e3ded4",
          "border-color": "#948d80",
          "border-width": 1.5,
          color: "#2f2c26",
          "transition-property": "opacity, border-color, border-width, background-color",
          "transition-duration": "150ms",
        },
      },
      {
        selector: "node[?leido]",
        style: {
          "font-family": "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif",
          "font-size": 13,
          "font-weight": 600,
          "background-color": "#245a6e",
          "border-color": "#163b49",
          "border-width": 2,
          color: "#fffcf7",
        },
      },
      {
        selector: "edge",
        style: {
          width: 1.6,
          "curve-style": "bezier",
          "line-color": "#b4aca0",
          "target-arrow-color": "#948d80",
          "target-arrow-shape": "triangle",
          "arrow-scale": 0.95,
          "transition-property": "opacity, line-color, target-arrow-color, width",
          "transition-duration": "150ms",
        },
      },
      {
        selector: "edge[?implicaLeido]",
        style: {
          width: 1.9,
          "line-color": "#7b9199",
          "target-arrow-color": "#58727c",
        },
      },
      {
        selector: ".atenuado",
        style: {
          opacity: 0.22,
        },
      },
      {
        selector: "node.seleccionado",
        style: {
          "border-color": "#c85a32",
          "border-width": 3.5,
          "z-index": 20,
        },
      },
      {
        selector: "edge.entrante-sel",
        style: {
          width: 2.8,
          "line-color": "#c85a32",
          "target-arrow-color": "#c85a32",
          "z-index": 15,
        },
      },
      {
        selector: "edge.saliente-sel",
        style: {
          width: 2.8,
          "line-color": "#245a6e",
          "target-arrow-color": "#245a6e",
          "z-index": 15,
        },
      },
      {
        selector: "node.vecino-sel",
        style: {
          "border-color": "#5c564c",
          "border-width": 2.2,
          "z-index": 12,
        },
      },
      {
        selector: "node[?leido].vecino-sel",
        style: {
          "border-color": "#0e2a34",
          "border-width": 2.5,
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

      lienzo = crearHtml("div", "grafo-lienzo");
      lienzo.setAttribute("role", "img");
      lienzo.setAttribute(
        "aria-label",
        "Grafo de influencias filosóficas entre autores. Las flechas van del autor que influye al influido."
      );
      contenedor.appendChild(lienzo);

      const { nodos, aristas, entrantes, salientes } = construirElementos(datos);
      posicionesJerarquicas = calcularPosicionesJerarquicas(
        datos.autores,
        entrantes,
        salientes
      );

      cy = window.cytoscape({
        container: lienzo,
        elements: [...nodos, ...aristas],
        style: crearEstilosCytoscape(),
        minZoom: 0.25,
        maxZoom: 2.5,
        wheelSensitivity: 0.25,
        boxSelectionEnabled: false,
        layout: {
          name: "preset",
          positions: (node) => posicionesJerarquicas.get(node.id()) || { x: 0, y: 0 },
          fit: true,
          padding: 46,
        },
      });

      cy.on("tap", "node", (ev) => {
        const id = ev.target.id();
        window.MapaDatos.emitirSeleccion("autor", id);
      });

      cy.on("tap", (ev) => {
        if (ev.target === cy) {
          limpiarSeleccion();
        }
      });

      cy.on("mouseover", "node", (ev) => {
        const nodo = ev.target;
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
          texto: esLeido ? "Leído" : "En el canon (sin leer)",
          clase: "tooltip-estado " + (esLeido ? "estado-leido" : "estado-canon"),
        });

        const eOrig = ev.originalEvent;
        const rect = lienzo.getBoundingClientRect();
        const x = eOrig ? eOrig.clientX : rect.left + nodo.renderedPosition().x;
        const y = eOrig ? eOrig.clientY : rect.top + nodo.renderedPosition().y;
        tooltip.mostrar(lineas, x, y);
        lienzo.style.cursor = "pointer";
      });

      cy.on("mousemove", "node", (ev) => {
        const eOrig = ev.originalEvent;
        if (eOrig) {
          const tip = document.querySelector(".mapa-tooltip");
          if (tip && !tip.hidden) {
            const margen = 14;
            const rect = tip.getBoundingClientRect();
            let left = eOrig.clientX + margen;
            let top = eOrig.clientY + margen;
            if (left + rect.width > window.innerWidth - 12) {
              left = Math.max(12, eOrig.clientX - rect.width - margen);
            }
            if (top + rect.height > window.innerHeight - 12) {
              top = Math.max(12, eOrig.clientY - rect.height - margen);
            }
            tip.style.left = left + "px";
            tip.style.top = top + "px";
          }
        }
      });

      cy.on("mouseout", "node", () => {
        tooltip.ocultar();
        lienzo.style.cursor = "grab";
      });

      cy.on("drag", () => {
        tooltip.ocultar();
      });

      // Resaltar si ya había una selección hecha en la línea temporal
      aplicarSeleccionVisual();

      // Nota inferior con indicación de dirección de flechas
      const nota = crearHtml(
        "p",
        "grafo-nota-pie",
        "Las flechas apuntan del autor que influye al influido. Arrastra para mover, usa la rueda para zoom o pulsa un nodo para seleccionarlo."
      );
      contenedor.appendChild(nota);

      return true;
    }

    function limpiarSeleccion() {
      seleccionActual = null;
      if (!cy) return;
      cy.elements().removeClass("atenuado seleccionado vecino-sel entrante-sel saliente-sel");
    }

    function aplicarSeleccionVisual() {
      if (!cy) return;
      cy.elements().removeClass("atenuado seleccionado vecino-sel entrante-sel saliente-sel");

      if (!seleccionActual || seleccionActual.tipo !== "autor") {
        return;
      }

      const nodo = cy.getElementById(seleccionActual.id);
      if (!nodo || nodo.empty()) return;

      const entrantes = nodo.incomers("edge");
      const salientes = nodo.outgoers("edge");
      const vecinos = nodo.neighborhood("node");

      cy.elements().addClass("atenuado");
      nodo.removeClass("atenuado").addClass("seleccionado");
      vecinos.removeClass("atenuado").addClass("vecino-sel");
      entrantes.removeClass("atenuado").addClass("entrante-sel");
      salientes.removeClass("atenuado").addClass("saliente-sel");
    }

    function aplicarLayout(modo) {
      if (!cy) return;
      modoLayout = modo;
      if (modo === "fuerzas") {
        cy.layout({
          name: "cose",
          animate: false,
          padding: 46,
          idealEdgeLength: 135,
          nodeRepulsion: 14000,
          edgeElasticity: 90,
          gravity: 0.25,
          numIter: 800,
        }).run();
      } else {
        cy.layout({
          name: "preset",
          positions: (node) => posicionesJerarquicas.get(node.id()) || { x: 0, y: 0 },
          fit: true,
          padding: 46,
        }).run();
      }
      if (typeof opts.onLayoutChange === "function") {
        opts.onLayoutChange(modoLayout);
      }
    }

    function centrar() {
      if (!cy) return;
      cy.fit(undefined, 46);
    }

    function mostrar() {
      tooltip.ocultar();
      const ok = inicializar();
      if (!ok || !cy) return;
      requestAnimationFrame(() => {
        cy.resize();
        cy.fit(undefined, 46);
      });
    }

    document.addEventListener("seleccion", (ev) => {
      seleccionActual = ev.detail || null;
      aplicarSeleccionVisual();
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
