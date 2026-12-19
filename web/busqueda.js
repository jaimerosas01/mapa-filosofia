(function () {
  "use strict";

  const MAX_RESULTADOS = 12;

  function crearHtml(tag, clase, texto) {
    const el = document.createElement(tag);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = texto;
    return el;
  }

  /**
   * Normaliza texto para búsqueda: sin tildes/diacríticos y en minúsculas.
   */
  function normalizarTexto(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function construirIndice(datos) {
    const entradas = [];

    for (const autor of datos.autores) {
      if (!autor || typeof autor.id !== "string") continue;
      const secundario = [autor.escuela, autor.epoca].filter(Boolean).join(" · ");
      const vida =
        autor.vida || window.MapaDatos.formatearRangoAnios(autor.nacimiento, autor.muerte);
      const sub = [autor.leido ? "Leído" : "Canon", vida !== "Sin fechas" ? vida : "", autor.escuela]
        .filter(Boolean)
        .join(" · ");
      entradas.push({
        tipo: "autor",
        etiquetaTipo: "Autor",
        id: autor.id,
        titulo: autor.nombre,
        tituloNorm: normalizarTexto(autor.nombre),
        aliases: [],
        aliasesNorm: [],
        extraNorm: normalizarTexto(secundario),
        subtitulo: sub,
      });
    }

    for (const obra of datos.obras) {
      if (!obra || typeof obra.id !== "string") continue;
      const autor = datos.autoresPorId.get(obra.autor);
      const nombreAutor = autor ? autor.nombre : "";
      const extra = [nombreAutor, obra.periodo].filter(Boolean).join(" ");
      const sub = [nombreAutor, obra.periodo, obra.estado].filter(Boolean).join(" · ");
      entradas.push({
        tipo: "obra",
        etiquetaTipo: "Obra",
        id: obra.id,
        titulo: obra.titulo,
        tituloNorm: normalizarTexto(obra.titulo),
        aliases: [],
        aliasesNorm: [],
        extraNorm: normalizarTexto(extra),
        subtitulo: sub,
      });
    }

    for (const concepto of datos.conceptos) {
      if (!concepto || typeof concepto.id !== "string") continue;
      const aliases = Array.isArray(concepto.aliases)
        ? concepto.aliases.filter((a) => typeof a === "string" && a.trim())
        : [];
      const autor = concepto.autor ? datos.autoresPorId.get(concepto.autor) : null;
      const nombresRamas = Array.isArray(concepto.ramas)
        ? concepto.ramas
            .map((rId) => {
              const r = datos.ramasPorId.get(rId);
              return r ? r.nombre : null;
            })
            .filter(Boolean)
        : [];
      const sub = [autor ? autor.nombre : "", nombresRamas.join(", ")]
        .filter(Boolean)
        .join(" · ");
      entradas.push({
        tipo: "concepto",
        etiquetaTipo: "Concepto",
        id: concepto.id,
        titulo: concepto.nombre,
        tituloNorm: normalizarTexto(concepto.nombre),
        aliases,
        aliasesNorm: aliases.map(normalizarTexto),
        extraNorm: normalizarTexto(sub),
        subtitulo: sub,
      });
    }

    return entradas;
  }

  function buscarEntradas(indice, consulta) {
    const q = normalizarTexto(consulta);
    if (!q) return [];

    const coincidencias = [];

    for (const item of indice) {
      let puntuacion = 0;
      let aliasCoincidente = null;

      if (item.tituloNorm === q) {
        puntuacion = 100;
      } else if (item.tituloNorm.startsWith(q)) {
        puntuacion = 85;
      } else if (item.tituloNorm.includes(q)) {
        puntuacion = 70;
      }

      if (item.aliasesNorm.length > 0) {
        for (let i = 0; i < item.aliasesNorm.length; i++) {
          const an = item.aliasesNorm[i];
          let ptsAlias = 0;
          if (an === q) ptsAlias = 95;
          else if (an.startsWith(q)) ptsAlias = 80;
          else if (an.includes(q)) ptsAlias = 65;

          if (ptsAlias > 0 && (aliasCoincidente === null || ptsAlias > puntuacion)) {
            aliasCoincidente = item.aliases[i];
          }
          if (ptsAlias > puntuacion) {
            puntuacion = ptsAlias;
          }
        }
      }

      if (puntuacion === 0 && item.extraNorm && item.extraNorm.includes(q)) {
        puntuacion = 30;
      }

      if (puntuacion > 0) {
        coincidencias.push({
          ...item,
          aliasCoincidente,
          puntuacion,
        });
      }
    }

    coincidencias.sort((a, b) => {
      if (b.puntuacion !== a.puntuacion) return b.puntuacion - a.puntuacion;
      return a.titulo.localeCompare(b.titulo, "es");
    });

    return coincidencias.slice(0, MAX_RESULTADOS);
  }

  function crearBusqueda(contenedor, datos) {
    const indice = construirIndice(datos);
    let resultados = [];
    let indiceActivo = -1;

    contenedor.textContent = "";
    contenedor.classList.add("busqueda-caja");

    const envoltura = crearHtml("div", "busqueda-input-wrap");

    const icono = crearHtml("span", "busqueda-icono");
    icono.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" focusable="false"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
    icono.setAttribute("aria-hidden", "true");

    const input = crearHtml("input", "busqueda-input");
    input.type = "search";
    input.id = "campo-busqueda";
    input.placeholder = "Buscar autor, obra o concepto…";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-label", "Buscar autor, obra o concepto");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-haspopup", "listbox");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", "busqueda-resultados");

    const btnLimpiar = crearHtml("button", "busqueda-limpiar", "×");
    btnLimpiar.type = "button";
    btnLimpiar.setAttribute("aria-label", "Limpiar búsqueda");
    btnLimpiar.hidden = true;

    envoltura.appendChild(icono);
    envoltura.appendChild(input);
    envoltura.appendChild(btnLimpiar);

    const lista = crearHtml("ul", "busqueda-lista");
    lista.id = "busqueda-resultados";
    lista.setAttribute("role", "listbox");
    lista.setAttribute("aria-label", "Resultados de búsqueda");
    lista.hidden = true;

    const estado = crearHtml("div", "sr-only busqueda-estado");
    estado.setAttribute("role", "status");
    estado.setAttribute("aria-live", "polite");

    contenedor.appendChild(envoltura);
    contenedor.appendChild(lista);
    contenedor.appendChild(estado);

    function cerrarLista() {
      lista.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      indiceActivo = -1;
    }

    function actualizarResaltadoActivo() {
      const opciones = lista.querySelectorAll(".busqueda-opcion");
      opciones.forEach((el, idx) => {
        const esActiva = idx === indiceActivo;
        el.classList.toggle("activa", esActiva);
        el.setAttribute("aria-selected", String(esActiva));
        if (esActiva) {
          input.setAttribute("aria-activedescendant", el.id);
          el.scrollIntoView({ block: "nearest" });
        }
      });
      if (indiceActivo < 0) {
        input.removeAttribute("aria-activedescendant");
      }
    }

    function seleccionar(item) {
      if (!item) return;
      cerrarLista();
      window.MapaDatos.emitirSeleccion(item.tipo, item.id);
    }

    function renderizarLista() {
      const valor = input.value;
      btnLimpiar.hidden = valor.length === 0;

      if (!normalizarTexto(valor)) {
        resultados = [];
        lista.textContent = "";
        estado.textContent = "";
        cerrarLista();
        return;
      }

      resultados = buscarEntradas(indice, valor);
      lista.textContent = "";
      indiceActivo = -1;

      if (resultados.length === 0) {
        const vacio = crearHtml(
          "li",
          "busqueda-vacio",
          "Sin resultados para «" + valor.trim() + "»."
        );
        vacio.setAttribute("role", "option");
        vacio.setAttribute("aria-disabled", "true");
        lista.appendChild(vacio);
        estado.textContent = "Sin resultados para «" + valor.trim() + "».";
      } else {
        estado.textContent =
          resultados.length +
          (resultados.length === 1 ? " resultado disponible." : " resultados disponibles.");
        resultados.forEach((item, idx) => {
          const li = crearHtml("li", "busqueda-opcion");
          li.id = "busqueda-opt-" + idx;
          li.setAttribute("role", "option");
          li.setAttribute("aria-selected", "false");

          const filaTop = crearHtml("div", "busqueda-opcion-cab");
          const titulo = crearHtml("span", "busqueda-opcion-titulo", item.titulo);
          const badge = crearHtml(
            "span",
            "busqueda-badge tipo-" + item.tipo,
            item.etiquetaTipo
          );
          filaTop.appendChild(titulo);
          filaTop.appendChild(badge);
          li.appendChild(filaTop);

          const detalles = [];
          if (item.aliasCoincidente) {
            detalles.push("Alias: " + item.aliasCoincidente);
          }
          if (item.subtitulo) {
            detalles.push(item.subtitulo);
          }
          if (detalles.length > 0) {
            li.appendChild(crearHtml("div", "busqueda-opcion-sub", detalles.join(" · ")));
          }

          li.addEventListener("pointerdown", (ev) => {
            ev.preventDefault();
            seleccionar(item);
          });
          li.addEventListener("pointerenter", () => {
            indiceActivo = idx;
            actualizarResaltadoActivo();
          });

          lista.appendChild(li);
        });
      }

      lista.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }

    input.addEventListener("input", renderizarLista);

    input.addEventListener("focus", () => {
      if (normalizarTexto(input.value)) {
        renderizarLista();
      }
    });

    input.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown") {
        if (resultados.length === 0) return;
        ev.preventDefault();
        if (lista.hidden) renderizarLista();
        indiceActivo = (indiceActivo + 1) % resultados.length;
        actualizarResaltadoActivo();
      } else if (ev.key === "ArrowUp") {
        if (resultados.length === 0) return;
        ev.preventDefault();
        if (lista.hidden) renderizarLista();
        indiceActivo = indiceActivo <= 0 ? resultados.length - 1 : indiceActivo - 1;
        actualizarResaltadoActivo();
      } else if (ev.key === "Enter") {
        if (!lista.hidden && resultados.length > 0) {
          ev.preventDefault();
          const elegido = indiceActivo >= 0 ? resultados[indiceActivo] : resultados[0];
          seleccionar(elegido);
        }
      } else if (ev.key === "Escape") {
        if (!lista.hidden) {
          ev.preventDefault();
          ev.stopPropagation();
          cerrarLista();
        } else if (input.value) {
          ev.preventDefault();
          ev.stopPropagation();
          input.value = "";
          renderizarLista();
        }
      }
    });

    btnLimpiar.addEventListener("click", () => {
      input.value = "";
      renderizarLista();
      input.focus();
    });

    document.addEventListener("click", (ev) => {
      if (!contenedor.contains(ev.target)) {
        cerrarLista();
      }
    });

    contenedor.addEventListener("focusout", (ev) => {
      if (!contenedor.contains(ev.relatedTarget)) {
        cerrarLista();
      }
    });

    // Atajo "/" para enfocar la búsqueda
    document.addEventListener("keydown", (ev) => {
      if (ev.key !== "/" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const activo = document.activeElement;
      const esCampoTexto =
        activo &&
        (activo.tagName === "INPUT" ||
          activo.tagName === "TEXTAREA" ||
          activo.isContentEditable);
      if (esCampoTexto) return;
      ev.preventDefault();
      input.focus();
    });

    return {
      enfocar: () => input.focus(),
      limpiar: () => {
        input.value = "";
        renderizarLista();
      },
    };
  }

  window.MapaBusqueda = {
    crearBusqueda,
    normalizarTexto,
  };
})();
