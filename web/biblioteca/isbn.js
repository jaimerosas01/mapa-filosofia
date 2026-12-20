// Datos de un libro por su ISBN: Open Library y, si no lo tiene, Google Books.

// Open Library da a los clásicos su nombre inglés.
const EN_ESPANOL = {
  "Plato": "Platón", "Aristotle": "Aristóteles", "Socrates": "Sócrates", "Xenophon": "Jenofonte",
  "Epicurus": "Epicuro", "Epictetus": "Epicteto", "Marcus Aurelius": "Marco Aurelio", "Seneca": "Séneca",
  "Cicero": "Cicerón", "Plotinus": "Plotino", "Homer": "Homero", "Augustine": "San Agustín",
  "Augustine of Hippo": "San Agustín", "Thomas Aquinas": "Tomás de Aquino", "Herodotus": "Heródoto",
  "Thucydides": "Tucídides", "Euclid": "Euclides", "Lucretius": "Lucrecio",
};
const IDIOMAS = { spa: "es", eng: "en", fre: "fr", ger: "de", ita: "it", por: "pt", cat: "ca", lat: "la", grc: "grc" };

const limpio = (t) => String(t ?? "").normalize("NFC").replace(/[\s;:/,]+$/, "").trim();
const anioDe = (t) => Number(/\b(1[4-9]|20)\d\d\b/.exec(t ?? "")?.[0]) || null;

export function deOpenLibrary(respuesta, isbn) {
  const d = respuesta?.[`ISBN:${isbn}`]?.details;
  if (!d?.title) return null;
  const idioma = d.languages?.[0]?.key?.split("/").pop();
  return {
    titulo: limpio(d.subtitle ? `${limpio(d.title)}: ${d.subtitle}` : d.title),
    autores: (d.authors || []).map((a) => limpio(a.name)).filter(Boolean).map((a) => EN_ESPANOL[a] || a),
    editorial: limpio(d.publishers?.[0]),
    coleccion: limpio(d.series?.[0]),
    anio: anioDe(d.publish_date),
    paginas: d.number_of_pages || null,
    idioma: IDIOMAS[idioma] || idioma || "",
    portada: d.covers?.[0] > 0 ? `https://covers.openlibrary.org/b/id/${d.covers[0]}-M.jpg` : "",
  };
}

export function deGoogle(respuesta) {
  const v = respuesta?.items?.[0]?.volumeInfo;
  if (!v?.title) return null;
  return {
    titulo: limpio(v.subtitle ? `${v.title}: ${v.subtitle}` : v.title),
    autores: (v.authors || []).map(limpio),
    editorial: limpio(v.publisher),
    coleccion: "",
    anio: anioDe(v.publishedDate),
    paginas: v.pageCount || null,
    idioma: v.language || "",
    portada: (v.imageLinks?.thumbnail || "").replace(/^http:/, "https:").replace("&edge=curl", ""),
  };
}

async function pedir(url) {
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  return respuesta.json();
}

/** {datos, fuente} si lo encuentra; {datos: null, fallo} si no (fallo: alguna fuente no respondió). */
export async function buscarIsbn(isbn) {
  const fuentes = [
    ["Open Library", `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&jscmd=details&format=json`, (r) => deOpenLibrary(r, isbn)],
    ["Google Books", `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`, deGoogle],
  ];
  let fallo = false;
  for (const [fuente, url, leer] of fuentes) {
    try {
      const datos = leer(await pedir(url));
      if (datos) return { datos, fuente };
    } catch {
      fallo = true;
    }
  }
  return { datos: null, fallo };
}
