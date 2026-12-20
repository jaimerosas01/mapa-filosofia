# Tareas

Estados: `pendiente` · `en curso` · `en revisión` · `hecha`. Cada agente edita solo su entrada. Las reglas están en `AGENTS.md`.

| ID | Tarea | Agente | Estado | Depende de |
|---|---|---|---|---|
| T00 | Cimientos | Claude Code | hecha | — |
| T01 | Propiedades nuevas en el vault | Claude (chat) | pendiente | — |
| T02 | Borrador del canon | OpenCode | hecha | — |
| T02b | Verificar el canon | Opus + Antigravity | en revisión | T02 |
| T03 | Generador | Copilot | hecha | — |
| T04 | Línea temporal | Antigravity | hecha | — |
| T05 | Grafo de influencias | Antigravity | hecha | T04 |
| T06 | Actions y Pages | Copilot | hecha | T03 |
| T07 | Ficha lateral y búsqueda | Antigravity | hecha | T04, T05 |
| T08 | Accesibilidad y móvil | OpenCode | hecha | T07 |
| T10 | Grafo legible con el canon completo | Antigravity + Claude Code | hecha | T08 |
| T11 | Rediseño «Mando» | Claude Code (nube) | hecha | T10 |
| T09 | Revisión completa y publicación | Claude Code | hecha | todas |
| T12 | Biblioteca física, fase 1 | Claude Code | hecha | T11 |
| T13 | Biblioteca, fase 2: escáner, estadísticas y estantería | Claude Code | hecha | T12 |
| T14 | Biblioteca, fase 3: conceptos y mapa | Claude Code | hecha | T12 |

T05 va después de T04 porque comparten `web/index.html`.

---

## T01 — Propiedades nuevas en el vault

- **Ficheros:** en el vault, `Plantillas/Autor.md`, `Autores/Platón.md` y `Autores/Sócrates.md`; además, la skill `lectura`. Nada de este repo.
- **Qué:** añadir `nacimiento`, `muerte` e `influencias` según `contratos/vault.md`.
- **Aceptación:**
  - Platón: −428, −348, e influencias con al menos `[[Sócrates]]`. Sócrates: −470, −399.
  - `vida` no cambia.
  - La skill rellena las tres propiedades al crear un autor y pone en `aliases` el nombre alternativo habitual (p. ej. «Agustín de Hipona» en `San Agustín.md`).

**Nota de entrega:**

## T02 — Borrador del canon

- **Ficheros:** `datos/canon.json`.
- **Qué:** unos 80 autores, de los presocráticos al siglo XX, con el formato de `contratos/vault.md` § Canon.
- **Aceptación:**
  - JSON válido, ids únicos y derivados del nombre según la regla del contrato.
  - Toda influencia apunta a un id del propio fichero y es anterior o contemporánea del influido.
  - Incluye a Sócrates, Platón, Aristóteles, San Agustín, Santo Tomás y Descartes.
  - La nota de entrega lista las fechas e influencias dudosas.

**Nota de entrega:** Hecho: `datos/canon.json` con 88 autores (presocráticos → s. XX) y 151 influencias; ids únicos derivados del nombre, todas las influencias apuntan a ids del fichero y a autores anteriores o contemporáneos. Incluye Sócrates, Platón, Aristóteles, San Agustín, Santo Tomás y Descartes.  
No hecho: falta la verificación con fuentes y segundo modelo (T02b); no hay entradas con fechas `null` (Leucipo va con c. 460–370, muy incierto).  
Fechas dudosas: Leucipo (c. 460–370; fuentes oscilan hasta c. 450–370), Sexto Empírico (c. 160–210), Jenófanes (c. 570–475) y la mayoría de fechas de presocráticos son aproximadas.  
Influencias dudosas: Jenófanes→Parménides, Anaxímenes→Anaxágoras, Heráclito→Protágoras, Demócrito→Pirrón, Aristóteles→Plotino, Plotino→San Agustín, Plotino→Al-Farabi, Plotino→Nicolás de Cusa, Maquiavelo→Hobbes, Bacon/Hobbes→Locke, Maimónides→Spinoza y Popper→Kuhn.  
Dudas de escuela/época: Boecio (Filosofía cristiana/Antigüedad tardía), Brentano (Psicología descriptiva), Humanismo para Maquiavelo, Moro y Montaigne, y Hermenéutica para Schleiermacher y Gadamer.

