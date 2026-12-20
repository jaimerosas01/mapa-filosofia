// Se carga en <head>, antes de pintar, para que la página no parpadee.
(function () {
  "use strict";
  try {
    const tema = localStorage.getItem("tema");
    if (tema === "claro" || tema === "oscuro") document.documentElement.setAttribute("data-tema", tema);
  } catch (_err) {}
})();
