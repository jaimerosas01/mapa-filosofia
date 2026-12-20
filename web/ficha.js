(function () {
  "use strict";

  function crearHtml(tag, clase, texto) {
    const el = document.createElement(tag);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = texto;
    return el;
  }

  function textoNoVacio(valor) {
    return typeof valor === "string" && valor.trim().length > 0;
  }

  function crearSeccion(titulo) {
    const sec = crearHtml("section", "ficha-seccion");
    sec.appendChild(crearHtml("h3", "ficha-subtitulo", titulo));
    return sec;
  }

  function calcularInfluidosPorAutor(autores) {
    const mapa = new Map();
    for (const autor of autores) {
      if (!autor || typeof autor.id !== "string") continue;
      mapa.set(autor.id, []);
    }
    for (const autor of autores) {
      if (!autor || typeof autor.id !== "string") continue;
      const infls = Array.isArray(autor.influencias) ? autor.influencias : [];
      for (const origenId of infls) {
        if (mapa.has(origenId)) {
          mapa.get(origenId).push(autor.id);
        }
      }
    }
    return mapa;
  }

  function crearChipAutor(autor) {
    const btn = crearHtml("button", "ficha-chip " + (autor.leido ? "chip-leido" : "chip-canon"));
    btn.type = "button";
    const punto = crearHtml("span", "ficha-chip-punto");
    punto.setAttribute("aria-hidden", "true");
    btn.appendChild(punto);
    btn.appendChild(crearHtml("span", "", autor.nombre));
    btn.appendChild(
      crearHtml("span", "sr-only", autor.leido ? ", leído" : ", por leer")
    );
    btn.addEventListener("click", () => {
      window.MapaDatos.emitirSeleccion("autor", autor.id);
    });
    return btn;
  }

  function crearChipConcepto(concepto) {
    const btn = crearHtml("button", "ficha-chip chip-concepto", concepto.nombre);
    btn.type = "button";
    btn.addEventListener("click", () => {
      window.MapaDatos.emitirSeleccion("concepto", concepto.id);
    });
    return btn;
  }

  function crearEnlaceObra(obra, autorNombreOpcional) {
    const btn = crearHtml("button", "ficha-enlace-item");
    btn.type = "button";

    const filaTop = crearHtml("div", "ficha-enlace-cab");
    filaTop.appendChild(crearHtml("span", "ficha-enlace-titulo", obra.titulo));
    if (textoNoVacio(obra.estado)) {
      const esLeyendo = obra.estado === "Leyendo";
      filaTop.appendChild(
        crearHtml(
          "span",
          "ficha-badge-mini " + (esLeyendo ? "badge-leyendo" : "badge-leido"),
          obra.estado
        )
      );
    }
    btn.appendChild(filaTop);

    const metas = [];
    if (textoNoVacio(autorNombreOpcional)) metas.push(autorNombreOpcional);
    if (textoNoVacio(obra.periodo)) metas.push(obra.periodo);
    if (typeof obra.fecha === "number") {
      metas.push(window.MapaDatos.formatearAnio(obra.fecha));
    }
    if (metas.length > 0) {
      btn.appendChild(crearHtml("div", "ficha-enlace-meta", metas.join(" · ")));
    }

    btn.addEventListener("click", () => {
      window.MapaDatos.emitirSeleccion("obra", obra.id);
    });
    return btn;
  }

  function crearFicha(contenedor, datos) {
    const influidosPorAutor = calcularInfluidosPorAutor(datos.autores);
    const historial = [];
    let actual = null;
    let navegandoAtras = false;
    let focoPrevio = null;
    // Solo en pantallas estrechas la ficha tapa el mapa y debe retener el foco.
    const pantallaEstrecha = window.matchMedia("(max-width: 959px)");

    contenedor.textContent = "";
    contenedor.classList.add("ficha-panel");
    contenedor.setAttribute("role", "dialog");
    contenedor.setAttribute("aria-labelledby", "ficha-titulo");

    const barra = crearHtml("div", "ficha-barra");
    const btnVolver = crearHtml("button", "ficha-btn-nav", "← Volver");
    btnVolver.type = "button";
    btnVolver.setAttribute("aria-label", "Volver a la ficha anterior");
    btnVolver.hidden = true;

    const btnCerrar = crearHtml("button", "ficha-btn-cerrar", "×");
    btnCerrar.type = "button";
    btnCerrar.setAttribute("aria-label", "Cerrar ficha");

    barra.appendChild(btnVolver);
    barra.appendChild(btnCerrar);

    const cuerpo = crearHtml("div", "ficha-cuerpo");
    contenedor.appendChild(barra);
    contenedor.appendChild(cuerpo);

    function actualizarBotonVolver() {
      btnVolver.hidden = historial.length === 0;
    }

    function cerrar() {
      const teniaFoco = contenedor.contains(document.activeElement);
      contenedor.hidden = true;
      document.body.classList.remove("ficha-abierta");
      actual = null;
      historial.length = 0;
      actualizarBotonVolver();
      window.dispatchEvent(new Event("resize"));
      if (teniaFoco && focoPrevio && document.contains(focoPrevio)) {
        try {
          focoPrevio.focus({ preventScroll: true });
        } catch (_err) {
          focoPrevio.focus();
        }
      }
      focoPrevio = null;
    }

    function crearTitulo(texto) {
      const titulo = crearHtml("h2", "ficha-titulo", texto);
      titulo.id = "ficha-titulo";
      titulo.tabIndex = -1;
      return titulo;
    }

    function enfocarTitulo() {
      const titulo = cuerpo.querySelector(".ficha-titulo");
      if (!titulo) return;
      try {
        titulo.focus({ preventScroll: true });
      } catch (_err) {
        titulo.focus();
      }
    }

    function obtenerEnfocables() {
      const selector =
        'button:not([hidden]):not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
      return Array.from(contenedor.querySelectorAll(selector)).filter(
        (el) => !el.hidden && el.offsetParent !== null
      );
    }

    function agregarMetas(padre, pares) {
      const validos = pares.filter((p) => textoNoVacio(p.valor));
      if (validos.length === 0) return;
      const dl = crearHtml("dl", "ficha-metas");
      for (const par of validos) {
        const fila = crearHtml("div", "ficha-meta-fila");
        fila.appendChild(crearHtml("dt", "ficha-meta-clave", par.clave));
        fila.appendChild(crearHtml("dd", "ficha-meta-valor", par.valor));
        dl.appendChild(fila);
      }
      padre.appendChild(dl);
    }

    function renderizarAutor(autor) {
      const esLeido = Boolean(autor.leido);
      const cab = crearHtml("div", "ficha-cabecera");
      cab.appendChild(
        crearHtml(
          "span",
          "ficha-badge " + (esLeido ? "badge-leido" : "badge-canon"),
          esLeido ? "Leído" : "Por leer"
        )
      );
      cab.appendChild(crearTitulo(autor.nombre));
      cuerpo.appendChild(cab);

      const textoFechas = textoNoVacio(autor.vida)
        ? autor.vida
        : typeof autor.nacimiento === "number" || typeof autor.muerte === "number"
          ? window.MapaDatos.formatearRangoAnios(autor.nacimiento, autor.muerte)
          : "";

      agregarMetas(cuerpo, [
        { clave: "Fechas", valor: textoFechas },
        { clave: "Escuela", valor: autor.escuela },
        { clave: "Época", valor: autor.epoca },
      ]);

      if (esLeido && textoNoVacio(autor.resumen)) {
        const secResumen = crearSeccion("Quién es");
        secResumen.appendChild(crearHtml("p", "ficha-texto", autor.resumen));
        cuerpo.appendChild(secResumen);
      }

      const idsObras = Array.isArray(autor.obras) ? autor.obras : [];
      const obrasResueltas = idsObras
        .map((id) => datos.obrasPorId.get(id))
        .filter(Boolean);
      if (obrasResueltas.length > 0) {
        const secObras = crearSeccion("Obras");
        const lista = crearHtml("div", "ficha-lista-enlaces");
        for (const obra of obrasResueltas) {
          lista.appendChild(crearEnlaceObra(obra));
        }
        secObras.appendChild(lista);
        cuerpo.appendChild(secObras);
      }

      if (autor.estanteria.length > 0) {
        const secEstanteria = crearSeccion("En tu estantería");
        const lista = crearHtml("div", "ficha-lista-enlaces");
        for (const lectura of autor.estanteria) {
          const enlace = crearHtml("a", "ficha-enlace-item");
          enlace.href = "biblioteca/#libro/" + encodeURIComponent(lectura.libro);
          const fila = crearHtml("div", "ficha-enlace-cab");
          fila.appendChild(crearHtml("span", "ficha-enlace-titulo", lectura.obra));
          fila.appendChild(
            crearHtml(
              "span",
              "ficha-badge-mini " + (lectura.estado === "leído" ? "badge-leido" : "badge-leyendo"),
              lectura.estado
            )
          );
          enlace.appendChild(fila);
          lista.appendChild(enlace);
        }
        secEstanteria.appendChild(lista);
        cuerpo.appendChild(secEstanteria);
      }

      const idsInfluencias = Array.isArray(autor.influencias) ? autor.influencias : [];
      const influenciasResueltas = idsInfluencias
        .map((id) => datos.autoresPorId.get(id))
        .filter(Boolean);
      if (influenciasResueltas.length > 0) {
        const secIn = crearSeccion("Le influyeron");
        const chips = crearHtml("div", "ficha-chips");
        for (const inf of influenciasResueltas) {
          chips.appendChild(crearChipAutor(inf));
        }
        secIn.appendChild(chips);
        cuerpo.appendChild(secIn);
      }

      const idsInfluidos = influidosPorAutor.get(autor.id) || [];
      const influidosResueltos = idsInfluidos
        .map((id) => datos.autoresPorId.get(id))
        .filter(Boolean);
      if (influidosResueltos.length > 0) {
        const secOut = crearSeccion("Influyó en");
        const chips = crearHtml("div", "ficha-chips");
        for (const inf of influidosResueltos) {
          chips.appendChild(crearChipAutor(inf));
        }
        secOut.appendChild(chips);
        cuerpo.appendChild(secOut);
      }
    }

    function renderizarObra(obra) {
      const cab = crearHtml("div", "ficha-cabecera");
      const esLeyendo = obra.estado === "Leyendo";
      if (textoNoVacio(obra.estado)) {
        cab.appendChild(
          crearHtml(
            "span",
            "ficha-badge " + (esLeyendo ? "badge-leyendo" : "badge-leido"),
            obra.estado
          )
        );
      } else {
        cab.appendChild(crearHtml("span", "ficha-badge badge-obra", "Obra"));
      }
      cab.appendChild(crearTitulo(obra.titulo));

      const autor = datos.autoresPorId.get(obra.autor);
      if (autor) {
        const wrapAutor = crearHtml("div", "ficha-autor-origen");
        const btnAutor = crearHtml("button", "ficha-enlace-inline", autor.nombre);
        btnAutor.type = "button";
        btnAutor.addEventListener("click", () => {
          window.MapaDatos.emitirSeleccion("autor", autor.id);
        });
        wrapAutor.appendChild(btnAutor);
        cab.appendChild(wrapAutor);
      }
      cuerpo.appendChild(cab);

      const metas = [];
      if (textoNoVacio(obra.periodo)) {
        metas.push({ clave: "Periodo", valor: obra.periodo });
      }
      if (typeof obra.orden === "number") {
        metas.push({ clave: "Orden", valor: String(obra.orden) });
      }
      if (typeof obra.fecha === "number") {
        metas.push({ clave: "Fecha", valor: window.MapaDatos.formatearAnio(obra.fecha) });
      }
      agregarMetas(cuerpo, metas);

      if (textoNoVacio(obra.pregunta)) {
        const cita = crearHtml("p", "ficha-pregunta", obra.pregunta);
        cuerpo.appendChild(cita);
      }

      if (textoNoVacio(obra.resumen)) {
        const secResumen = crearSeccion("En pocas líneas");
        secResumen.appendChild(crearHtml("p", "ficha-texto", obra.resumen));
        cuerpo.appendChild(secResumen);
      }

      const idsConceptos = Array.isArray(obra.conceptos) ? obra.conceptos : [];
      const conceptosResueltos = idsConceptos
        .map((id) => datos.conceptosPorId.get(id))
        .filter(Boolean);
      if (conceptosResueltos.length > 0) {
        const secConceptos = crearSeccion("Conceptos");
        const chips = crearHtml("div", "ficha-chips");
        for (const concepto of conceptosResueltos) {
          chips.appendChild(crearChipConcepto(concepto));
        }
        secConceptos.appendChild(chips);
        cuerpo.appendChild(secConceptos);
      }
    }

    function renderizarConcepto(concepto) {
      const cab = crearHtml("div", "ficha-cabecera");
      cab.appendChild(crearHtml("span", "ficha-badge badge-concepto", "Concepto"));
      cab.appendChild(crearTitulo(concepto.nombre));

      const aliases = Array.isArray(concepto.aliases)
        ? concepto.aliases.filter(textoNoVacio)
        : [];
      if (aliases.length > 0) {
        cab.appendChild(
          crearHtml("p", "ficha-aliases", "También: " + aliases.join(", "))
        );
      }

      const autor = concepto.autor ? datos.autoresPorId.get(concepto.autor) : null;
      if (autor) {
        const wrapAutor = crearHtml("div", "ficha-autor-origen");
        const btnAutor = crearHtml("button", "ficha-enlace-inline", autor.nombre);
        btnAutor.type = "button";
        btnAutor.addEventListener("click", () => {
          window.MapaDatos.emitirSeleccion("autor", autor.id);
        });
        wrapAutor.appendChild(btnAutor);
        cab.appendChild(wrapAutor);
      }
      cuerpo.appendChild(cab);

      if (textoNoVacio(concepto.idea)) {
        const secIdea = crearSeccion("Idea");
        secIdea.appendChild(crearHtml("p", "ficha-texto ficha-idea", concepto.idea));
        cuerpo.appendChild(secIdea);
      }

      const idsRamas = Array.isArray(concepto.ramas) ? concepto.ramas : [];
      const ramasResueltas = idsRamas
        .map((id) => datos.ramasPorId.get(id))
        .filter(Boolean);
      if (ramasResueltas.length > 0) {
        const secRamas = crearSeccion("Ramas");
        const chips = crearHtml("div", "ficha-chips");
        for (const rama of ramasResueltas) {
          chips.appendChild(crearHtml("span", "ficha-tag-rama", rama.nombre));
        }
        secRamas.appendChild(chips);
        cuerpo.appendChild(secRamas);
      }

      const idsObras = Array.isArray(concepto.obras) ? concepto.obras : [];
      const obrasResueltas = idsObras
        .map((id) => datos.obrasPorId.get(id))
        .filter(Boolean);
      if (obrasResueltas.length > 0) {
        const secObras = crearSeccion("Obras donde aparece");
        const lista = crearHtml("div", "ficha-lista-enlaces");
        for (const obra of obrasResueltas) {
          const autorObra = datos.autoresPorId.get(obra.autor);
          lista.appendChild(crearEnlaceObra(obra, autorObra ? autorObra.nombre : null));
        }
        secObras.appendChild(lista);
        cuerpo.appendChild(secObras);
      }
    }

    function mostrar(tipo, id) {
      if (!tipo || !id) return;

      let entidad = null;
      if (tipo === "autor") entidad = datos.autoresPorId.get(id) || null;
      else if (tipo === "obra") entidad = datos.obrasPorId.get(id) || null;
      else if (tipo === "concepto") entidad = datos.conceptosPorId.get(id) || null;

      if (!entidad) return;

      const estabaOculto = contenedor.hidden;
      if (estabaOculto) {
        const activo = document.activeElement;
        focoPrevio =
          activo && activo !== document.body && activo !== document.documentElement
            ? activo
            : null;
      }

      if (
        actual &&
        !navegandoAtras &&
        (actual.tipo !== tipo || actual.id !== id)
      ) {
        historial.push({ tipo: actual.tipo, id: actual.id });
        if (historial.length > 30) historial.shift();
      }
      navegandoAtras = false;
      actual = { tipo, id };

      cuerpo.textContent = "";
      contenedor.setAttribute("data-tipo", tipo);
      if (tipo === "autor") renderizarAutor(entidad);
      else if (tipo === "obra") renderizarObra(entidad);
      else if (tipo === "concepto") renderizarConcepto(entidad);

      actualizarBotonVolver();
      contenedor.setAttribute("aria-modal", String(pantallaEstrecha.matches));
      contenedor.hidden = false;
      document.body.classList.add("ficha-abierta");
      if (estabaOculto) {
        window.dispatchEvent(new Event("resize"));
      }
      cuerpo.scrollTop = 0;
      enfocarTitulo();
    }

    btnVolver.addEventListener("click", () => {
      if (historial.length === 0) return;
      const previo = historial.pop();
      navegandoAtras = true;
      actualizarBotonVolver();
      window.MapaDatos.emitirSeleccion(previo.tipo, previo.id);
    });

    btnCerrar.addEventListener("click", cerrar);

    document.addEventListener("keydown", (ev) => {
      if (contenedor.hidden) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        cerrar();
        return;
      }
      if (ev.key !== "Tab" || !pantallaEstrecha.matches) return;
      const enfocables = obtenerEnfocables();
      if (enfocables.length === 0) {
        ev.preventDefault();
        return;
      }
      const activo = document.activeElement;
      const indice = enfocables.indexOf(activo);
      if (ev.shiftKey) {
        if (indice <= 0) {
          ev.preventDefault();
          enfocables[enfocables.length - 1].focus();
        }
      } else if (indice === -1 || indice === enfocables.length - 1) {
        ev.preventDefault();
        enfocables[0].focus();
      }
    });

    document.addEventListener("seleccion", (ev) => {
      const detalle = ev.detail;
      if (!detalle || !detalle.tipo || !detalle.id) return;
      mostrar(detalle.tipo, detalle.id);
    });

    return {
      mostrar,
      cerrar,
    };
  }

  window.MapaFicha = {
    crearFicha,
  };
})();