## T02b — Verificar el canon

- **Ficheros:** `datos/canon.json`.
- **Qué:** contrastar cada fecha e influencia con una fuente de referencia y con un segundo modelo.
- **Aceptación:** ninguna entrada sin revisar; la nota de entrega lista lo corregido. T02 no se fusiona sin esto.

**Nota de entrega:**

- 1.ª revisión: Leucipo quedó sin fechas; Boecio quedó en c. 480; Epicteto, Marco Aurelio y Sexto Empírico se situaron en el Imperio romano. Se quitaron Anaxágoras→Demócrito, Heráclito→Protágoras, Plotino→Nicolás de Cusa, Maquiavelo→Hobbes, Hobbes→Locke, Descartes→Kant y Popper→Kuhn; en Montaigne se pusieron Sexto Empírico y Lucrecio. Se añadieron Leibniz→Kant, Peirce→James, Kant→Kuhn y Wittgenstein→Kuhn.
- 2.ª revisión: cambio claro en `Boecio.nacimiento`, 480→476, y `vida`, «c. 480 - 524 d.C.»→«c. 475–477 - 524 d.C.», conforme a [SEP, Boethius](https://plato.stanford.edu/entries/boethius/) (nacimiento c. 475–477). Se conserva `muerte: 524`: SEP propone 526?, pero no lo resuelve.
- Fechas sin decisión: Sexto Empírico conserva 160–210 (SEP solo permite ubicarlo entre 100 y la primera mitad del s. III); Al-Farabi conserva 872–950 (SEP dice probablemente 870 y muerte dic. 950/ene. 951); Jenófanes conserva c. 570–475 (SEP describe su florecimiento y testimonios indirectos). Fuentes: [Sextus](https://plato.stanford.edu/entries/sextus-empiricus/), [al-Farabi](https://plato.stanford.edu/entries/al-farabi/) y [Xenophanes](https://plato.stanford.edu/entries/xenophanes/).
- Influencias dudosas que se mantienen: Jenófanes→Parménides (SEP registra la atribución antigua, no prueba vínculo directo); Anaxímenes→Anaxágoras (SEP dice que se desconoce cómo adquirió su formación); Demócrito→Pirrón (SEP destaca a Anaxarco y la evidencia fragmentaria); Aristóteles→Plotino, Plotino→San Agustín y Plotino→Al-Farabi (las fuentes acreditan tradición platónica/neoplatónica, no resuelven aquí la transmisión directa); Bacon→Locke. Fuentes: [Xenophanes](https://plato.stanford.edu/entries/xenophanes/), [Anaxagoras](https://plato.stanford.edu/entries/anaxagoras/), [Pyrrho](https://plato.stanford.edu/entries/pyrrho/), [Plotinus](https://plato.stanford.edu/entries/plotinus/), [Augustine](https://plato.stanford.edu/entries/augustine/), [al-Farabi](https://plato.stanford.edu/entries/al-farabi/) y [Locke](https://plato.stanford.edu/entries/locke/). Maimónides→Spinoza sí se respalda en [SEP, Maimonides](https://plato.stanford.edu/entries/maimonides/).
- No se usó otro modelo como evidencia. La aceptación que pide contraste con segundo modelo sigue pendiente; T02b queda en revisión.

## T03 — Generador

- **Ficheros:** `generar.py`, `tests/test_generar.py`.
- **Qué:** leer el vault y el canon, y escribir `web/datos.json` según los dos contratos.
- **Aceptación:**
  - `python3 generar.py <vault>` funciona con las opciones de `contratos/vault.md` § Ejecución.
  - Hay un test por cada fila de `tests/CASOS.md`, y pasan todos.
  - El generador no escribe nada dentro del vault.
  - Dos ejecuciones con la misma entrada y la misma fecha dan el mismo fichero byte a byte.
  - Si aún no existe `datos/canon.json`, avisa y sigue con un canon vacío.

**Nota de entrega:**

- Implementado `generar.py` con fusión de canon/notas, extracción de textos permitidos y avisos para enlaces rotos.
- Añadidos 34 tests: los 27 casos de `tests/CASOS.md` y cobertura adicional de errores, referencias y determinismo.
- Tests ejecutados con el vault de ejemplo en un entorno temporal con PyYAML; no se usó el vault real.
- No se modificaron el vault ni los contratos; `web/datos.json` no se generó en esta tarea.

## T04 — Línea temporal

- **Ficheros:** `web/index.html`, `web/estilos.css`, `web/datos.js` (carga del JSON), `web/linea.js`.
- **Qué:** eje de −650 a 2000 con la escala comprimida antes de Cristo, una fila por escuela y las obras como marcas dentro de la vida del autor.
- **Aceptación:**
  - Funciona con `web/datos.ejemplo.json`, servido con `python3 -m http.server -d web`.
  - Carga `datos.json` y, si no existe, `datos.ejemplo.json`.
  - Los años negativos se muestran como «a.C.».
  - Las obras se colocan según `contratos/datos.md` § Reglas para la web.
  - Leídos en color y canon en gris. Los valores `null` no rompen nada.

**Nota de entrega:**
- Implementada la carga de `datos.json` con caída automática a `datos.ejemplo.json` (`web/datos.js`), la estructura base (`web/index.html`, `web/estilos.css`) y la línea temporal SVG (`web/linea.js`) con escala comprimida antes de Cristo y Edad Media, sin año 0, años negativos mostrados como «a.C.», una fila por escuela («Sin escuela» al final) y empaquetado de sub-carriles sin solapamientos.
- Obras sin `fecha` repartidas a intervalos iguales por `orden` entre el 40 % de la vida del autor y su muerte, marcadas como «Fecha aproximada» en el tooltip; autores leídos en color y canon en gris; manejo defensivo de `null` (sin `muerte` ni `nacimiento`).
- El clic (o Enter/Espacio) en autores y obras emite `CustomEvent("seleccion", { detail: { tipo, id } })` en `document`.
- No se añadieron librerías ni build. Verificado en navegador contra `web/datos.ejemplo.json` (tooltip, zoom, «Ajustar», desplazamiento horizontal y clases de selección). Queda por comprobar el payload del evento en JS con un listener en la página (T07 lo consumirá directamente).

## T05 — Grafo de influencias

- **Ficheros:** `web/index.html`, `web/estilos.css`, `web/grafo.js`.
- **Qué:** grafo con Cytoscape.js; la flecha va del que influye al influido.
- **Aceptación:**
  - Se puede alternar entre línea temporal y grafo.
  - Leídos en color y canon en gris.
  - El clic en un autor emite `CustomEvent("seleccion", { detail: { tipo: "autor", id } })` en `document`. La línea temporal emite el mismo evento; la ficha (T07) lo escucha.

**Nota de entrega:**
- Implementado el grafo de influencias con Cytoscape.js 3.30.4 desde `cdn.jsdelivr.net` (`web/grafo.js`), integrado con selector de vista `Línea temporal` / `Grafo de influencias` y controles propios en `web/index.html` y `web/estilos.css` (sin tocar `web/linea.js` ni `web/datos.js`).
- Las flechas van del autor que influye al influido (`source -> target`), los autores leídos aparecen en color y los del canon en gris, y se incluyen también los autores sin fecha de nacimiento.
- Al pulsar un nodo se emite `CustomEvent("seleccion", { detail: { tipo: "autor", id } })` en `document`; ambas vistas escuchan el evento para sincronizar el resaltado (entrantes en terracota, salientes en azul petróleo). Incluye disposición jerárquica izquierda→derecha, alternativa por fuerzas (`cose`) y aviso si falla el CDN.
- Verificado en navegador contra `web/datos.ejemplo.json` sin errores de consola. Queda pendiente la ficha lateral y búsqueda (T07) para consumir el evento `seleccion`.

## T06 — Actions y Pages

- **Ficheros:** `.github/workflows/`.
- **Qué:** tests en cada push y publicación de `web/` en Pages al llegar a `main`.
- **Aceptación:** un test que falla impide publicar. CI no ejecuta el generador contra el vault real.

**Nota de entrega:**
- Workflow `.github/workflows/pages.yml`: ejecuta los tests en cada push y publica `web/` solo en `main`, tras pasar los tests.
- Instala únicamente las dependencias de `requirements.txt`; CI no ejecuta `generar.py` ni accede al vault.
- La publicación usa `GITHUB_TOKEN` con permisos declarados, sin secretos nuevos; la configuración YAML se valida localmente.
- No se ha ejecutado CI remoto; la cobertura de tests en `main` depende de integrar T03.

## T07 — Ficha lateral y búsqueda

- **Ficheros:** `web/index.html`, `web/estilos.css`, `web/ficha.js`, `web/busqueda.js`.
- **Qué:** ficha con enlaces cruzados autor → obras → conceptos, y búsqueda.
- **Aceptación:**
  - La búsqueda ignora tildes y mayúsculas y encuentra conceptos por `aliases`.
  - Los textos se insertan con `textContent`, nunca con `innerHTML`.
  - Un autor del canon sin leer muestra fechas e influencias, sin huecos vacíos.

**Nota de entrega:**
- Implementada la ficha lateral (`web/ficha.js`) con enlaces cruzados autor → obras → conceptos, relaciones inversas (`Influyó en`), historial (`← Volver` que se limpia al cerrar con `×` o `Escape`) y sin huecos vacíos para autores del canon sin leer (solo se muestran las secciones con datos).
- Implementada la búsqueda (`web/busqueda.js`) insensible a tildes y mayúsculas sobre autores, obras y conceptos (incluidos `aliases`, con etiqueta `Alias: …`), navegación con teclado (`↑`/`↓`/`Enter`/`Escape`), atajo `/` y mensaje de vacío.
- Todos los textos se insertan con `textContent`/`createElement` (0 usos de `innerHTML` en `web/`). Integrado en `web/index.html` y `web/estilos.css`; en escritorio (`>= 960 px`) la ficha desplaza el contenido principal (`margin-right: 390px`) para no tapar cabecera, búsqueda ni controles.
- Verificado en navegador contra `web/datos.ejemplo.json` (Platón, Laques, Andreia, Santo Tomás de Aquino, alias `valentia`/`akrasia`, grafo + ficha lado a lado, sin errores de consola).

## T08 — Accesibilidad y móvil

- **Ficheros:** `web/*.html`, `web/*.css`, `web/*.js`.
- **Aceptación:** todo se maneja con teclado, contraste AA, texto alternativo en los gráficos y uso correcto a 375 px de ancho.

**Nota de entrega:**
- Teclado completo: pestañas con flechas/Home/End, línea temporal (autores y obras) y grafo (flechas para recorrer autores, Intro/Espacio para abrir ficha, Escape); la ficha es un diálogo modal con foco atrapado, foco inicial en el título y retorno al cerrar; búsqueda con región viva y cierre al salir.
- Texto alternativo y ARIA en línea temporal y grafo (incluida alternativa textual de autores y relaciones), enlace «Saltar al contenido» y estados de foco visibles.
- Contraste AA revisado en textos, botones, bordes de control y aristas del grafo; adaptación a 375 px con controles táctiles de 44 px, columna de escuelas de 104 px, ficha a pantalla completa y sin scroll horizontal.
- Verificado en navegador contra `web/datos.ejemplo.json` (Lighthouse de accesibilidad 100, navegación por teclado y 375 px sin desbordamiento). No se añadieron tests automatizados de web ni se tocó el generador; duda: el diálogo modal de la ficha en escritorio impide seguir explorando el grafo con teclado mientras está abierto (se cierra con Escape).

## T10 — Grafo legible con el canon completo

- **Ficheros:** `web/grafo.js`, `web/estilos.css`.
- **Qué:** con 88 autores, la vista inicial encoge tanto el grafo que no se lee ningún nombre.
- **Aceptación:**
  - Al abrir el grafo a 1280 px se leen los nombres a la vista (12 px o más en pantalla), centrado en los autores leídos.
  - Al seleccionar un autor, la vista encuadra a ese autor y sus influencias directas.
  - «Centrar» sigue mostrando el grafo entero.

**Nota de entrega:**

- Antigravity hizo la vista inicial legible, centrada en los autores leídos; Claude Code terminó la tarea.
- Al elegir un autor se muestran solo él y sus influencias directas, colocados a ambos lados. Encuadrarlos en su sitio original dejaba los nombres ilegibles.
- «Centrar» quita la selección y muestra el grafo entero, donde los nombres no se leen por falta de espacio. En móvil, los autores con muchas influencias también quedan pequeños.
- De T08 se ajustó que la ficha solo retenga el foco en pantallas estrechas y que las zonas de clic de obras cercanas no se pisen.

## T09 — Revisión completa y primera publicación

- **Ficheros:** todos.
- **Aceptación:** tests en verde, `datos.json` generado desde el vault real y comprobado contra el contrato, sin pasajes de la traducción, y la web publicada.

**Nota de entrega:**

## T11 — Rediseño «Mando»

- **Ficheros:** `web/*.html`, `web/*.css`, `web/*.js` y, si hacen falta, tests nuevos en `tests/`. No se tocan `web/datos.json`, `datos/`, `generar.py` ni los contratos.
- **Qué:** rehacer el aspecto de la web según `contratos/diseno.md`, con una vista nueva de Inicio y un dock para moverse entre Inicio, Línea temporal y Grafo.
- **Inicio (cambiado por Jaime):** sin estadísticas ni teselas. La pregunta de la lectura en curso, una idea al azar para repasar y las preguntas de las obras ya leídas.
- **Aceptación:**
  - Cumple `contratos/diseno.md` en tema claro y oscuro, a 1440, 1280, 768 y 375 px, sin scroll horizontal de página.
  - Todo lo anterior sigue funcionando: zoom y clic en autores y obras, los dos layouts del grafo, aislar influencias, fichas con «volver» y búsqueda.
  - Se conserva lo de T08: teclado completo, foco visible, contraste AA, textos alternativos y controles táctiles de 44 px. El dock no tapa contenido.
  - Línea temporal y grafo (Cytoscape incluido) usan los colores del tema y cambian con él sin recargar.
  - Sin errores en consola y con los casos límite de `contratos/datos.md` (textos vacíos, fechas `null`) bien resueltos.

**Nota de entrega:** Hecho: tokens y tema claro/oscuro (sigue al sistema, botón en la cabecera, `localStorage`), cabecera con «Filosofía», dock con Inicio/Línea/Grafo (pestañas con flechas, `#hash`), Inicio en `web/inicio.js`, línea y grafo con colores del tema (Cytoscape se reestiliza con el evento `temacambiado`), ficha deslizante/hoja inferior y búsqueda restiladas.
Comprobado con Chromium sin interfaz a 1440/1280/768/375 en los dos temas: sin scroll horizontal ni errores; Cytoscape servido desde el paquete npm 3.30.4 porque cdn.jsdelivr.net está bloqueado en la nube.
Dudas: la tesela de Ramas no es pulsable (no hay ficha ni vista de ramas); «Última leída» usa el orden del mapa, no la fecha de lectura (no existe ese dato); siguen los avisos de Cytoscape de T10 (`wheelSensitivity`, `width: label`).
- Cambios pedidos por Jaime tras verlo: Inicio nuevo sin cifras, título más pequeño y canon recortado a partir de Platón (72 autores; salen 16 y se conserva Sócrates). La línea temporal empieza en el 500 a.C. El generador avisa de las influencias del vault que apuntan a autores retirados: es lo esperado.
- Segundo recorte: el canon queda en los 31 autores que Jaime va a leer más Sócrates. Se añaden Séneca, Unamuno, Ortega y Gasset y Camus. Influencias nuevas, sin fuente externa contrastada: Séneca→Montaigne, Maquiavelo→Spinoza, Maimónides→Tomás de Aquino, Aristóteles→Heidegger y las de los cuatro autores añadidos. Marco Aurelio queda sin conexiones al salir Epicteto.

## T12 — Biblioteca física, fase 1

- **Ficheros:** `web/biblioteca/`, `contratos/biblioteca.md`, `tests/biblioteca.test.mjs`, `.github/workflows/pages.yml`, `AGENTS.md` y, para el enlace del dock, `web/index.html` y `web/estilos.css`.
- **Qué:** listado con búsqueda y filtros, ficha y formulario con autorrelleno por ISBN. Datos en el repo privado `biblioteca-datos`.
- **Aceptación:** cumple `contratos/biblioteca.md` y `contratos/diseno.md`; funciona a 375 px; ningún dato personal en este repo.

**Nota de entrega:** Hecho lo anterior, más `?ejemplo`, borrar libro, filtro de prestados y aviso de ISBN repetido. Se añade la huella (SRI) a Cytoscape: comparte origen con la página que guarda el token.
Leer, guardar, borrar y los choques de versión se probaron contra el repo real con `almacen.js`, con `gh` poniendo la autenticación; falta estrenarlo con un token propio.
Dudas: Google Books sin clave responde 429 a menudo, así que el respaldo no es fiable.

## T13 — Biblioteca, fase 2

- **Qué:** escanear el código de barras con la cámara (Safari en iPhone no trae lector: hará falta una librería desde CDN), estadísticas y vista de estantería con portadas.

**Nota de entrega:** Escáner con zxing-wasm 3.1.9 (se descarga al abrir la cámara, con su huella comprobada), sección «Cifras» y vista de estantería agrupada por ubicación. Campo nuevo `portada` en el contrato.
El escáner se probó con una cámara simulada que enfocaba códigos dibujados, no con un móvil real. Lee el código recto o casi recto; a partir de unos 10° de inclinación falla a menudo.
Dudas: Open Library no tiene portada de muchas ediciones españolas; en ese caso se dibuja una con el título.

## T14 — Biblioteca, fase 3

- **Qué:** fichas de concepto en cada obra, a partir de `web/datos.json`, y exportación (autor, obra, fecha, estado) para que el mapa marque también lo pendiente. Hay que ampliar `contratos/datos.md`.

**Nota de entrega:** La ficha de cada libro enseña los conceptos de las notas de sus obras. El mapa marca en naranja a los autores con obras pendientes y las lista en su ficha.
Las lecturas no van a `datos.json`, porque este repo es público: la biblioteca las deja en el `localStorage` y el mapa las lee de ahí («Lecturas» en `contratos/datos.md`). Por eso hay que abrir la biblioteca una vez en cada dispositivo.
Dudas: los autores que no están en el vault ni en el canon no salen en el mapa.
