(function () {
  "use strict";

  const NS_SVG = "http://www.w3.org/2000/svg";

  function crearHtml(tag, clase, texto) {
    const el = document.createElement(tag);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = texto;
    return el;
  }

  function crearFlecha() {
    const svg = document.createElementNS(NS_SVG, "svg");
    svg.setAttribute("class", "tesela-flecha");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS(NS_SVG, "path");
    path.setAttribute("d", "M7 17 17 7M9 7h8v8");
    svg.appendChild(path);
    return svg;
  }

  function plural(n, uno, varios) {
    return n + " " + (n === 1 ? uno : varios);
  }

  function listaNombres(nombres) {
    if (nombres.length <= 1) return nombres.join("");
    return nombres.slice(0, -1).join(", ") + " y " + nombres[nombres.length - 1];
  }

  /**
   * Cifras y elecciones del panel, calculadas solo con datos.json.
   */
  function calcularResumen(datos) {
    const autores = datos.autores;
    const leidos = autores.filter((a) => a.leido);
    const idsLeidos = new Set(leidos.map((a) => a.id));

    const obrasLeidas = datos.obras.filter((o) => o.estado === "Leído");
    const obrasLeyendo = datos.obras.filter((o) => o.estado === "Leyendo");

    let numInfluencias = 0;
    for (const a of autores) {
      numInfluencias += Array.isArray(a.influencias) ? a.influencias.length : 0;
    }

    // Concepto que aparece en más obras
    let conceptoDestacado = null;
    for (const c of datos.conceptos) {
      const n = Array.isArray(c.obras) ? c.obras.length : 0;
      if (n === 0) continue;
      if (!conceptoDestacado || n > conceptoDestacado.n) {
        conceptoDestacado = { concepto: c, n };
      }
    }

    // Ramas ordenadas por número de conceptos
    const conceptosPorRama = new Map();
    for (const c of datos.conceptos) {
      for (const r of c.ramas || []) {
        conceptosPorRama.set(r, (conceptosPorRama.get(r) || 0) + 1);
      }
    }
    const ramasOrdenadas = datos.ramas
      .slice()
      .sort((a, b) => (conceptosPorRama.get(b.id) || 0) - (conceptosPorRama.get(a.id) || 0));

    // Lectura en curso; si no hay, la última obra leída en el orden del mapa
    let lectura = null;
    if (obrasLeyendo.length > 0) {
      lectura = { obra: obrasLeyendo[0], enCurso: true };
    } else if (obrasLeidas.length > 0) {
      lectura = { obra: obrasLeidas[obrasLeidas.length - 1], enCurso: false };
    }

    // Autor del canon sin leer con más vínculos de influencia con los leídos
    const influidosPor = new Map();
    for (const a of autores) {
      for (const origen of a.influencias || []) {
        if (!influidosPor.has(origen)) influidosPor.set(origen, []);
        influidosPor.get(origen).push(a);
      }
    }
    let sugerencia = null;
    for (const a of autores) {
      if (a.leido) continue;
      const influyoEn = (influidosPor.get(a.id) || []).filter((x) => idsLeidos.has(x.id));
      const leInfluyeron = (a.influencias || [])
        .filter((id) => idsLeidos.has(id))
        .map((id) => datos.autoresPorId.get(id))
        .filter(Boolean);
      const puntos = influyoEn.length + leInfluyeron.length;
      if (puntos === 0) continue;
      // Desempate: primero quien continúa a los leídos y, entre ellos, el más influyente.
      const orden = [puntos, leInfluyeron.length, (influidosPor.get(a.id) || []).length];
      const i = sugerencia ? orden.findIndex((v, k) => v !== sugerencia.orden[k]) : 0;
      if (!sugerencia || (i >= 0 && orden[i] > sugerencia.orden[i])) {
        sugerencia = { autor: a, influyoEn, leInfluyeron, orden };
      }
    }

    return {
      numAutores: autores.length,
      numLeidos: leidos.length,
      numObras: datos.obras.length,
      numObrasLeidas: obrasLeidas.length,
      numObrasLeyendo: obrasLeyendo.length,
      numConceptos: datos.conceptos.length,
      numRamas: datos.ramas.length,
      numInfluencias,
      conceptoDestacado,
      ramasOrdenadas,
      lectura,
      sugerencia,
    };
  }

  function crearInicio(contenedor, datos, opciones) {
    const opts = opciones || {};
    const r = calcularResumen(datos);
    let orden = 0;

    contenedor.textContent = "";
    const cabecera = crearHtml("div", "inicio-cabecera");
    const h2 = crearHtml("h2", "h2-mando dominio-autores", "Tu mapa");
    h2.id = "titulo-inicio";
    cabecera.appendChild(h2);
    contenedor.appendChild(cabecera);
    contenedor.setAttribute("aria-label", "Inicio");

    const bento = crearHtml("div", "bento");
    contenedor.appendChild(bento);

    /**
     * Crea una tesela de color pleno. Con `accion`, es un botón.
     */
    function tesela(cfg) {
      const el = crearHtml(cfg.accion ? "button" : "div", "tesela dominio-" + cfg.dominio + (cfg.clase ? " " + cfg.clase : ""));
      if (cfg.accion) {
        el.type = "button";
        el.addEventListener("click", cfg.accion);
        if (cfg.ariaLabel) el.setAttribute("aria-label", cfg.ariaLabel);
      }
      el.style.setProperty("--orden", String(orden++));
      if (cfg.area) el.style.gridArea = cfg.area;

      const cab = crearHtml("span", "tesela-cab");
      cab.appendChild(crearHtml("span", "tesela-etiqueta", cfg.etiqueta));
      if (cfg.accion) cab.appendChild(crearFlecha());
      el.appendChild(cab);

      const cuerpo = crearHtml("span", "tesela-cuerpo");
      const cifra = crearHtml("span", "tesela-cifra", String(cfg.cifra));
      if (cfg.total !== undefined) {
        cifra.appendChild(crearHtml("span", "tesela-total", "/" + cfg.total));
      }
      cuerpo.appendChild(cifra);
      el.appendChild(cuerpo);

      if (cfg.extra) el.appendChild(cfg.extra);
      if (cfg.contexto) el.appendChild(crearHtml("span", "tesela-contexto", cfg.contexto));
      bento.appendChild(el);
      return el;
    }

    /**
     * Crea una tarjeta neutra con un título grande. Con `accion`, es un botón.
     */
    function tarjeta(cfg) {
      const el = crearHtml(cfg.accion ? "button" : "div", "tarjeta-inicio dominio-" + cfg.dominio);
      if (cfg.accion) {
        el.type = "button";
        el.addEventListener("click", cfg.accion);
        if (cfg.ariaLabel) el.setAttribute("aria-label", cfg.ariaLabel);
      }
      el.style.setProperty("--orden", String(orden++));
      if (cfg.area) el.style.gridArea = cfg.area;

      const cab = crearHtml("span", "tesela-cab");
      cab.appendChild(crearHtml("span", "tarjeta-marca", cfg.etiqueta));
      if (cfg.accion) cab.appendChild(crearFlecha());
      el.appendChild(cab);

      const bloque = crearHtml("span", "tarjeta-bloque");
      bloque.appendChild(crearHtml("span", "tarjeta-titulo", cfg.titulo));
      if (cfg.sub) bloque.appendChild(crearHtml("span", "tarjeta-sub", cfg.sub));
      el.appendChild(bloque);

      if (cfg.texto) el.appendChild(crearHtml("span", "tarjeta-texto", cfg.texto));
      if (cfg.pastilla) el.appendChild(cfg.pastilla);
      bento.appendChild(el);
      return el;
    }

    const seleccionar = window.MapaDatos.emitirSeleccion;
    const irAVista = (nombre) => {
      if (typeof opts.irAVista === "function") opts.irAVista(nombre);
    };

    // 1. Autores leídos sobre el total (tesela gigante)
    const pista = crearHtml("span", "tesela-pista");
    pista.setAttribute("aria-hidden", "true");
    const relleno = crearHtml("span", "tesela-pista-relleno");
    const fraccion = r.numAutores > 0 ? r.numLeidos / r.numAutores : 0;
    relleno.style.width = (fraccion * 100).toFixed(2) + "%";
    pista.appendChild(relleno);
    const porcentaje = Math.round(fraccion * 100);
    tesela({
      dominio: "autores",
      clase: "tesela-gigante",
      area: "a",
      etiqueta: "Autores leídos",
      cifra: r.numLeidos,
      total: r.numAutores,
      extra: pista,
      contexto:
        porcentaje + " % del canon de " + plural(r.numAutores, "autor", "autores") + ". Míralos en la línea temporal.",
      ariaLabel:
        "Autores leídos: " + r.numLeidos + " de " + r.numAutores + ". Abrir la línea temporal",
      accion: () => irAVista("linea"),
    });

    // 2. Obras
    const partesObras = [plural(r.numObrasLeidas, "leída", "leídas")];
    if (r.numObrasLeyendo > 0) partesObras.push(r.numObrasLeyendo + " en curso");
    tesela({
      dominio: "obras",
      area: "o",
      etiqueta: "Obras",
      cifra: r.numObras,
      contexto: partesObras.join(" · "),
      ariaLabel: "Obras: " + r.numObras + ", " + partesObras.join(", ") + ". Abrir la línea temporal",
      accion: () => irAVista("linea"),
    });

    // 3. Lo que se está leyendo o lo último leído
    if (r.lectura) {
      const obra = r.lectura.obra;
      const autor = datos.autoresPorId.get(obra.autor);
      const pastilla = crearHtml(
        "span",
        "estado-pastilla" + (r.lectura.enCurso ? " es-leyendo" : ""),
        r.lectura.enCurso ? "En curso" : "Leída"
      );
      tarjeta({
        dominio: "obras",
        area: "l",
        etiqueta: r.lectura.enCurso ? "Leyendo ahora" : "Última leída",
        titulo: obra.titulo,
        sub: autor ? autor.nombre : null,
        texto: obra.pregunta || null,
        pastilla,
        ariaLabel:
          (r.lectura.enCurso ? "Leyendo ahora: " : "Última leída: ") +
          obra.titulo +
          (autor ? ", de " + autor.nombre : "") +
          ". Abrir su ficha",
        accion: () => seleccionar("obra", obra.id),
      });
    } else {
      tarjeta({
        dominio: "obras",
        area: "l",
        etiqueta: "Lecturas",
        titulo: "Aún no hay lecturas",
        texto: "Cuando haya obras leídas o en curso, aparecerán aquí.",
      });
    }

    // 4. Conceptos
    const cd = r.conceptoDestacado;
    tesela({
      dominio: "conceptos",
      area: "c",
      etiqueta: "Conceptos",
      cifra: r.numConceptos,
      contexto: cd ? "El más presente: " + cd.concepto.nombre : "Sin conceptos todavía",
      ariaLabel: cd
        ? "Conceptos: " + r.numConceptos + ". El más presente es " + cd.concepto.nombre + ". Abrir su ficha"
        : null,
      accion: cd ? () => seleccionar("concepto", cd.concepto.id) : null,
    });

    // 5. Ramas (no tienen ficha ni vista propias: la tesela solo informa)
    let listaRamas = null;
    if (r.ramasOrdenadas.length > 0) {
      listaRamas = crearHtml("ul", "lista-ramas");
      listaRamas.setAttribute("aria-label", "Ramas con más conceptos");
      for (const rama of r.ramasOrdenadas.slice(0, 3)) {
        listaRamas.appendChild(crearHtml("li", "", rama.nombre));
      }
    }
    tesela({
      dominio: "ramas",
      area: "r",
      etiqueta: "Ramas",
      cifra: r.numRamas,
      extra: listaRamas,
      contexto: listaRamas ? null : "Sin ramas todavía",
    });

    // 6. Sugerencia: autor del canon aún sin leer relacionado con los leídos
    if (r.sugerencia) {
      const s = r.sugerencia;
      const motivos = [];
      if (s.influyoEn.length > 0) {
        motivos.push("Influyó en " + listaNombres(s.influyoEn.map((a) => a.nombre)));
      }
      if (s.leInfluyeron.length > 0) {
        const nombres = listaNombres(s.leInfluyeron.map((a) => a.nombre));
        motivos.push(motivos.length ? "recibió la influencia de " + nombres : "Recibió la influencia de " + nombres);
      }
      const vida = s.autor.vida || window.MapaDatos.formatearRangoAnios(s.autor.nacimiento, s.autor.muerte);
      tarjeta({
        dominio: "autores",
        area: "s",
        etiqueta: "Siguiente en el canon",
        titulo: s.autor.nombre,
        sub: [vida, s.autor.escuela].filter(Boolean).join(" · "),
        texto: motivos.join(" y ") + ".",
        ariaLabel:
          "Siguiente en el canon: " + s.autor.nombre + ". " + motivos.join(" y ") + ". Abrir su ficha",
        accion: () => seleccionar("autor", s.autor.id),
      });
    } else {
      tarjeta({
        dominio: "autores",
        area: "s",
        etiqueta: "Siguiente en el canon",
        titulo: "Sin sugerencia",
        texto: "Ningún autor del canon sin leer está relacionado por influencia con los leídos.",
      });
    }

    // 7. Influencias
    tesela({
      dominio: "influencias",
      area: "i",
      etiqueta: "Influencias",
      cifra: r.numInfluencias,
      contexto: "Relaciones entre autores. Recórrelas en el grafo.",
      ariaLabel: "Influencias: " + r.numInfluencias + " relaciones. Abrir el grafo",
      accion: () => irAVista("grafo"),
    });

    let yaEntro = false;

    /**
     * Entrada escalonada: solo la primera vez que se abre Inicio.
     */
    function entrar() {
      if (yaEntro) return;
      yaEntro = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      bento.classList.add("entrando");
      bento.addEventListener(
        "animationend",
        (ev) => {
          if (ev.target === bento.lastElementChild) bento.classList.remove("entrando");
        }
      );
    }

    return { entrar };
  }

  window.MapaInicio = {
    crearInicio,
    calcularResumen,
  };
})();
