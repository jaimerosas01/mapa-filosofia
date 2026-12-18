# Mapa de la historia de la filosofía — plan

Web estática y publicable con dos vistas: una **línea temporal** de autores y obras, y un **grafo de influencias** entre autores, con sus obras y conceptos. Crece sola con cada lectura: la skill `lectura` escribe las notas en el vault de Obsidian y el generador las convierte en la web.

Este fichero es el plan común para todas las IAs. Las tareas vivas están en `TAREAS.md` y las reglas de trabajo, en `AGENTS.md`.

---

## 1. Decisiones de arquitectura

1. **La fuente de verdad es el vault `Filosofía`** (`~/Desktop/Filosofía`): `Autores/`, `Obras/`, `Conceptos/` y `Ramas/`, con propiedades YAML. Nadie más que la skill `lectura` (o Jaime) escribe en él. **El generador solo lo lee.**
2. **Sin servidor ni base de datos.** `generar.py` (Python, solo stdlib + PyYAML) lee el vault y escribe `web/datos.json`. La web es HTML/CSS/JS estático que carga ese JSON.
3. **El JSON se genera en el Mac y se sube al repo.** GitHub no puede ver el vault, así que CI solo pasa los tests y publica `web/` en GitHub Pages.
4. **Dos contratos permiten trabajar en paralelo:** `contratos/vault.md` (qué lee el generador) y `contratos/datos.md` (qué recibe la web). La web se desarrolla contra `web/datos.ejemplo.json` sin esperar al generador, y el generador se prueba contra un mini-vault en `tests/vault_ejemplo/` sin esperar a la web.
5. **Librerías de la web desde CDN** (cdn.jsdelivr.net): Cytoscape.js para el grafo y una línea temporal hecha a mano con SVG/D3. Sin build, sin npm.
6. **El canon.** Los autores que aún no has leído salen en gris, con fechas e influencias, desde `datos/canon.json`. Así el mapa tiene forma desde el primer día y se «enciende» autor a autor.

## 2. Cambios en el vault (propiedades nuevas)

Lo que hay hoy no basta para dibujar: `vida` es texto («c. 428/427 - 348/347 a.C.») y no hay relaciones entre autores. Se añaden tres propiedades a la nota de **autor**:

```yaml
nacimiento: -428        # año; negativo = a.C.; si hay dos, el primero
muerte: -348
influencias: ["[[Sócrates]]"]   # autores que le influyeron (la relación se escribe una sola vez, en el influido)
```

`vida` se queda para mostrarse tal cual. Las obras no necesitan fecha propia: se colocan por `periodo` y `orden` dentro de la vida del autor (fecha de composición opcional: `fecha: -385`).

La skill `lectura` debe rellenar estas propiedades al crear un autor nuevo, y la plantilla `Plantillas/Autor.md` debe incluirlas.

## 3. Contrato de la web (`contratos/datos.md`, resumen)

```json
{
  "generado": "2026-12-19",
  "autores": [
    { "id": "platon", "nombre": "Platón", "nacimiento": -428, "muerte": -348,
      "vida": "c. 428/427 - 348/347 a.C.", "epoca": "Grecia clásica",
      "escuela": "Academia", "leido": true, "resumen": "…",
      "influencias": ["socrates"], "obras": ["apologia-de-socrates"] }
  ],
  "obras": [
    { "id": "apologia-de-socrates", "titulo": "Apología de Sócrates", "autor": "platon",
      "periodo": "Temprano", "orden": 1, "fecha": null, "estado": "Leído",
      "pregunta": "…", "resumen": "…", "conceptos": ["elenchos", "ignorancia-socratica"] }
  ],
  "conceptos": [
    { "id": "andreia", "nombre": "Andreia", "aliases": ["Valentía"], "autor": "platon",
      "obras": ["laques", "protagoras"], "ramas": ["etica"], "idea": "…" }
  ],
  "ramas": [ { "id": "etica", "nombre": "Ética" } ]
}
```

- `id`: nombre del fichero en minúsculas, sin tildes, con guiones (`Ignorancia socrática.md` → `ignorancia-socratica`).
- `resumen` de autor: primer párrafo de «Quién es». `resumen` de obra: el callout «En pocas líneas». `idea` de concepto: la sección «Idea». **Solo eso se publica**: el argumento paso a paso y las citas largas se quedan en el vault.
- Un enlace `[[X]]` a una nota que no existe no rompe nada: se ignora y se avisa en la salida del generador.
- Autores del canon sin nota: `leido: false`, sin `resumen` ni `obras`.

## 4. Quién hace qué

| IA | Papel | Por qué |
|---|---|---|
| **Claude (Opus) en el chat + skill `lectura`** | Escribe las notas del vault al leer; mantiene la skill y las plantillas | Es el único que sabe filosofía con rigor; el contenido es lo más valioso |
| **Claude Code (Opus 5.5)** | Arquitecto y revisor: contratos, esqueleto, especificación de cada tarea y **revisión final de cada rama** | Su cuota es la más cara: se gasta en pensar y revisar, no en teclear |
| **Copilot Student** | El generador (`generar.py`) y sus tests; GitHub Actions y Pages. Tareas como issues para el agente en la nube | Código bien acotado y con tests: lo que mejor hace |
| **Antigravity (Gemini)** | La web: línea temporal, grafo, ficha lateral, búsqueda, diseño | Trabajo visual y mediano, contra el JSON de ejemplo |
| **OpenCode (modelos gratis)** | `canon.json` (borrador), mini-vault de tests, accesibilidad, limpieza | Mecánico y sin datos privados; **todo lo factual lo verifica Opus** |
| **Gemini Plus (chat)** | Segunda fuente para comprobar fechas e influencias del canon | Contrastar con otro modelo reduce errores de datos |

