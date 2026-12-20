# Biblioteca

Qué libros tengo, qué he leído y qué me queda. Web estática, sin dependencias que instalar. Los datos están aparte, en el repo privado `biblioteca-datos`.

**Web:** <https://jaimerosas01.github.io/mapa-filosofia/biblioteca/>. Con [`?ejemplo`](https://jaimerosas01.github.io/mapa-filosofia/biblioteca/?ejemplo) se ve con libros inventados; ahí no se guarda nada.

## Conectar un dispositivo

La web pide un token de GitHub la primera vez y explica cómo crearlo. Que solo llegue a `biblioteca-datos`, con «Contents» en «Read and write». Se guarda en ese navegador. Cuando caduque, se crea otro y se pega igual. Si pierdes el dispositivo, bórralo en <https://github.com/settings/personal-access-tokens>.

## Escanear

En «Añadir», «Escanear código» abre la cámara. El navegador pide permiso la primera vez. Solo funciona por `https` o en el propio Mac. La imagen no sale del dispositivo.

## Con Obsidian y con el mapa

Si una obra tiene puesta su nota de Obsidian, la ficha enseña los conceptos de esa nota. Salen de `datos.json`, así que una nota nueva aparece al volver a ejecutar `generar.py` y publicarlo.

El mapa marca a los autores que tienen obras pendientes en la estantería y las lista en su ficha. Lo toma de la última vez que abriste la biblioteca en ese navegador; en otro dispositivo hay que abrirla allí una vez.

## Ejecutarla en el Mac

```bash
python3 -m http.server -d web 8000
```

Y abre <http://127.0.0.1:8000/biblioteca/>.

## Añadir un libro a mano

Crea un `.md` en `libros/` de `biblioteca-datos`, por ejemplo `aristoteles-metafisica.md`, y súbelo:

```yaml
---
titulo: Metafísica
autores: [Aristóteles]
area: filosofía
---
```

Todos los campos están en [`contratos/biblioteca.md`](../../contratos/biblioteca.md).

## Ficheros

| Fichero | Qué hace |
|---|---|
| `modelo.js` | Leer y escribir el Markdown, estados y filtros |
| `almacen.js` | Leer y guardar en GitHub |
| `isbn.js` | Open Library y Google Books |
| `escaner.js` | Leer el código de barras con la cámara |
| `app.js` | Listado, estantería, ficha, formulario y cifras |
| `ejemplo.js` | Los libros de `?ejemplo` |

Tests: `node --test tests/*.test.mjs`. Necesitan red, porque comprueban la huella de js-yaml en el CDN.
