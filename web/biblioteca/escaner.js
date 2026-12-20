// Lee el ISBN del código de barras con la cámara. Safari no trae lector, así que
// se usa zxing-wasm, que solo se descarga al abrir la cámara por primera vez.
import { isbnValido } from "./modelo.js";

const CDN = "https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/";
const LECTOR = { url: `${CDN}iife/reader/index.js`, huella: "sha384-4bgR7L4gLLFj4JAqkIitb1UdvY6YljSWi2e40joYsNNWINRFTKQuWvMBMVIeFOgh" };
const WASM = { url: `${CDN}reader/zxing_reader.wasm`, huella: "sha384-e1dVFHrX4R8BrSuqYyKC65taezRJ6znlrUR+y30+08/evqUQM6lF441rMNJmrBbu" };
const CADA_MS = 120;
const AYUDA = "Pon el código de barras recto y cerca, sin que se desenfoque.";

let carga = null;

function cargarLector() {
  carga ??= (async () => {
    const binario = fetch(WASM.url, { integrity: WASM.huella }).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.arrayBuffer();
    });
    await Promise.all([binario, new Promise((bien, mal) => {
      const s = document.createElement("script");
      Object.assign(s, { src: LECTOR.url, integrity: LECTOR.huella, crossOrigin: "anonymous", onload: bien, onerror: mal });
      document.head.append(s);
    })]);
    await window.ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: await binario }, fireImmediately: true });
    return window.ZXingWASM;
  })();
  carga.catch(() => { carga = null; });   // sin conexión: se podrá reintentar
  return carga;
}

const ERRORES = {
  NotAllowedError: "No hay permiso para usar la cámara. Dáselo a esta web en los ajustes del navegador.",
  NotFoundError: "Este dispositivo no tiene cámara.",
  NotReadableError: "Otra aplicación está usando la cámara.",
};

/** Abre la cámara y devuelve el ISBN leído, o null si se cierra sin leer. */
export function escanearIsbn() {
  const dialogo = document.createElement("dialog");
  dialogo.className = "escaner";
  dialogo.setAttribute("aria-label", "Escanear el código de barras");
  const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true });
  const aviso = document.createElement("p");
  aviso.setAttribute("role", "status");
  aviso.textContent = "Abriendo la cámara…";
  const cerrar = Object.assign(document.createElement("button"), { type: "button", className: "boton", textContent: "Cancelar" });
  cerrar.addEventListener("click", () => dialogo.close());
  dialogo.append(video, aviso, cerrar);
  document.body.append(dialogo);
  dialogo.showModal();

  return new Promise((resolver) => {
    let camara = null;
    let leido = null;
    const abierto = () => dialogo.open;
    const alNavegar = () => dialogo.close();
    window.addEventListener("hashchange", alNavegar);
    dialogo.addEventListener("close", () => {
      window.removeEventListener("hashchange", alNavegar);
      camara?.getTracks().forEach((pista) => pista.stop());
      dialogo.remove();
      resolver(leido);
    }, { once: true });

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
        const lector = cargarLector();
        lector.catch(() => {});   // si falla, se avisa al esperarlo más abajo
        camara = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (!abierto()) { camara.getTracks().forEach((pista) => pista.stop()); return; }
        video.srcObject = camara;
        await video.play();
        const zxing = await lector;
        aviso.textContent = AYUDA;
        let ajenoHasta = 0;
        const lienzo = document.createElement("canvas");
        const pincel = lienzo.getContext("2d", { willReadFrequently: true });
        while (abierto()) {
          if (video.videoWidth) {
            lienzo.width = video.videoWidth;
            lienzo.height = video.videoHeight;
            pincel.drawImage(video, 0, 0);
            const codigos = await zxing.readBarcodes(pincel.getImageData(0, 0, lienzo.width, lienzo.height), { formats: ["EAN13"] });
            const isbn = codigos.find((c) => /^97[89]/.test(c.text) && isbnValido(c.text));
            if (isbn && abierto()) {
              leido = isbn.text;
              dialogo.close();
              return;
            }
            if (codigos.length) ajenoHasta = Date.now() + 2000;
            const texto = Date.now() < ajenoHasta ? "Ese código no es un ISBN: busca el que empieza por 978 o 979." : AYUDA;
            if (aviso.textContent !== texto) aviso.textContent = texto;
          }
          await new Promise((r) => setTimeout(r, CADA_MS));
        }
      } catch (err) {
        if (!abierto()) return;
        aviso.textContent = ERRORES[err?.name] || "No se ha podido abrir el lector. Comprueba la conexión o escribe el ISBN.";
        video.remove();
        cerrar.textContent = "Cerrar";
      }
    })();
  });
}