Nada de esto es privado: son notas de lectura que vas a publicar. Aun así, las citas largas de la traducción de Gredos no deben llegar a la web (ver §3).

## 5. Cómo trabajan juntas

1. **Una tarea = una rama = una carpeta.** `git worktree add ../mapa-copilot -b copilot/T03-generador`. Prefijo de rama con el agente: `claude/`, `copilot/`, `antigravity/`, `opencode/`.
2. **Cada tarea en `TAREAS.md`** con: ID, agente, estado (`pendiente` · `en curso` · `en revisión` · `hecha`), qué ficheros puede tocar y criterio de aceptación. Un agente solo toca los ficheros de su tarea.
3. **Al terminar**, el agente pone la tarea `en revisión` y deja una nota de 3-5 líneas en la propia tarea: qué hizo y qué no.
4. **Revisión con Opus** (Claude Code): `git diff main...<rama>`, tests, contraste con el contrato y veredicto: *fusionar*, *corregir* (con lista concreta, que vuelve al mismo agente) o *descartar*. Jaime fusiona solo lo aprobado.
5. **Si un agente necesita cambiar un contrato**, no lo cambia: abre una tarea para Claude Code. Los contratos son lo único que coordina a todos.

**Ritmo semanal:** las tareas se lanzan por la noche (21:00); los agentes en la nube trabajan durante la jornada; 15 min de revisión por la tarde. Antigravity tiene cuota semanal: dale como mucho 2 tareas por semana.

## 6. Fases

### Fase 0 — Cimientos (Claude Code, una sesión)
- Repo `mapa-filosofia`, `AGENTS.md` y `CLAUDE.md` (enlace), este `PLAN.md`, `TAREAS.md`.
- `contratos/vault.md` y `contratos/datos.md` completos.
- `web/datos.ejemplo.json` con Sócrates, Platón, 4 obras, 8 conceptos y 10 autores del canon.
- `tests/vault_ejemplo/`: copia recortada del vault real con casos raros (tildes, alias, enlace roto, propiedad vacía).

### Fase 1 — En paralelo (una semana)
- **T01 Claude (chat):** añadir `nacimiento`, `muerte` e `influencias` a la plantilla, a `Platón.md` y `Sócrates.md`, y a la skill `lectura`.
- **T02 OpenCode:** borrador de `datos/canon.json` con ~80 autores (presocráticos → s. XX): nombre, fechas, escuela, influencias. **T02b Opus + Gemini:** verificarlo.
- **T03 Copilot:** `generar.py` según `contratos/vault.md` y `contratos/datos.md`, con tests contra `tests/vault_ejemplo/`.
- **T04 Antigravity:** línea temporal (eje de −650 a 2000, escala comprimida antes de Cristo, una fila por escuela, obras como marcas dentro de la vida del autor).
- **T05 Antigravity:** grafo de influencias (autores leídos en color, canon en gris; clic → ficha).

### Fase 2 — Integración y publicación
- **T06 Copilot:** GitHub Actions: tests en cada push, publicar `web/` en Pages en `main`.
- **T07 Antigravity:** ficha lateral (autor → obras → conceptos, con enlaces cruzados) y búsqueda.
- **T08 OpenCode:** accesibilidad (teclado, contraste, texto alternativo) y que funcione en móvil.
- **T09 Claude Code:** revisión completa y primera publicación.

### Fase 3 — El bucle de crecimiento (para siempre)
Lees → la skill `lectura` crea las notas en el vault → `python3 generar.py ~/Desktop/Filosofía` → commit → Pages se actualiza sola. Aristóteles (*Ética a Nicómaco*, *Metafísica*) es la primera prueba real: si añadir un autor nuevo pide tocar código, algo del diseño está mal.

Ideas para después, sin fecha: grafo de conceptos (qué idea responde a cuál, p. ej. *Andreia* en Platón frente a Aristóteles), filtro por rama, recorrido de lectura recomendado, exportar el grafo a la vista de grafo de Obsidian.

## 7. Riesgos

- **Datos inventados en el canon.** Es lo más probable que salga mal: los modelos baratos se inventan fechas e influencias. Nada del canon se fusiona sin T02b.
- **Ficheros solo en iCloud.** Si el vault está en el Escritorio sincronizado, descarga la carpeta antes de generar o el generador leerá ficheros vacíos (que avise si encuentra alguno).
- **Copyright.** Solo resúmenes propios y citas cortas con referencia Stephanus/Bekker; nada de pasajes de la traducción.
- **Complejidad.** Si una tarea pide un framework, un bundler o un servidor, la respuesta es no: el proyecto debe seguir siendo un script y una carpeta estática.
