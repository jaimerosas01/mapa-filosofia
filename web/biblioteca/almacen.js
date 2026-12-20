// Dónde viven los libros: un repo privado de GitHub (un .md por libro) o, en
// modo ejemplo, la memoria del navegador.

const REPO = { dueno: "jaimerosas01", nombre: "biblioteca-datos" };
const API = "https://api.github.com";

const CONSULTA = `query($dueno: String!, $nombre: String!) {
  repository(owner: $dueno, name: $nombre) {
    object(expression: "HEAD:libros") {
      ... on Tree { entries { name oid object { ... on Blob { text } } } }
    }
  }
}`;

function aBase64(texto) {
  let binario = "";
  for (const byte of new TextEncoder().encode(texto)) binario += String.fromCharCode(byte);
  return btoa(binario);
}

export function almacenGitHub(token) {
  async function pedir(ruta, opciones = {}) {
    let respuesta;
    try {
      respuesta = await fetch(API + ruta, {
        ...opciones,
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
      });
    } catch {
      throw new Error("No hay conexión con GitHub.");
    }
    if (respuesta.ok) return respuesta.json();
    const mensajes = {
      401: "GitHub no acepta el token: puede haber caducado.",
      403: "El token no tiene permiso para escribir en biblioteca-datos, o GitHub pide esperar un poco.",
      404: "El token no llega al repo biblioteca-datos.",
      409: "Este libro ha cambiado en otro sitio. Recarga la página antes de guardar.",
      422: "Este libro ha cambiado en otro sitio. Recarga la página antes de guardar.",
    };
    const error = new Error(mensajes[respuesta.status] || `GitHub ha respondido con un error ${respuesta.status}.`);
    error.estado = respuesta.status;
    throw error;
  }

  const ruta = (id) => `/repos/${REPO.dueno}/${REPO.nombre}/contents/libros/${encodeURIComponent(id)}.md`;

  return {
    async cargar() {
      const { data, errors } = await pedir("/graphql", {
        method: "POST", body: JSON.stringify({ query: CONSULTA, variables: REPO }),
      });
      if (!data?.repository) {
        throw new Error(errors?.length ? "El token no llega al repo biblioteca-datos." : "GitHub no ha devuelto los libros.");
      }
      return (data.repository.object?.entries || [])
        .filter((e) => e.name.endsWith(".md") && typeof e.object?.text === "string")
        .map((e) => ({ id: e.name.slice(0, -3), version: e.oid, texto: e.object.text }));
    },
    async guardar(id, texto, version, mensaje) {
      const r = await pedir(ruta(id), {
        method: "PUT", body: JSON.stringify({ message: mensaje, content: aBase64(texto), sha: version || undefined }),
      });
      return r.content.sha;
    },
    async borrar(id, version, mensaje) {
      await pedir(ruta(id), { method: "DELETE", body: JSON.stringify({ message: mensaje, sha: version }) });
    },
  };
}

export function almacenEjemplo(ficheros) {
  let n = 0;
  return {
    cargar: async () => Object.entries(ficheros).map(([id, texto]) => ({ id, texto, version: "0" })),
    guardar: async () => String(++n),
    borrar: async () => {},
  };
}
