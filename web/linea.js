(function () {
  "use strict";

  const NS_SVG = "http://www.w3.org/2000/svg";
  const ESCUELA_DEFECTO = "Sin escuela";
  const ANIO_MIN = -500;
  const ANIO_MAX = 2000;
  const BASE_ANCHO_EJE = 1760;
  const ANCHO_MARGEN_IZQ = 26;
  const ANCHO_MARGEN_DER = 36;
  const ALTO_CARRIL = 44;
  const PADDING_FILA_Y = 12;
  const ALTO_BARRA = 16;
  const ALTO_EJE = 66;
  const UMBRAL_VIVO = 1920;

  // Escala por tramos no lineal: antes de Cristo y Edad Media comprimidos
  // respecto a la filosofía moderna y contemporánea.
  // Densidades relativas (% del ancho / año):
  //   -500 → 1 d.C.   (500 años):  32%  (0.064%/año, comprimida a.C.)
  //   1 d.C. → 1500  (1499 años):  28%  (0.019%/año, Edad Media comprimida)
  //   1500 → 2000     (500 años):  40%  (0.080%/año, Moderna/Contemporánea)
  const TRAMOS = [
    { anio: -500, frac: 0.0 },
    { anio: 1, frac: 0.32 },
    { anio: 1500, frac: 0.6 },
    { anio: 2000, frac: 1.0 },
  ];

  const MARCAS_EJE = [
    { anio: -500, etiqueta: "500 a.C.", mayor: true },
    { anio: -400, etiqueta: "400 a.C.", mayor: true },
    { anio: -300, etiqueta: "300 a.C.", mayor: false },
    { anio: -200, etiqueta: "200 a.C.", mayor: false },
    { anio: -100, etiqueta: "100 a.C.", mayor: false },
    { anio: 1, etiqueta: "1 d.C.", mayor: true, frontera: true },
    { anio: 500, etiqueta: "500", mayor: false },
    { anio: 1000, etiqueta: "1000", mayor: true },
    { anio: 1500, etiqueta: "1500", mayor: true, frontera: true },
    { anio: 1600, etiqueta: "1600", mayor: false },
    { anio: 1700, etiqueta: "1700", mayor: true },
    { anio: 1800, etiqueta: "1800", mayor: false },
    { anio: 1900, etiqueta: "1900", mayor: true },
    { anio: 2000, etiqueta: "2000", mayor: true },
  ];

  const BANDAS_ERA = [
    {
      inicio: -500,
      fin: 1,
      etiqueta: "Antigüedad (escala comprimida a.C.)",
      etiquetaMedia: "Antigüedad (a.C.)",
      etiquetaCorta: "a.C.",
    },
    {
      inicio: 1,
      fin: 1500,
      etiqueta: "Antigüedad tardía y Edad Media (comprimida)",
      etiquetaMedia: "Antigüedad tardía y Edad Media",
      etiquetaCorta: "Edad Media",
    },
    {
      inicio: 1500,
      fin: 2000,
      etiqueta: "Edad Moderna y Contemporánea",
      etiquetaMedia: "Moderna y Contemporánea",
      etiquetaCorta: "Moderna / Cont.",
    },
  ];

  /**
   * Convierte un año entero (sin año 0) a una coordenada continua.
   * -1 -> -1, 1 -> 0, de modo que entre 1 a.C. y 1 d.C. hay exactamente 1 año.
   */
  function aContinuo(anio) {
    if (anio < 0) return anio;
    if (anio === 0) return -1;
    return anio - 1;
  }

  function fraccionDesdeAnio(anio) {
    const c = aContinuo(anio);
    const cMin = aContinuo(TRAMOS[0].anio);
    const cMax = aContinuo(TRAMOS[TRAMOS.length - 1].anio);

    if (c <= cMin) return 0;
    if (c >= cMax) {
      // Ligera extensión si un autor vive más allá del 2000
      return 1 + (c - cMax) * (0.4 / 500);
    }

    for (let i = 0; i < TRAMOS.length - 1; i++) {
      const a = TRAMOS[i];
      const b = TRAMOS[i + 1];
      const ca = aContinuo(a.anio);
      const cb = aContinuo(b.anio);
      if (c >= ca && c <= cb) {
        const t = (c - ca) / (cb - ca);
        return a.frac + t * (b.frac - a.frac);
      }
    }
    return 1;
  }

  function crearSvg(tag, attrs) {
    const el = document.createElementNS(NS_SVG, tag);
    if (attrs) {
      for (const [clave, valor] of Object.entries(attrs)) {
        if (valor !== null && valor !== undefined) {
          el.setAttribute(clave, String(valor));
        }
      }
    }
    return el;
  }

  function crearHtml(tag, clase, texto) {
    const el = document.createElement(tag);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = texto;
    return el;
  }

  /**
   * Calcula la posición horizontal (en año continuo) de cada obra de un autor.
   * Regla del contrato:
   *  - Con `fecha`: posición exacta (`aproximada: false`).
   *  - Sin `fecha`: repartidas a intervalos iguales, por `orden`, entre el 40 %
   *    de la vida del autor y su muerte (`aproximada: true`).
   */
  function calcularObrasAutor(autor, obrasAutor, anioActual) {
    const nac = autor.nacimiento;
    let fin = null;
    if (typeof autor.muerte === "number") {
      fin = autor.muerte;
    } else if (typeof nac === "number" && nac > UMBRAL_VIVO) {
      fin = anioActual;
    }

    const ordenadas = [...obrasAutor].sort((a, b) => {
      const oa = typeof a.orden === "number" ? a.orden : Infinity;
      const ob = typeof b.orden === "number" ? b.orden : Infinity;
      if (oa !== ob) return oa - ob;
      return String(a.id).localeCompare(String(b.id));
    });

    const sinFecha = ordenadas.filter(
      (o) => typeof o.fecha !== "number" || !Number.isFinite(o.fecha)
    );
    const indiceSinFecha = new Map();
    sinFecha.forEach((o, idx) => indiceSinFecha.set(o.id, idx));

    const resultado = [];
    for (const obra of ordenadas) {
      if (typeof obra.fecha === "number" && Number.isFinite(obra.fecha)) {
        resultado.push({
          obra,
          anio: obra.fecha,
          aproximada: false,
        });
      } else if (typeof nac === "number" && typeof fin === "number" && fin > nac) {
        const cNac = aContinuo(nac);
        const cFin = aContinuo(fin);
        const inicio40 = cNac + 0.4 * (cFin - cNac);
        const total = sinFecha.length;
        const idx = indiceSinFecha.get(obra.id) || 0;
        const t = total === 1 ? 0.5 : (idx + 0.5) / total;
        const cPos = inicio40 + t * (cFin - inicio40);
        // Reconvertir continuo -> entero para mostrar referencia aproximada
        const anioAprox = cPos < 0 ? Math.round(cPos) : Math.round(cPos + 1);
        resultado.push({
          obra,
          anio: cPos < 0 ? cPos : cPos + 1,
          anioTexto: anioAprox === 0 ? -1 : anioAprox,
          aproximada: true,
        });
      } else if (typeof nac === "number") {
        resultado.push({
          obra,
          anio: nac,
          anioTexto: nac,
          aproximada: true,
        });
      }
    }
    return resultado;
  }

  /**
   * Agrupa autores con nacimiento numérico por escuela.
   * Las filas se ordenan por el nacimiento más temprano; «Sin escuela» al final.
   */
  function agruparPorEscuela(autores) {
    const grupos = new Map();
    const sinNacimiento = [];

    for (const autor of autores) {
      if (typeof autor.nacimiento !== "number" || !Number.isFinite(autor.nacimiento)) {
        sinNacimiento.push(autor);
        continue;
      }
      const escuela =
        typeof autor.escuela === "string" && autor.escuela.trim()
          ? autor.escuela.trim()
          : ESCUELA_DEFECTO;
      if (!grupos.has(escuela)) {
        grupos.set(escuela, []);
      }
      grupos.get(escuela).push(autor);
    }

    const filas = Array.from(grupos.entries()).map(([escuela, lista]) => {
      lista.sort((a, b) => {
        if (a.nacimiento !== b.nacimiento) return a.nacimiento - b.nacimiento;
        return String(a.id).localeCompare(String(b.id));
      });
      return {
        escuela,
        autores: lista,
        minNacimiento: lista[0].nacimiento,
      };
    });

    filas.sort((a, b) => {
      if (a.escuela === ESCUELA_DEFECTO) return 1;
      if (b.escuela === ESCUELA_DEFECTO) return -1;
      if (a.minNacimiento !== b.minNacimiento) return a.minNacimiento - b.minNacimiento;
      return a.escuela.localeCompare(b.escuela, "es");
    });

    return { filas, sinNacimiento };
  }

  /**
   * Asigna sub-carriles dentro de una fila de escuela para evitar solapamientos
   * entre barras y etiquetas.
   */
  function empaquetarCarriles(items, anchoEje) {
    const carriles = [];
    for (const item of items) {
      // Reservar espacio aproximado para el nombre junto a la barra
      const anchoTexto = Math.min(220, item.autor.nombre.length * 7.2 + 18);
      const usarIzquierda = item.xFin > anchoEje * 0.86;
      const izq = usarIzquierda ? item.xIni - anchoTexto : item.xIni;
      const der = usarIzquierda ? item.xFin + 6 : Math.max(item.xFin + anchoTexto, item.xFin + 8);
      item.etiquetaIzq = usarIzquierda;

      let colocado = false;
      for (let c = 0; c < carriles.length; c++) {
        if (izq >= carriles[c] + 10) {
          item.carril = c;
          carriles[c] = der;
          colocado = true;
          break;
        }
      }
      if (!colocado) {
        item.carril = carriles.length;
        carriles.push(der);
      }
    }
    return Math.max(1, carriles.length);
  }

  function crearTooltip() {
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
        const p = crearHtml("div", linea.clase || "tooltip-linea", linea.texto);
        tip.appendChild(p);
      }
      tip.hidden = false;
      posicionar(x, y);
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

    function ocultar() {
      tip.hidden = true;
    }

    return { mostrar, posicionar, ocultar };
  }

  function crearLineaTemporal(contenedor, datos, opciones) {
    const opts = opciones || {};
    const anioActual = new Date().getFullYear();
    const tooltip = crearTooltip();
    const { filas, sinNacimiento } = agruparPorEscuela(datos.autores);

    const obrasPorAutor = new Map();
    for (const obra of datos.obras) {
      if (!obra || typeof obra.autor !== "string") continue;
      if (!obrasPorAutor.has(obra.autor)) {
        obrasPorAutor.set(obra.autor, []);
      }
      obrasPorAutor.get(obra.autor).push(obra);
    }

    let zoom = 1;
    let seleccionActual = null;
    let anchoEjeActual = BASE_ANCHO_EJE;

    contenedor.textContent = "";
    const estructura = crearHtml("div", "linea-estructura");
    const columnaEscuelas = crearHtml("div", "linea-escuelas");
    const encabezadoEscuelas = crearHtml("div", "linea-escuelas-cabecera", "Escuela");
    columnaEscuelas.appendChild(encabezadoEscuelas);

    const cuerpoEscuelas = crearHtml("div", "linea-escuelas-cuerpo");
    columnaEscuelas.appendChild(cuerpoEscuelas);

    const scrollContenedor = crearHtml("div", "linea-scroll");
    scrollContenedor.setAttribute("tabindex", "0");
    scrollContenedor.setAttribute("role", "region");
    scrollContenedor.setAttribute(
      "aria-label",
      "Línea temporal desplazable horizontalmente. Usa las flechas izquierda y derecha para desplazarla."
    );

    estructura.appendChild(columnaEscuelas);
    estructura.appendChild(scrollContenedor);
    contenedor.appendChild(estructura);

    let notaSinFecha = null;
    if (sinNacimiento.length > 0) {
      const nombres = sinNacimiento.map((a) => a.nombre).join(", ");
      const plural = sinNacimiento.length === 1 ? "autor sin fecha de nacimiento no aparece" : "autores sin fecha de nacimiento no aparecen";
      notaSinFecha = crearHtml(
        "p",
        "linea-nota-pie",
        sinNacimiento.length +
          " " +
          plural +
          " en la línea temporal, pero sí en el grafo: " +
          nombres +
          "."
      );
      contenedor.appendChild(notaSinFecha);
    }

    function xDeAnio(anio, anchoEje) {
      return ANCHO_MARGEN_IZQ + fraccionDesdeAnio(anio) * anchoEje;
    }

    function actualizarSeleccionVisual() {
      const autoresEls = scrollContenedor.querySelectorAll(".autor-item");
      autoresEls.forEach((el) => {
        const esSel =
          seleccionActual &&
          seleccionActual.tipo === "autor" &&
          el.dataset.id === seleccionActual.id;
        el.classList.toggle("esta-seleccionado", Boolean(esSel));
      });
      const obrasEls = scrollContenedor.querySelectorAll(".obra-marca");
      obrasEls.forEach((el) => {
        const esSel =
          seleccionActual &&
          seleccionActual.tipo === "obra" &&
          el.dataset.id === seleccionActual.id;
        el.classList.toggle("esta-seleccionado", Boolean(esSel));
      });
    }

    function renderizar() {
      anchoEjeActual = Math.round(BASE_ANCHO_EJE * zoom);
      const anchoSvg = ANCHO_MARGEN_IZQ + anchoEjeActual + ANCHO_MARGEN_DER;

      // Preparar filas y calcular alturas según sub-carriles
      const filasCalculadas = [];
      let yActual = ALTO_EJE;

      for (const fila of filas) {
        const items = fila.autores.map((autor) => {
          const nac = autor.nacimiento;
          const tieneMuerte = typeof autor.muerte === "number" && Number.isFinite(autor.muerte);
          const vivo = !tieneMuerte && nac > UMBRAL_VIVO;
          const soloNacimiento = !tieneMuerte && nac <= UMBRAL_VIVO;
          const finAnio = tieneMuerte ? autor.muerte : vivo ? Math.min(anioActual, ANIO_MAX) : nac;

          const xNac = xDeAnio(nac, anchoEjeActual);
          const xFinBruto = xDeAnio(finAnio, anchoEjeActual);
          const xFin = soloNacimiento ? xNac : Math.max(xNac + 10, xFinBruto);

          return {
            autor,
            xIni: xNac,
            xFin,
            tieneMuerte,
            vivo,
            soloNacimiento,
            finAnio,
            carril: 0,
            etiquetaIzq: false,
          };
        });

        const numCarriles = empaquetarCarriles(items, ANCHO_MARGEN_IZQ + anchoEjeActual);
        const altoFila = numCarriles * ALTO_CARRIL + PADDING_FILA_Y * 2;
        filasCalculadas.push({
          escuela: fila.escuela,
          items,
          y: yActual,
          alto: altoFila,
        });
        yActual += altoFila;
      }

      const altoTotal = Math.max(yActual + 14, 220);

      // Columna fija de escuelas
      cuerpoEscuelas.textContent = "";
      encabezadoEscuelas.style.height = ALTO_EJE + "px";
      for (const fila of filasCalculadas) {
        const tieneLeido = fila.items.some((it) => Boolean(it.autor.leido));
        const celda = crearHtml(
          "div",
          "linea-escuela-celda" + (tieneLeido ? " tiene-leido" : "") + (fila.escuela === ESCUELA_DEFECTO ? " es-sin-escuela" : "")
        );
        celda.style.height = fila.alto + "px";
        const etiqueta = crearHtml("span", "linea-escuela-nombre", fila.escuela);
        const cuenta = crearHtml(
          "span",
          "linea-escuela-cuenta",
          String(fila.items.length)
        );
        celda.appendChild(etiqueta);
        celda.appendChild(cuenta);
        cuerpoEscuelas.appendChild(celda);
      }

      // SVG principal
      scrollContenedor.textContent = "";
      const svg = crearSvg("svg", {
        class: "linea-svg",
        width: anchoSvg,
        height: altoTotal,
        viewBox: "0 0 " + anchoSvg + " " + altoTotal,
        role: "group",
        "aria-roledescription": "línea temporal interactiva",
        "aria-labelledby": "linea-svg-titulo",
        "aria-describedby": "linea-svg-descripcion",
      });

      const title = crearSvg("title", { id: "linea-svg-titulo" });
      title.textContent =
        "Línea temporal de autores y obras filosóficas desde el 500 a.C. hasta el año 2000, agrupada por escuelas";
      svg.appendChild(title);

      const desc = crearSvg("desc", { id: "linea-svg-descripcion" });
      desc.textContent =
        "Cada fila es una escuela filosófica. Las barras representan la vida de cada autor: rellenas para los leídos y grises para los que quedan por leer. Los puntos sobre las barras son sus obras: rellenos para las leídas y huecos para las que se están leyendo. Recorre autores y obras con el tabulador y pulsa Intro o Espacio para abrir su ficha.";
      svg.appendChild(desc);

      // Bandas de era en la cabecera (relleno continuo hasta los bordes del SVG)
      const gEras = crearSvg("g", { class: "linea-eras", "aria-hidden": "true" });
      for (let i = 0; i < BANDAS_ERA.length; i++) {
        const banda = BANDAS_ERA[i];
        const x1 = xDeAnio(banda.inicio, anchoEjeActual);
        const x2 = xDeAnio(banda.fin, anchoEjeActual);
        const rectX1 = i === 0 ? 0 : x1;
        const rectX2 = i === BANDAS_ERA.length - 1 ? anchoSvg : x2;
        gEras.appendChild(
          crearSvg("rect", {
            x: rectX1,
            y: 0,
            width: Math.max(0, rectX2 - rectX1),
            height: 26,
            class: "linea-era-fondo era-" + i,
          })
        );
        const anchoBanda = x2 - x1;
        if (anchoBanda > 70) {
          let texto = banda.etiqueta;
          if (anchoBanda < 180) {
            texto = banda.etiquetaCorta;
          } else if (anchoBanda < 340) {
            texto = banda.etiquetaMedia;
          }
          const textoEra = crearSvg("text", {
            x: (x1 + x2) / 2,
            y: 17,
            "text-anchor": "middle",
            class: "linea-era-etiqueta",
          });
          textoEra.textContent = texto;
          gEras.appendChild(textoEra);
        }
      }
      svg.appendChild(gEras);

      // Fondo alterno de filas
      const gFilasFondo = crearSvg("g", { class: "linea-filas-fondo", "aria-hidden": "true" });
      filasCalculadas.forEach((fila, idx) => {
        gFilasFondo.appendChild(
          crearSvg("rect", {
            x: 0,
            y: fila.y,
            width: anchoSvg,
            height: fila.alto,
            class: idx % 2 === 0 ? "fila-par" : "fila-impar",
          })
        );
        gFilasFondo.appendChild(
          crearSvg("line", {
            x1: 0,
            y1: fila.y + fila.alto,
            x2: anchoSvg,
            y2: fila.y + fila.alto,
            class: "fila-divisor",
          })
        );
      });
      svg.appendChild(gFilasFondo);

      // Línea base del eje y marcas verticales
      const gEje = crearSvg("g", { class: "linea-eje", "aria-hidden": "true" });
      gEje.appendChild(
        crearSvg("rect", {
          x: 0,
          y: 26,
          width: anchoSvg,
          height: ALTO_EJE - 26,
          class: "linea-eje-fondo",
        })
      );
      gEje.appendChild(
        crearSvg("line", {
          x1: ANCHO_MARGEN_IZQ,
          y1: ALTO_EJE,
          x2: ANCHO_MARGEN_IZQ + anchoEjeActual,
          y2: ALTO_EJE,
          class: "linea-eje-base",
        })
      );

      for (const marca of MARCAS_EJE) {
        const x = xDeAnio(marca.anio, anchoEjeActual);
        gEje.appendChild(
          crearSvg("line", {
            x1: x,
            y1: ALTO_EJE,
            x2: x,
            y2: altoTotal,
            class:
              "marca-grid" +
              (marca.frontera ? " marca-frontera" : marca.mayor ? " marca-mayor" : ""),
          })
        );
        gEje.appendChild(
          crearSvg("line", {
            x1: x,
            y1: ALTO_EJE - (marca.mayor ? 9 : 5),
            x2: x,
            y2: ALTO_EJE,
            class: "marca-tick" + (marca.frontera ? " marca-frontera" : ""),
          })
        );
        // Evitar solapamiento de etiquetas en zoom muy bajo
        const mostrarEtiqueta =
          marca.mayor || anchoEjeActual >= 1200 || marca.anio === -200 || marca.anio === 500;
        if (mostrarEtiqueta) {
          const t = crearSvg("text", {
            x,
            y: ALTO_EJE - 14,
            "text-anchor":
              marca.anio === ANIO_MIN ? "start" : marca.anio === ANIO_MAX ? "end" : "middle",
            class: "marca-etiqueta" + (marca.mayor ? " es-mayor" : ""),
          });
          t.textContent = marca.etiqueta;
          gEje.appendChild(t);
        }
      }
      svg.appendChild(gEje);

      // Autores y obras
      const gAutores = crearSvg("g", { class: "linea-autores" });
      const gObras = crearSvg("g", { class: "linea-obras" });

      for (const fila of filasCalculadas) {
        for (const item of fila.items) {
          const autor = item.autor;
          const esLeido = Boolean(autor.leido);
          const cy = fila.y + PADDING_FILA_Y + item.carril * ALTO_CARRIL + ALTO_CARRIL / 2;
          const yBarra = cy - ALTO_BARRA / 2;

          const pendientes = window.MapaDatos.textoPendientes(autor);
          const textoVida =
            autor.vida || window.MapaDatos.formatearRangoAnios(autor.nacimiento, autor.muerte);
          const etiquetaAria =
            autor.nombre +
            ", " +
            textoVida +
            (autor.escuela ? ", " + autor.escuela : "") +
            (esLeido ? ", leído" : ", por leer") +
            (pendientes ? ", " + pendientes : "");

          const gAutor = crearSvg("g", {
            class: "autor-item " + (esLeido ? "es-leido" : "es-canon") + (pendientes ? " con-pendientes" : ""),
            tabindex: "0",
            role: "button",
            "aria-label": etiquetaAria,
            "data-id": autor.id,
          });

          const lineasTipAutor = [
            { texto: autor.nombre, clase: "tooltip-titulo" },
            { texto: textoVida, clase: "tooltip-meta" },
          ];
          if (autor.escuela || autor.epoca) {
            const partes = [autor.escuela, autor.epoca].filter(Boolean);
            lineasTipAutor.push({ texto: partes.join(" · "), clase: "tooltip-meta" });
          }
          lineasTipAutor.push({
            texto: esLeido
              ? "Leído" +
                (autor.obras && autor.obras.length
                  ? " · " + autor.obras.length + (autor.obras.length === 1 ? " obra" : " obras")
                  : "")
              : "Por leer",
            clase: "tooltip-estado " + (esLeido ? "estado-leido" : "estado-canon"),
          });

          if (pendientes) lineasTipAutor.push({ texto: pendientes, clase: "tooltip-meta" });

          function activarAutor() {
            window.MapaDatos.emitirSeleccion("autor", autor.id);
          }

          gAutor.addEventListener("click", (ev) => {
            ev.stopPropagation();
            activarAutor();
          });
          gAutor.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              activarAutor();
            } else if (ev.key === "Escape") {
              tooltip.ocultar();
            }
          });
          gAutor.addEventListener("pointerenter", (ev) => {
            tooltip.mostrar(lineasTipAutor, ev.clientX, ev.clientY);
          });
          gAutor.addEventListener("pointermove", (ev) => {
            tooltip.posicionar(ev.clientX, ev.clientY);
          });
          gAutor.addEventListener("pointerleave", () => {
            tooltip.ocultar();
          });
          gAutor.addEventListener("focus", () => {
            const rect = gAutor.getBoundingClientRect();
            tooltip.mostrar(lineasTipAutor, rect.left + rect.width / 2, rect.bottom);
          });
          gAutor.addEventListener("blur", () => {
            tooltip.ocultar();
          });

          // Dibujar barra o punto según disponibilidad de muerte
          if (item.soloNacimiento) {
            gAutor.appendChild(
              crearSvg("circle", {
                cx: item.xIni,
                cy,
                r: 16,
                class: "autor-hit",
              })
            );
            gAutor.appendChild(
              crearSvg("circle", {
                cx: item.xIni,
                cy,
                r: 6,
                class: "autor-punto",
              })
            );
          } else {
            const anchoBarra = item.xFin - item.xIni;
            gAutor.appendChild(
              crearSvg("rect", {
                x: item.xIni - 4,
                y: cy - 20,
                width: Math.max(anchoBarra + 8, 40),
                height: 40,
                rx: 10,
                ry: 10,
                class: "autor-hit",
              })
            );
            gAutor.appendChild(
              crearSvg("rect", {
                x: item.xIni,
                y: yBarra,
                width: anchoBarra,
                height: ALTO_BARRA,
                rx: 8,
                ry: 8,
                class: "autor-barra" + (item.vivo ? " autor-vivo" : ""),
              })
            );
            if (item.vivo) {
              gAutor.appendChild(
                crearSvg("path", {
                  d:
                    "M " +
                    (item.xFin - 3) +
                    " " +
                    (cy - 5) +
                    " L " +
                    (item.xFin + 5) +
                    " " +
                    cy +
                    " L " +
                    (item.xFin - 3) +
                    " " +
                    (cy + 5),
                  class: "autor-flecha-vivo",
                })
              );
            }
          }

          // Etiqueta de nombre
          const xTexto = item.etiquetaIzq
            ? item.xIni - 8
            : item.soloNacimiento
              ? item.xIni + 11
              : item.xFin + (item.vivo ? 10 : 8);

          const textoNombre = crearSvg("text", {
            x: xTexto,
            y: cy + 4,
            "text-anchor": item.etiquetaIzq ? "end" : "start",
            class: "autor-etiqueta",
          });
          textoNombre.textContent = autor.nombre;
          gAutor.appendChild(textoNombre);

          // Obras como marcas dentro de la vida del autor
          const obrasLista = obrasPorAutor.get(autor.id) || [];
          if (obrasLista.length > 0 && !item.soloNacimiento) {
            const marcasObras = calcularObrasAutor(autor, obrasLista, anioActual);
            const xObras = marcasObras.map((m) =>
              Math.max(
                item.xIni + 3,
                Math.min(item.xFin - 3, xDeAnio(m.anio, anchoEjeActual))
              )
            );
            for (const [indice, m] of marcasObras.entries()) {
              const cxObra = xObras[indice];
              // La zona de clic llega como mucho a medio camino de la obra vecina
              const separacion = Math.min(
                ...xObras.filter((_x, i) => i !== indice).map((x) => Math.abs(x - cxObra))
              );
              const radioHit = Math.max(2, Math.min(12, separacion / 2));
              const esLeyendo = m.obra.estado === "Leyendo";
              const textoFecha = m.aproximada
                ? "Fecha aproximada" +
                  (m.anioTexto ? " (c. " + window.MapaDatos.formatearAnio(m.anioTexto) + ")" : "")
                : window.MapaDatos.formatearAnio(m.anio);

              const ariaObra =
                m.obra.titulo +
                " (" +
                autor.nombre +
                "), " +
                textoFecha +
                (m.obra.estado ? ", " + m.obra.estado : "");

              const gObra = crearSvg("g", {
                class: "obra-marca " + (esLeyendo ? "es-leyendo" : "es-leida"),
                tabindex: "0",
                role: "button",
                "aria-label": ariaObra,
                "data-id": m.obra.id,
              });

              const radioPunto = zoom < 0.8 ? 3.2 : 4;
              gObra.appendChild(
                crearSvg("ellipse", {
                  cx: cxObra,
                  cy,
                  rx: radioHit,
                  ry: 12,
                  class: "obra-hit",
                })
              );
              gObra.appendChild(
                crearSvg("circle", {
                  cx: cxObra,
                  cy,
                  r: radioPunto,
                  class: "obra-punto",
                })
              );

              const lineasTipObra = [
                { texto: m.obra.titulo, clase: "tooltip-titulo" },
                {
                  texto:
                    autor.nombre + (m.obra.periodo ? " · " + m.obra.periodo : ""),
                  clase: "tooltip-meta",
                },
                { texto: textoFecha, clase: "tooltip-fecha-aprox" },
              ];
              if (m.obra.estado) {
                lineasTipObra.push({
                  texto: m.obra.estado,
                  clase: "tooltip-estado " + (esLeyendo ? "estado-leyendo" : "estado-leido"),
                });
              }

              function activarObra() {
                window.MapaDatos.emitirSeleccion("obra", m.obra.id);
              }

              gObra.addEventListener("click", (ev) => {
                ev.stopPropagation();
                activarObra();
              });
              gObra.addEventListener("keydown", (ev) => {
                if (ev.key === "Enter" || ev.key === " ") {
                  ev.preventDefault();
                  ev.stopPropagation();
                  activarObra();
                } else if (ev.key === "Escape") {
                  tooltip.ocultar();
                }
              });
              gObra.addEventListener("pointerenter", (ev) => {
                ev.stopPropagation();
                tooltip.mostrar(lineasTipObra, ev.clientX, ev.clientY);
              });
              gObra.addEventListener("pointermove", (ev) => {
                ev.stopPropagation();
                tooltip.posicionar(ev.clientX, ev.clientY);
              });
              gObra.addEventListener("pointerleave", (ev) => {
                ev.stopPropagation();
                tooltip.ocultar();
              });
              gObra.addEventListener("focus", () => {
                const rect = gObra.getBoundingClientRect();
                tooltip.mostrar(lineasTipObra, rect.left + rect.width / 2, rect.bottom);
              });
              gObra.addEventListener("blur", () => {
                tooltip.ocultar();
              });

              gObras.appendChild(gObra);
            }
          }

          gAutores.appendChild(gAutor);
        }
      }

      svg.appendChild(gAutores);
      svg.appendChild(gObras);
      scrollContenedor.appendChild(svg);
      actualizarSeleccionVisual();

      if (typeof opts.onZoomChange === "function") {
        opts.onZoomChange(zoom);
      }
    }

    function ajustarZoom() {
      const anchoDisponible = Math.max(320, scrollContenedor.clientWidth - ANCHO_MARGEN_IZQ - ANCHO_MARGEN_DER - 8);
      zoom = Math.max(0.45, Math.min(1.6, anchoDisponible / BASE_ANCHO_EJE));
      renderizar();
    }

    function cambiarZoom(factor) {
      zoom = Math.max(0.45, Math.min(2.6, zoom * factor));
      renderizar();
    }

    function restablecerZoom() {
      zoom = 1;
      renderizar();
    }

    document.addEventListener("seleccion", (ev) => {
      seleccionActual = ev.detail || null;
      actualizarSeleccionVisual();
    });

    // Ocultar tooltip al hacer scroll
    scrollContenedor.addEventListener("scroll", () => {
      tooltip.ocultar();
    });

    renderizar();

    return {
      ajustarZoom,
      cambiarZoom,
      restablecerZoom,
      renderizar,
      getZoom: () => zoom,
    };
  }

  window.MapaLinea = {
    crearLineaTemporal,
  };
})();
