# Contrato de los datos: qué recibe la web

`generar.py` escribe `web/datos.json`. `web/datos.ejemplo.json` tiene la misma forma y sirve para desarrollar sin el generador. Solo Claude Code cambia este fichero.

## Reglas generales

- UTF-8, sin escapar las tildes, sangrado de 2 espacios y salto de línea final.
- **Todos los campos están siempre presentes.** Un dato desconocido es `null`; una lista sin elementos, `[]`. Nunca `""`.
- Los textos son planos, sin Markdown ni HTML.
- Los años son enteros; negativo = a.C. No existe el año 0.
- Toda referencia apunta a un elemento que existe en el fichero.
- Los ids son únicos dentro de cada colección, no entre ellas. La web identifica un elemento por tipo e id.

## Forma

```json
{
  "generado": "2026-12-19",
  "autores": [],
  "obras": [],
  "conceptos": [],
  "ramas": []
}
```

### `autores`

| Campo | Tipo | Significado |
|---|---|---|
| `id`, `nombre` | texto | |
| `nacimiento`, `muerte` | entero o `null` | |
| `vida` | texto o `null` | Fechas para mostrar |
| `epoca`, `escuela` | texto o `null` | |
| `leido` | booleano | `true` si tiene nota en el vault |
| `resumen` | texto o `null` | Siempre `null` si `leido` es `false` |
| `influencias` | ids de autores | Quienes influyeron en él |
| `obras` | ids de obras | Por `orden`. Siempre `[]` si `leido` es `false` |

### `obras`

| Campo | Tipo | Significado |
|---|---|---|
| `id`, `titulo` | texto | |
| `autor` | id de autor | |
| `periodo` | texto o `null` | |
| `orden` | entero o `null` | Orden dentro del autor |
| `fecha` | entero o `null` | Año de composición |
| `estado` | texto o `null` | `Leyendo` o `Leído` |
| `pregunta`, `resumen` | texto o `null` | |
| `conceptos` | ids de conceptos | Inversa de `conceptos[].obras` |

### `conceptos`

| Campo | Tipo | Significado |
|---|---|---|
| `id`, `nombre` | texto | |
| `aliases` | textos | |
| `autor` | id de autor o `null` | |
| `obras` | ids de obras | En el orden de la nota |
| `ramas` | ids de ramas | En el orden de la nota |
| `idea` | texto o `null` | |

### `ramas`

`id` y `nombre`.

## Lecturas

Lo que el mapa sabe de la biblioteca. **No está en `datos.json` ni en este repo**, que es público: la biblioteca lo guarda en el `localStorage` del navegador (`biblioteca.lecturas`) cada vez que carga o guarda libros. «Descargar lecturas», en Cifras, da el mismo JSON.

```json
{
  "generado": "2026-12-20",
  "lecturas": [
    {
      "autores": ["Immanuel Kant"], "autoresMapa": ["kant"],
      "obra": "Crítica de la razón pura", "obraMapa": "critica-de-la-razon-pura",
      "fecha": null, "estado": "pendiente", "libro": "immanuel-kant-critica-de-la-razon-pura"
    }
  ]
}
```

- Una fila por obra. No lleva notas, citas, préstamos ni valoraciones.
- **`autoresMapa`**: ids de `autores`. Vale el mismo nombre o uno que termine igual («Immanuel Kant» es «Kant»). Si no hay ninguno o hay varios, `[]` y la obra no sale en el mapa.
- **`fecha`**: cuándo se terminó, o `null`.
- **`estado`**: los de `biblioteca.md`; si la obra tiene nota, el de la nota.
- **Manda el vault:** si `obraMapa` ya está en `obras`, el mapa no usa la fila.
- Un autor con alguna obra `leído` sale como leído aunque no tenga nota.

## Orden de las listas

Para que el diff de cada lectura sea legible:

- `autores`: por `nacimiento` y luego `id`; los `null`, al final.
- `obras`: en el orden de sus autores; dentro de cada uno, por `orden` (los `null`, al final) y luego `id`.
- `autores[].obras`: igual que en `obras`.
- `conceptos`, `ramas` y `obras[].conceptos`: por `id`.
- `influencias`: en el orden de origen.

## Reglas para la web

- **Obras sin `fecha`:** se reparten a intervalos iguales, por `orden`, entre el 40 % de la vida del autor y su muerte. Es una posición orientativa y la web debe indicarlo como «fecha aproximada».
- **Autor sin `muerte`:** la barra llega hasta hoy si nació después de 1920; si no, se marca solo el nacimiento.
- **Autor sin `nacimiento`:** no sale en la línea temporal, pero sí en el grafo y en la búsqueda.
- **Autor sin `escuela`:** va a la fila «Sin escuela».
- **Grafo:** una flecha por cada influencia, del que influye al influido.
