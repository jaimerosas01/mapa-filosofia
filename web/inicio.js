(function () {
  "use strict";

  function crearHtml(tag, clase, texto) {
    const el = document.createElement(tag);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = texto;
    return el;
  }

  function nombreAutor(datos, id) {
    const autor = datos.autoresPorId.get(id);
    return autor ? autor.nombre : "";
  }

  /**
   * Inicio: la lectura en curso, una idea para repasar y las preguntas de lo ya leído.
   */
  function crearInicio(contenedor, datos) {
    const seleccionar = window.MapaDatos.emitirSeleccion;
    const leidas = datos.obras.filter((o) => o.estado === "Leído");
    const leyendo = datos.obras.filter((o) => o.estado === "Leyendo");

    contenedor.textContent = "";
    const marco = crearHtml("div", "inicio");
    contenedor.appendChild(marco);

    // 1. Lo que se está leyendo; si no hay nada, la última obra leída
    const actual = leyendo[0] || leidas[leidas.length - 1] || null;
    if (actual) {
      const portada = crearHtml("button", "inicio-portada");
      portada.type = "button";
      portada.appendChild(crearHtml("span", "inicio-rotulo", leyendo.length ? "Leyendo ahora" : "Última lectura"));
      portada.appendChild(crearHtml("span", "inicio-pregunta", actual.pregunta || actual.titulo));
      const pie = [actual.pregunta ? actual.titulo : "", nombreAutor(datos, actual.autor)].filter(Boolean).join(" · ");
      if (pie) portada.appendChild(crearHtml("span", "inicio-pie", pie));
      portada.addEventListener("click", () => seleccionar("obra", actual.id));
      marco.appendChild(portada);
    } else {
      marco.appendChild(crearHtml("p", "inicio-vacio", "Cuando empieces una lectura, aparecerá aquí."));
    }

    // 2. Una idea al azar para repasar
    const ideas = datos.conceptos.filter((c) => c.idea);
    if (ideas.length > 0) {
      let indice = Math.floor(Math.random() * ideas.length);
      const seccion = crearHtml("section", "inicio-idea");
      const cab = crearHtml("div", "inicio-idea-cab");
      const h2 = crearHtml("h2", "inicio-rotulo", "Para repasar");
      cab.appendChild(h2);
      const otra = crearHtml("button", "inicio-otra", "Otra idea");
      otra.type = "button";
      otra.hidden = ideas.length < 2;
      cab.appendChild(otra);
      seccion.appendChild(cab);

      const cuerpo = crearHtml("div", "inicio-idea-cuerpo");
      cuerpo.setAttribute("aria-live", "polite");
      const nombre = crearHtml("button", "inicio-idea-nombre");
      nombre.type = "button";
      const texto = crearHtml("p", "inicio-idea-texto");
      cuerpo.appendChild(nombre);
      cuerpo.appendChild(texto);
      seccion.appendChild(cuerpo);

      const pintar = () => {
        nombre.textContent = ideas[indice].nombre;
        texto.textContent = ideas[indice].idea;
      };
      nombre.addEventListener("click", () => seleccionar("concepto", ideas[indice].id));
      otra.addEventListener("click", () => {
        // Salta a cualquier otra, nunca a la misma
        indice = (indice + 1 + Math.floor(Math.random() * (ideas.length - 1))) % ideas.length;
        pintar();
      });
      pintar();
      marco.appendChild(seccion);
    }

    // 3. Las preguntas de las obras leídas, de la más reciente a la más antigua
    const conPregunta = leidas.filter((o) => o.pregunta && o !== actual).reverse();
    if (conPregunta.length > 0) {
      const seccion = crearHtml("section", "inicio-preguntas");
      seccion.appendChild(crearHtml("h2", "inicio-rotulo", "Preguntas que ya has leído"));
      const lista = crearHtml("ul", "inicio-lista");
      for (const obra of conPregunta) {
        const li = crearHtml("li");
        const boton = crearHtml("button", "inicio-fila");
        boton.type = "button";
        boton.appendChild(crearHtml("span", "inicio-fila-pregunta", obra.pregunta));
        boton.appendChild(crearHtml("span", "inicio-fila-obra", obra.titulo));
        boton.addEventListener("click", () => seleccionar("obra", obra.id));
        li.appendChild(boton);
        lista.appendChild(li);
      }
      seccion.appendChild(lista);
      marco.appendChild(seccion);
    }
  }

  window.MapaInicio = { crearInicio };
})();
