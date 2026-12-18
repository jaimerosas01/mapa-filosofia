# Diseño «Mando»

Estilo de la web, tomado del panel personal de Jaime. Idea central: **teselas de color pleno y tamaños muy distintos, cifras enormes, un color vivo por dominio y un dock flotante abajo** en lugar de pestañas arriba. Es un centro de mando, no un documento: fuera el crema, la serif y las cajas con borde fino.

## Tokens

| Token | Claro | Oscuro |
|---|---|---|
| `--fondo` | `#F4F4F8` | `#0A0A0F` |
| `--superficie` | `#FFFFFF` | `#15151C` |
| `--superficie-2` | `#E9E9EE` | `#1F1F28` |
| `--linea` | `#D8D8DE` | `#272731` |
| `--texto` | `#1C1C1E` | `#F5F5F7` |
| `--texto-2` | `#636369` | `#A1A1A8` |
| `--pista` | `#DCDCE1` | `#2E2E3A` |

El tema sigue al sistema y se puede fijar a mano con un botón de la cabecera (`data-tema="claro"` u `"oscuro"` en `<html>`, recordado en `localStorage`; sin storage, todo funciona igual).

Colores de dominio: relleno de las teselas, igual en los dos temas, con el color del texto que va encima; y acento para texto y trazos sobre el fondo, distinto en cada tema.

| Dominio | Relleno | Tinta | Acento claro | Acento oscuro |
|---|---|---|---|---|
| Autores | `#7340DB` | `#FFFFFF` | `#7340DB` | `#B69CFF` |
| Obras | `#FFA34D` | `#0A0A0F` | `#A85300` | `#FFA34D` |
| Conceptos | `#40C8C0` | `#0A0A0F` | `#0B7A75` | `#40C8C0` |
| Influencias | `#C6F432` | `#0A0A0F` | `#4A7A06` | `#C6F432` |
| Ramas | `#FF7EB6` | `#0A0A0F` | `#B0306E` | `#FF7EB6` |

Contraste AA: 4,5:1 en todo el texto, en los dos temas. El color nunca es la única señal: autor leído, autor del canon, obra leída y obra en curso se distinguen también por forma, relleno o texto.

## Letra

- `-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, sans-serif`, con `font-variant-numeric: tabular-nums`. Sin fuentes descargadas.
- `h1`: `clamp(52px, 8.2vw, 112px)`, peso 800, `letter-spacing: -0.055em`, `line-height: 0.92`. El título visible puede ser más corto que el actual, por ejemplo «Filosofía».
- Cifra de tesela: `clamp(60px, 5.4vw, 80px)`; tesela gigante, `clamp(88px, 9.4vw, 120px)`; peso 700, `letter-spacing: -0.045em`.
- `h2`: 24 px, peso 800, con un cuadrado de 12 px y radio 4 px del color del dominio delante.

## Piezas

- **Fondo:** dos degradados radiales suaves en las esquinas superiores (azul `#3F51B5` al 16 % y violeta `#7340DB` al 13 %), fijos.
- **Tesela:** radio 28 px (24 en móvil), relleno 24-32 px, sin borde, color pleno. Etiqueta arriba, cifra enorme abajo y una línea de contexto. Si es pulsable, al pasar sube 4 px y crece un 1,2 %, con `cubic-bezier(0.3, 1.4, 0.5, 1)`.
- **Tarjeta neutra:** `--superficie`, radio 24 px y contorno de 1 px con el texto al 7 %.
- **Cápsula:** grupo de botones en una píldora con `--superficie` y contorno de 1 px; los botones de dentro, transparentes y de 36 px (44 en táctil).
- **Dock:** fijo y centrado abajo, radio 28 px, superficie al 74 % con `backdrop-filter: blur(26px) saturate(1.7)` y sombra amplia. Iconos SVG de 22 px en botones de 52 px con radio 17. El activo se rellena con el color de su dominio y lleva un punto debajo; al pasar, el icono crece y sus vecinos un poco menos, con su nombre encima. En móvil va pegado abajo de lado a lado, sin crecer, respeta `env(safe-area-inset-bottom)` y muestra los nombres bajo los iconos.
- **Ficha lateral:** 420 px a la derecha, radio 24 px a la izquierda, entra deslizándose; en móvil, hoja que sube desde abajo con radio 24 arriba.
- **Movimiento:** una sola entrada escalonada al abrir Inicio (55 ms entre piezas). Con `prefers-reduced-motion: reduce`, ninguna animación.
