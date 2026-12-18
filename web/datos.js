(function () {
  "use strict";

  /**
   * Carga datos.json y, si no existe (404 o error de red local), cae a datos.ejemplo.json.
   * Valida de forma defensiva para que la web no se rompa con campos null o ausentes.
   */
  async function intentarCargar(url) {
    const respuesta = await fetch(url, { cache: "no-store" });
    if (!respuesta.ok) {
      throw new Error("HTTP " + respuesta.status + " al cargar " + url);
    }
    return respuesta.json();
  }

  function normalizarDatos(crudo) {
    const datos = crudo && typeof crudo === "object" ? crudo : {};
    const autores = Array.isArray(datos.autores) ? datos.autores : [];
    const obras = Array.isArray(datos.obras) ? datos.obras : [];
    const conceptos = Array.isArray(datos.conceptos) ? datos.conceptos : [];
    const ramas = Array.isArray(datos.ramas) ? datos.ramas : [];

    const autoresPorId = new Map();
    for (const a of autores) {
      if (a && typeof a.id === "string") {
        autoresPorId.set(a.id, a);
      }
    }

    const obrasPorId = new Map();
    for (const o of obras) {
      if (o && typeof o.id === "string") {
        obrasPorId.set(o.id, o);
      }
    }

    const conceptosPorId = new Map();
    for (const c of conceptos) {
      if (c && typeof c.id === "string") {
        conceptosPorId.set(c.id, c);
      }
    }

    const ramasPorId = new Map();
    for (const r of ramas) {
      if (r && typeof r.id === "string") {
        ramasPorId.set(r.id, r);
      }
    }

    return {
      generado: typeof datos.generado === "string" ? datos.generado : null,
      autores,
      obras,
      conceptos,
      ramas,
      autoresPorId,
      obrasPorId,
      conceptosPorId,
      ramasPorId,
    };
  }

  async function cargarDatos() {
    let origen = "datos.json";
    let crudo;
    try {
      crudo = await intentarCargar("datos.json");
    } catch (_err) {
      origen = "datos.ejemplo.json";
      crudo = await intentarCargar("datos.ejemplo.json");
    }
    return {
      origen,
      ...normalizarDatos(crudo),
    };
  }

  /**
   * Formatea un año entero (negativo = a.C., sin año 0).
   */
  function formatearAnio(anio) {
    if (typeof anio !== "number" || !Number.isFinite(anio)) {
      return "";
    }
    const redondeado = Math.round(anio);
    if (redondeado < 0) {
      return Math.abs(redondeado) + " a.C.";
    }
    if (redondeado === 0) {
      return "1 a.C.";
    }
    return String(redondeado);
  }

  function formatearRangoAnios(nacimiento, muerte) {
    const ini = formatearAnio(nacimiento);
    const fin = formatearAnio(muerte);
    if (ini && fin) {
      return ini + " – " + fin;
    }
    if (ini) {
      return ini + " – actualidad";
    }
    if (fin) {
      return "hasta " + fin;
    }
    return "Sin fechas";
  }

  function emitirSeleccion(tipo, id) {
    if (!tipo || !id) return;
    document.dispatchEvent(
      new CustomEvent("seleccion", {
        detail: { tipo, id },
      })
    );
  }

  window.MapaDatos = {
    cargarDatos,
    formatearAnio,
    formatearRangoAnios,
    emitirSeleccion,
  };
})();
