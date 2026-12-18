# Casos de prueba del generador

Entrada: `tests/vault_ejemplo/` y `tests/canon_ejemplo.json`. Los datos son de prueba: algunas fechas e influencias están inventadas a propósito. Cada fila necesita un test.

## Con el mini-vault

| # | Caso | Resultado esperado |
|---|---|---|
| 1 | Tildes y puntuación | Ids `ignorancia-socratica` y `techne-vs-inspiracion`; los nombres conservan las tildes |
| 2 | Influencias de `Platón.md` | `["socrates", "protagoras", "heraclito"]`; aviso por `[[Nadie]]` y sin duplicados |
| 3 | `protagoras` es autor (canon) y obra | Los dos existen; la influencia de Platón apunta al autor |
| 4 | Platón está en la nota y en el canon | Un solo autor, con −428 y −348 (manda la nota) |
| 5 | `San Agustín.md` frente a `agustin-de-hipona` | Un solo autor `san-agustin`: `muerte` 430, `vida`, `escuela` e `influencias` (`["platon"]`) salen del canon |
| 6 | Tomás de Aquino, solo en el canon | `leido: false`, `resumen: null`, `obras: []`, `influencias: ["san-agustin"]` |
| 7 | Influencia desconocida en el canon (Protágoras) | `influencias: []` y aviso |
| 8 | `Sócrates.md`: `escuela: ""`, `influencias: []` y `aliases` como texto suelto | `escuela: null`, `influencias: []`, sin fallo |
| 9 | Resumen de Platón | `Ateniense de familia aristocrática. Fue discípulo de Sócrates y fundó en Atenas la Academia.` |
| 10 | Resumen de la *Apología* | `Defensa de Sócrates ante el tribunal de Atenas. Su única sabiduría es no creer saber lo que no sabe.` |
| 11 | Marcador provisional en `Fedón.md` | `resumen: null`, sin aviso de resumen |
| 12 | `Protágoras.md` sin callout y con `pregunta: ""` | `resumen: null` con aviso; `pregunta: null` |
| 13 | `Obra huérfana.md`: su autor no tiene nota | Se omite con aviso; Heráclito sigue con `obras: []` |
| 14 | Obras de Platón | `["apologia-de-socrates", "laques", "protagoras", "fedon"]`: `orden` vacío, al final |
| 15 | `fecha` | −395 en la *Apología* y `null` en las demás; `fecha_dramatica` se ignora |
| 16 | Obras de `Andreia.md` | `["laques", "protagoras"]` y aviso por `[[Menón]]` |
| 17 | `Téchne vs. inspiración.md`: `obras` como texto suelto y `autor` vacío | `obras: ["apologia-de-socrates"]`, `autor: null` |
| 18 | Relación inversa | Los conceptos del *Laques* son `["andreia", "ignorancia-socratica"]` |
| 19 | `tipo: tesis` | `Ignorancia socrática` sale en `conceptos` |
| 20 | Idea con dos párrafos | Los dos, unidos por un espacio |
| 21 | `Vacío.md`, `Sin propiedades.md` y `YAML roto.md` | Se omiten, con un aviso cada uno |
| 22 | `Plantillas/` e `Inicio.md` | No salen en ninguna colección |
| 23 | Contenido no publicable | Ninguna frase con «no se publica» aparece en el JSON |

## Con un vault temporal

| # | Caso | Resultado esperado |
|---|---|---|
| 24 | Nombre de fichero en NFD | `nombre` en NFC e id correcto |
| 25 | Dos conceptos con el mismo id (`Aporía.md` y `Aporia-.md`) | Error: código 1 y la salida no se toca |
| 26 | Falta la carpeta `Obras/` | Error: código 1 y la salida no se toca |
| 27 | `nacimiento: c. 428` | Aviso y cuenta como vacío |
