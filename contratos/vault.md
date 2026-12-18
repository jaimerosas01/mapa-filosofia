# Contrato del vault: qué lee el generador

Entrada de `generar.py`: un vault de Obsidian y `datos/canon.json`. La salida está en `datos.md`. Solo Claude Code cambia este fichero.

## Ejecución

```
python3 generar.py <vault> [--canon datos/canon.json] [--salida web/datos.json] [--fecha AAAA-MM-DD]
```

- `--fecha` fija el campo `generado`; por defecto, hoy.
- Los avisos van a stderr, uno por línea, con la ruta de la nota: `AVISO Obras/Laques.md: …`. Un aviso no cambia el código de salida.
- **Errores** (código 1, sin escribir la salida): el vault no existe, falta alguna de las cuatro carpetas, el canon no es JSON válido, o dos elementos de la misma colección tienen el mismo id.
- El generador nunca escribe en el vault.

## Qué ficheros se leen

Los `.md` que están directamente en `Autores/`, `Obras/`, `Conceptos/` y `Ramas/`. Todo lo demás se ignora (`Plantillas/`, `Inicio.md`, `.obsidian/`, ficheros `.base`).

**La carpeta decide qué es cada nota, no la propiedad `tipo`.** En `Conceptos/`, `tipo` vale `concepto`, `método`, `tesis` o `argumento`.

- Fichero vacío (0 bytes): aviso, porque puede estar sin descargar de iCloud, y se omite.
- Sin propiedades o con YAML inválido: aviso y se omite.

## Nombres e ids

El **nombre** es el del fichero sin `.md`, normalizado a Unicode NFC (macOS puede devolver NFD).

El **id** se obtiene del nombre: descomponer en NFD, quitar los diacríticos, pasar a minúsculas, cambiar cada tramo de caracteres que no sean `a-z0-9` por un guion y quitar los guiones de los extremos.

| Nombre | id |
|---|---|
| `Ignorancia socrática` | `ignorancia-socratica` |
| `Téchne vs. inspiración` | `techne-vs-inspiracion` |

Los ids son únicos **dentro de cada colección**, no entre ellas: `protagoras` puede ser a la vez un autor y una obra.

## Propiedades

Una propiedad ausente, `null` o `""` es lo mismo: vacía. Las propiedades que no aparecen aquí se ignoran.

### Autores

| Propiedad | Tipo | Notas |
|---|---|---|
| `nacimiento`, `muerte` | entero | Año; negativo = a.C. (−428 es 428 a.C.). Si hay dos posibles, el primero |
| `vida` | texto | Se muestra tal cual |
| `epoca`, `escuela` | texto | |
| `influencias` | lista de enlaces a autores | Quienes influyeron en él. Se escribe solo en el influido |
| `aliases` | lista de textos | Sirve para emparejar con el canon |

### Obras

| Propiedad | Tipo | Notas |
|---|---|---|
| `autor` | enlace | Obligatoria, a un autor **con nota** |
| `periodo`, `pregunta`, `estado` | texto | `estado`: `Leyendo` o `Leído` |
| `orden` | entero | Orden dentro del autor |
| `fecha` | entero | Opcional. Año de composición; no confundir con `fecha_dramatica`, que se ignora |

Una obra sin autor válido se omite con un aviso.

### Conceptos

| Propiedad | Tipo | Notas |
|---|---|---|
| `autor` | enlace | Opcional |
| `obras`, `ramas` | listas de enlaces | La relación se escribe solo aquí |
| `aliases` | lista de textos | |

### Ramas

Solo cuenta el nombre del fichero.

### Valores que no encajan

- Un texto suelto donde se espera una lista se trata como lista de un elemento.
- Un valor que no se puede interpretar (p. ej. `nacimiento: c. 428`) da un aviso y cuenta como vacío.

## Enlaces

Formas válidas: `[[X]]`, `[[X|texto]]`, `[[X#sección]]` y `[[Carpeta/X]]`. El destino es el último segmento de la ruta, sin sección ni texto.

**La propiedad decide en qué colección se busca:** `autor` e `influencias`, en autores; `obras`, en obras; `ramas`, en ramas. Así `influencias: ["[[Protágoras]]"]` apunta al autor aunque en el vault solo exista la obra *Protágoras*.

- Se compara por id. En autores valen también los `aliases`, tanto de las notas como del canon.
- `influencias` admite autores que solo están en el canon.
- Un enlace sin destino se ignora con un aviso. Nunca rompe la generación.
- Los duplicados se quitan y se conserva el primero.

## Textos que se extraen del cuerpo

| Campo | De dónde sale |
|---|---|
| `resumen` de autor | Primer párrafo de `## Quién es` |
| `resumen` de obra | Contenido del callout `> [!abstract] En pocas líneas`, sin la línea del título |
| `idea` de concepto | Todo el contenido de `## Idea`, hasta el siguiente encabezado `##` |

**Nada más del cuerpo sale del vault.** Los textos se convierten a texto plano:

- `[[X]]` → `X`; `[[X|texto]]` → `texto`; `[texto](url)` → `texto`.
- Se quitan las marcas de negrita, cursiva y código.
- Los saltos de línea pasan a espacio.

Si falta la sección o está vacía, el campo es `null` y se avisa. Un texto que sea entero una cursiva (`*Apuntes pendientes…*`) es un marcador provisional: el campo es `null`, sin aviso.

## Canon

`datos/canon.json` es una lista de autores:

```json
[
  { "id": "san-agustin", "nombre": "San Agustín", "aliases": ["Agustín de Hipona"],
    "nacimiento": 354, "muerte": 430, "vida": "354 - 430 d.C.",
    "epoca": "Antigüedad tardía", "escuela": "Patrística",
    "influencias": ["platon"] }
]
```

- `id` sale de `nombre` con la regla de arriba.
- `influencias` son ids del propio canon. Los desconocidos se ignoran con un aviso.
- `aliases` es opcional. `nacimiento`, `muerte`, `vida`, `epoca` y `escuela` pueden ser `null`.

### Fusión con las notas

Una nota y una entrada del canon son el mismo autor si coinciden sus ids o el de alguno de sus `aliases`. Entonces:

1. Sale un solo autor, con el id y el nombre de la nota y `leido: true`.
2. La nota manda. El canon solo rellena las propiedades vacías de la nota.
3. `influencias: []` escrito en la nota es una respuesta («ninguna») y se respeta. Solo se usa el canon si la propiedad falta o es `null`.
4. Las influencias que apuntaban al id del canon pasan a apuntar al de la nota.

Si tras la fusión un autor no tiene `nacimiento`, se publica igualmente y se avisa.
