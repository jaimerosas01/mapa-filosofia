#!/usr/bin/env python3
"""Genera los datos estáticos de la web a partir de un vault de Obsidian."""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

import yaml


COLECCIONES = {
    "autores": "Autores",
    "obras": "Obras",
    "conceptos": "Conceptos",
    "ramas": "Ramas",
}
ENLACE_RE = re.compile(r"\[\[([^\]]*)\]\]")
MARKDOWN_LINK_RE = re.compile(r"\[([^\]]+)\]\([^)]+\)")
MARKDOWN_MARK_RE = re.compile(r"(\*\*|__|\*|_|~~|`)")
# Una sola cursiva de principio a fin; «*a* y *b*» no es un marcador.
MARCADOR_RE = re.compile(r"\*[^*]+\*|_[^_]+_")


class ErrorGeneracion(Exception):
    """Error que debe impedir la escritura de la salida."""


def id_de_nombre(nombre: str) -> str:
    """Normaliza el nombre de una nota o alias a un identificador estable."""
    descompuesto = unicodedata.normalize("NFD", unicodedata.normalize("NFC", nombre))
    sin_diacriticos = "".join(
        caracter
        for caracter in descompuesto
        if unicodedata.category(caracter) != "Mn"
    )
    return re.sub(r"[^a-z0-9]+", "-", sin_diacriticos.lower()).strip("-")


def texto_plano(valor: str) -> str:
    """Convierte Markdown e incrustaciones de Obsidian a texto plano."""

    def sustituir_enlace(match: re.Match[str]) -> str:
        destino_y_texto = match.group(1)
        destino, separador, texto = destino_y_texto.partition("|")
        mostrado = texto if separador else destino
        return mostrado.split("#", 1)[0] if not separador else mostrado

    resultado = ENLACE_RE.sub(sustituir_enlace, valor)
    resultado = MARKDOWN_LINK_RE.sub(r"\1", resultado)
    resultado = MARKDOWN_MARK_RE.sub("", resultado)
    return re.sub(r"\s+", " ", resultado).strip()


def valor_vacio(valor: Any) -> bool:
    return valor is None or valor == ""


def como_lista(valor: Any) -> list[Any]:
    if valor_vacio(valor):
        return []
    return valor if isinstance(valor, list) else [valor]


def texto_opcional(valor: Any, aviso: Any, propiedad: str) -> str | None:
    if valor_vacio(valor):
        return None
    if not isinstance(valor, str):
        aviso(f"la propiedad {propiedad} debe ser texto")
        return None
    resultado = valor.strip()
    return resultado or None


def entero_opcional(valor: Any, aviso: Any, propiedad: str) -> int | None:
    if valor_vacio(valor):
        return None
    if isinstance(valor, bool) or not isinstance(valor, int):
        aviso(f"la propiedad {propiedad} debe ser un entero")
        return None
    if valor == 0:
        aviso(f"la propiedad {propiedad} no puede ser el año 0")
        return None
    return valor


def extraer_propiedades_y_cuerpo(contenido: str) -> tuple[dict[str, Any], str]:
    lineas = contenido.splitlines()
    if not lineas or lineas[0].strip() != "---":
        raise ValueError("no se encontraron propiedades YAML")
    try:
        cierre = next(i for i in range(1, len(lineas)) if lineas[i].strip() == "---")
    except StopIteration as exc:
        raise ValueError("las propiedades YAML no tienen cierre") from exc
    propiedades = yaml.safe_load("\n".join(lineas[1:cierre]))
    if not isinstance(propiedades, dict) or not propiedades:
        raise ValueError("no se encontraron propiedades YAML")
    return propiedades, "\n".join(lineas[cierre + 1 :])


def contenido_seccion(cuerpo: str, encabezado: str) -> str | None:
    patron = re.compile(
        rf"(?m)^##[ \t]+{re.escape(encabezado)}[ \t]*\r?\n(.*?)(?=^##[ \t]+|\Z)",
        re.DOTALL,
    )
    coincidencia = patron.search(cuerpo)
    if not coincidencia:
        return None
    return coincidencia.group(1).strip()


def primer_parrafo(texto: str) -> str:
    return re.split(r"\n\s*\n", texto.strip(), maxsplit=1)[0].strip()


def extraer_resumen_autor(cuerpo: str) -> str | None:
    seccion = contenido_seccion(cuerpo, "Quién es")
    if not seccion:
        return None
    parrafo = primer_parrafo(seccion)
    if MARCADOR_RE.fullmatch(parrafo):
        return None
    texto = texto_plano(parrafo)
    if not texto:
        return None
    return texto


def extraer_resumen_obra(cuerpo: str) -> str | None:
    lineas = cuerpo.splitlines()
    for indice, linea in enumerate(lineas):
        if re.match(r"^\s*>\s*\[!abstract\]\s*En pocas líneas\s*$", linea):
            contenido: list[str] = []
            for siguiente in lineas[indice + 1 :]:
                coincidencia = re.match(r"^\s*>\s?(.*)$", siguiente)
                if not coincidencia:
                    break
                contenido.append(coincidencia.group(1))
            bruto = "\n".join(contenido).strip()
            if not bruto:
                return None
            texto = texto_plano(bruto)
            if MARCADOR_RE.fullmatch(bruto.strip()):
                return None
            return texto or None
    return None


def extraer_idea(cuerpo: str) -> str | None:
    idea = contenido_seccion(cuerpo, "Idea")
    if not idea:
        return None
    if MARCADOR_RE.fullmatch(idea.strip()):
        return None
    texto = texto_plano(idea)
    if not texto:
        return None
    return texto


def destino_enlace(valor: Any) -> str | None:
    if not isinstance(valor, str):
        return None
    coincidencia = ENLACE_RE.fullmatch(valor.strip())
    if coincidencia:
        destino = coincidencia.group(1).partition("|")[0]
        destino = destino.partition("#")[0].strip().rstrip("/")
        return destino.split("/")[-1] if destino else None
    destino = valor.strip()
    if not destino:
        return None
    return destino.partition("#")[0].rstrip("/").split("/")[-1]


class Generador:
    def __init__(self, vault: Path, canon_path: Path, fecha: str):
        self.vault = vault
        self.canon_path = canon_path
        self.fecha = fecha
        self.colecciones: dict[str, list[dict[str, Any]]] = {}
        self.indices: dict[str, dict[str, dict[str, Any]]] = {}
        self.nombres_canon: dict[str, dict[str, Any]] = {}

    def aviso(self, ruta: str, mensaje: str) -> None:
        mensaje = re.sub(r"\s+", " ", mensaje).strip()
        print(f"AVISO {ruta}: {mensaje}", file=sys.stderr)

    def cargar_notas(self, nombre_coleccion: str, carpeta: str) -> list[dict[str, Any]]:
        directorio = self.vault / carpeta
        archivos = sorted(
            (archivo for archivo in directorio.iterdir() if archivo.is_file() and archivo.suffix == ".md"),
            key=lambda archivo: archivo.name,
        )
        ids: dict[str, Path] = {}
        for archivo in archivos:
            identificador = id_de_nombre(archivo.stem)
            if identificador in ids:
                raise ErrorGeneracion(
                    f"ids duplicados en {carpeta}: {ids[identificador].name} y {archivo.name}"
                )
            ids[identificador] = archivo

        elementos: list[dict[str, Any]] = []
        for archivo in archivos:
            relativo = archivo.relative_to(self.vault).as_posix()
            if archivo.stat().st_size == 0:
                self.aviso(relativo, "fichero vacío; se omite")
                continue
            try:
                contenido = archivo.read_text(encoding="utf-8")
            except (OSError, UnicodeError) as exc:
                self.aviso(relativo, f"no se pudo leer el fichero ({exc}); se omite")
                continue
            try:
                propiedades, cuerpo = extraer_propiedades_y_cuerpo(contenido)
            except (ValueError, yaml.YAMLError) as exc:
                self.aviso(relativo, f"propiedades ausentes o YAML inválido ({exc}); se omite")
                continue
            nombre = unicodedata.normalize("NFC", archivo.stem)
            elemento = {
                "id": id_de_nombre(nombre),
                "nombre": nombre,
                "propiedades": propiedades,
                "cuerpo": cuerpo,
                "ruta": relativo,
                "coleccion": nombre_coleccion,
            }
            elementos.append(elemento)
        return elementos

    def cargar_canon(self) -> list[dict[str, Any]]:
        if not self.canon_path.exists():
            self.aviso(self.ruta_relativa(self.canon_path), "no existe el canon; se continúa vacío")
            return []
        try:
            contenido = self.canon_path.read_text(encoding="utf-8")
            canon = json.loads(contenido)
        except (OSError, UnicodeError, json.JSONDecodeError) as exc:
            raise ErrorGeneracion(f"canon no válido: {exc}") from exc
        if not isinstance(canon, list):
            raise ErrorGeneracion("el canon JSON debe ser una lista de autores")
        ids: set[str] = set()
        autores: list[dict[str, Any]] = []
        for indice, fila in enumerate(canon):
            ruta = self.ruta_relativa(self.canon_path)
            if not isinstance(fila, dict) or not isinstance(fila.get("nombre"), str):
                raise ErrorGeneracion(f"{ruta}: entrada {indice + 1} sin nombre válido")
            nombre = unicodedata.normalize("NFC", fila["nombre"])
            identificador = fila.get("id")
            if not isinstance(identificador, str) or not identificador:
                identificador = id_de_nombre(nombre)
            if identificador in ids:
                raise ErrorGeneracion(f"ids duplicados en el canon: {identificador}")
            ids.add(identificador)
            aliases = self.lista_textos(fila.get("aliases"), ruta, "aliases")
            autor = {
                "id": identificador,
                "nombre": nombre,
                "aliases": aliases,
                "nacimiento": self.entero_canon(fila.get("nacimiento"), ruta, "nacimiento"),
                "muerte": self.entero_canon(fila.get("muerte"), ruta, "muerte"),
                "vida": self.texto_canon(fila.get("vida"), ruta, "vida"),
                "epoca": self.texto_canon(fila.get("epoca"), ruta, "epoca"),
                "escuela": self.texto_canon(fila.get("escuela"), ruta, "escuela"),
                "influencias": self.lista_textos(fila.get("influencias"), ruta, "influencias"),
            }
            autores.append(autor)
            for alias in [identificador, id_de_nombre(nombre), *(id_de_nombre(a) for a in aliases)]:
                self.nombres_canon.setdefault(alias, autor)
        return autores

    def ruta_relativa(self, ruta: Path) -> str:
        try:
            return ruta.resolve().relative_to(Path.cwd().resolve()).as_posix()
        except ValueError:
            return ruta.as_posix()

    def lista_textos(self, valor: Any, ruta: str, propiedad: str) -> list[str]:
        salida: list[str] = []
        for elemento in como_lista(valor):
            if not isinstance(elemento, str):
                self.aviso(ruta, f"se ignora un valor no textual de {propiedad}")
                continue
            elemento = elemento.strip()
            if elemento and elemento not in salida:
                salida.append(elemento)
        return salida

    def entero_canon(self, valor: Any, ruta: str, propiedad: str) -> int | None:
        if valor_vacio(valor):
            return None
        if isinstance(valor, bool) or not isinstance(valor, int) or valor == 0:
            self.aviso(ruta, f"se ignora {propiedad} no válido del canon")
            return None
        return valor

    def texto_canon(self, valor: Any, ruta: str, propiedad: str) -> str | None:
        if valor_vacio(valor):
            return None
        if not isinstance(valor, str):
            self.aviso(ruta, f"se ignora {propiedad} no textual del canon")
            return None
        return valor.strip() or None

    def normalizar_enlaces(
        self,
        valores: Any,
        indice: dict[str, dict[str, Any]],
        ruta: str,
        coleccion_destino: str,
    ) -> list[str]:
        encontrados: list[str] = []
        for valor in como_lista(valores):
            destino = destino_enlace(valor)
            if destino is None:
                self.aviso(ruta, f"enlace sin destino en {coleccion_destino}; se ignora")
                continue
            clave = id_de_nombre(destino)
            elemento = indice.get(clave)
            if elemento is None:
                self.aviso(ruta, f"enlace inexistente a {coleccion_destino}: {destino}")
                continue
            if elemento["id"] not in encontrados:
                encontrados.append(elemento["id"])
        return encontrados

    def preparar(self) -> dict[str, Any]:
        if not self.vault.is_dir():
            raise ErrorGeneracion(f"el vault no existe: {self.vault}")
        for carpeta in COLECCIONES.values():
            if not (self.vault / carpeta).is_dir():
                raise ErrorGeneracion(f"falta la carpeta obligatoria: {carpeta}/")

        canon = self.cargar_canon()
        for nombre, carpeta in COLECCIONES.items():
            self.colecciones[nombre] = self.cargar_notas(nombre, carpeta)
        for nombre, elementos in self.colecciones.items():
            self.indices[nombre] = {elemento["id"]: elemento for elemento in elementos}

        return self.generar_datos(canon)

    def generar_datos(self, canon: list[dict[str, Any]]) -> dict[str, Any]:
        notas = self.colecciones["autores"]
        canon_para_nota: dict[str, dict[str, Any]] = {}
        nota_canon: dict[str, str] = {}
        for nota in notas:
            propiedades = nota["propiedades"]
            aliases = self.lista_textos(propiedades.get("aliases"), nota["ruta"], "aliases")
            claves = {nota["id"], *(id_de_nombre(alias) for alias in aliases)}
            coincidencias = [
                autor
                for autor in canon
                if any(
                    self.nombres_canon.get(clave) is autor
                    for clave in claves
                )
            ]
            if len(coincidencias) > 1:
                self.aviso(nota["ruta"], "coincide con varias entradas del canon; se usa la primera")
            if coincidencias:
                elegido = coincidencias[0]
                canon_para_nota[nota["id"]] = elegido
                nota_canon[elegido["id"]] = nota["id"]

        autores: list[dict[str, Any]] = []
        autor_por_alias: dict[str, dict[str, Any]] = {
            nota["id"]: {"id": nota["id"]} for nota in notas
        }
        for nota in notas:
            propiedades = nota["propiedades"]
            canon_autor = canon_para_nota.get(nota["id"])
            aliases = self.lista_textos(propiedades.get("aliases"), nota["ruta"], "aliases")
            alias_canon = (
                [canon_autor["id"], canon_autor["nombre"], *canon_autor["aliases"]]
                if canon_autor
                else []
            )
            for alias in [*aliases, *alias_canon]:
                autor_por_alias.setdefault(id_de_nombre(alias), {"id": nota["id"]})
            for clave in (
                nota["id"],
                *(id_de_nombre(alias) for alias in aliases),
                *(id_de_nombre(alias) for alias in alias_canon),
            ):
                autor_por_alias.setdefault(clave, {"id": nota["id"]})
            autores.append(
                self.autor_desde_nota(nota, canon_autor)
            )

        for autor_canon in canon:
            if autor_canon["id"] in nota_canon:
                continue
            for clave in (autor_canon["id"], id_de_nombre(autor_canon["nombre"]),
                          *(id_de_nombre(alias) for alias in autor_canon["aliases"])):
                autor_por_alias.setdefault(clave, {"id": autor_canon["id"]})
            autores.append(
                {
                    "id": autor_canon["id"],
                    "nombre": autor_canon["nombre"],
                    "nacimiento": autor_canon["nacimiento"],
                    "muerte": autor_canon["muerte"],
                    "vida": autor_canon["vida"],
                    "epoca": autor_canon["epoca"],
                    "escuela": autor_canon["escuela"],
                    "leido": False,
                    "resumen": None,
                    "influencias": [],
                    "obras": [],
                }
            )

        indice_autores = {autor["id"]: {"id": autor["id"]} for autor in autores}
        for clave, autor in autor_por_alias.items():
            indice_autores.setdefault(clave, autor)
        for autor, nota in zip(autores, notas):
            propiedades = nota["propiedades"]
            canon_autor = canon_para_nota.get(nota["id"])
            influencias_presentes = (
                "influencias" in propiedades
                and not valor_vacio(propiedades["influencias"])
            )
            valor_influencias = propiedades.get("influencias") if influencias_presentes else (
                canon_autor["influencias"] if canon_autor else []
            )
            if isinstance(valor_influencias, str):
                valor_influencias = [valor_influencias]
            autor["influencias"] = self.resolver_influencias(
                valor_influencias, autor_por_alias, nota["ruta"], canon
            )
        canon_por_id = {autor["id"]: autor for autor in canon}
        for autor in autores:
            if autor["leido"]:
                continue
            autor_canon = canon_por_id[autor["id"]]
            autor["influencias"] = self.resolver_influencias(
                autor_canon["influencias"],
                autor_por_alias,
                self.ruta_relativa(self.canon_path),
                canon,
            )
        self._autores_en_generacion = autores
        for autor in autores:
            if autor["nacimiento"] is None:
                fuente = next((nota for nota in notas if nota["id"] == autor["id"]), None)
                self.aviso(fuente["ruta"] if fuente else "datos/canon.json",
                           f"{autor['nombre']} no tiene nacimiento")

        obras = self.generar_obras(indice_autores, autor_por_alias)
        self._obras_temporales = obras
        obras_por_autor: dict[str, list[dict[str, Any]]] = {autor["id"]: [] for autor in autores}
        for obra in obras:
            obras_por_autor[obra["autor"]].append(obra)
        for lista in obras_por_autor.values():
            lista.sort(key=lambda obra: (obra["orden"] is None, obra["orden"] or 0, obra["id"]))
        for autor in autores:
            autor["obras"] = [obra["id"] for obra in obras_por_autor[autor["id"]]]

        conceptos = self.generar_conceptos(indice_autores, autor_por_alias)
        ramas = [
            {"id": rama["id"], "nombre": rama["nombre"]}
            for rama in self.colecciones["ramas"]
        ]
        ramas.sort(key=lambda rama: rama["id"])

        conceptos_por_obra: dict[str, list[str]] = {obra["id"]: [] for obra in obras}
        for concepto in conceptos:
            for obra_id in concepto["obras"]:
                if obra_id not in conceptos_por_obra:
                    continue
                conceptos_por_obra[obra_id].append(concepto["id"])
        for obra in obras:
            obra["conceptos"] = sorted(conceptos_por_obra[obra["id"]])

        autores.sort(key=lambda autor: (autor["nacimiento"] is None,
                                        autor["nacimiento"] or 0, autor["id"]))
        orden_autor = {autor["id"]: indice for indice, autor in enumerate(autores)}
        obras.sort(key=lambda obra: (orden_autor[obra["autor"]],
                                     obra["orden"] is None,
                                     obra["orden"] or 0, obra["id"]))
        conceptos.sort(key=lambda concepto: concepto["id"])
        return {
            "generado": self.fecha,
            "autores": autores,
            "obras": obras,
            "conceptos": conceptos,
            "ramas": ramas,
        }

    def autor_desde_nota(
        self, nota: dict[str, Any], canon: dict[str, Any] | None
    ) -> dict[str, Any]:
        propiedades = nota["propiedades"]

        def propiedad_texto(clave: str) -> str | None:
            valor = texto_opcional(propiedades.get(clave), lambda mensaje: self.aviso(nota["ruta"], mensaje), clave)
            return valor if valor is not None or canon is None else canon[clave]

        def propiedad_entero(clave: str) -> int | None:
            valor = entero_opcional(propiedades.get(clave), lambda mensaje: self.aviso(nota["ruta"], mensaje), clave)
            return valor if valor is not None or canon is None else canon[clave]

        resumen = extraer_resumen_autor(nota["cuerpo"])
        if resumen is None and not self.es_marcador_seccion(nota["cuerpo"], "Quién es"):
            self.aviso(nota["ruta"], "falta un resumen válido en ## Quién es")
        return {
            "id": nota["id"],
            "nombre": nota["nombre"],
            "nacimiento": propiedad_entero("nacimiento"),
            "muerte": propiedad_entero("muerte"),
            "vida": propiedad_texto("vida"),
            "epoca": propiedad_texto("epoca"),
            "escuela": propiedad_texto("escuela"),
            "leido": True,
            "resumen": resumen,
            "influencias": [],
            "obras": [],
        }

    def es_marcador_seccion(self, cuerpo: str, encabezado: str) -> bool:
        seccion = contenido_seccion(cuerpo, encabezado)
        return bool(seccion and MARCADOR_RE.fullmatch(seccion.strip()))

    def resolver_influencias(
        self,
        valores: Any,
        autores: dict[str, dict[str, Any]],
        ruta: str,
        canon: list[dict[str, Any]],
    ) -> list[str]:
        salida: list[str] = []
        por_id_canon = {autor["id"]: autor for autor in canon}
        for valor in como_lista(valores):
            if not isinstance(valor, str):
                self.aviso(ruta, "se ignora una influencia no textual")
                continue
            destino = destino_enlace(valor)
            if destino is None:
                self.aviso(ruta, "influencia sin destino; se ignora")
                continue
            clave = id_de_nombre(destino)
            autor = autores.get(clave)
            if autor is None:
                canon_autor = por_id_canon.get(clave)
                if canon_autor:
                    clave_canon = id_de_nombre(canon_autor["nombre"])
                    autor = autores.get(clave_canon) or autores.get(canon_autor["id"])
            if autor is None:
                self.aviso(ruta, f"enlace inexistente a autores: {destino}")
                continue
            if autor["id"] not in salida:
                salida.append(autor["id"])
        return salida

    def generar_obras(
        self,
        indice_autores: dict[str, dict[str, Any]],
        autores_alias: dict[str, dict[str, Any]],
    ) -> list[dict[str, Any]]:
        obras: list[dict[str, Any]] = []
        indice_autores_completo = dict(indice_autores)
        indice_autores_completo.update(autores_alias)
        for nota in self.colecciones["obras"]:
            propiedades = nota["propiedades"]
            autor_destino = destino_enlace(propiedades.get("autor"))
            autor_clave = id_de_nombre(autor_destino) if autor_destino else ""
            autor = indice_autores_completo.get(autor_clave)
            if autor is None or not any(
                a["id"] == autor["id"] and a["leido"]
                for a in self._autores_en_generacion
            ):
                self.aviso(nota["ruta"], "obra sin autor válido con nota; se omite")
                continue
            resumen = extraer_resumen_obra(nota["cuerpo"])
            if resumen is None and not self.resumen_marcador_obra(nota["cuerpo"]):
                self.aviso(nota["ruta"], "falta el callout En pocas líneas")
            avisar = lambda mensaje: self.aviso(nota["ruta"], mensaje)
            obras.append(
                {
                    "id": nota["id"],
                    "titulo": nota["nombre"],
                    "autor": autor["id"],
                    "periodo": texto_opcional(propiedades.get("periodo"), avisar, "periodo"),
                    "orden": entero_opcional(propiedades.get("orden"), avisar, "orden"),
                    "fecha": entero_opcional(propiedades.get("fecha"), avisar, "fecha"),
                    "estado": texto_opcional(propiedades.get("estado"), avisar, "estado"),
                    "pregunta": texto_opcional(propiedades.get("pregunta"), avisar, "pregunta"),
                    "resumen": resumen,
                    "conceptos": [],
                }
            )
        return obras

    def resumen_marcador_obra(self, cuerpo: str) -> bool:
        lineas = cuerpo.splitlines()
        for indice, linea in enumerate(lineas):
            if re.match(r"^\s*>\s*\[!abstract\]\s*En pocas líneas\s*$", linea):
                marcador = "\n".join(
                    coincidencia.group(1)
                    for texto in lineas[indice + 1 :]
                    if (coincidencia := re.match(r"^\s*>\s?(.*)$", texto))
                ).strip()
                return bool(MARCADOR_RE.fullmatch(marcador))
        return False

    def generar_conceptos(
        self,
        indice_autores: dict[str, dict[str, Any]],
        autores_alias: dict[str, dict[str, Any]],
    ) -> list[dict[str, Any]]:
        conceptos: list[dict[str, Any]] = []
        indice_obras = {obra["id"]: obra for obra in self._obras_temporales}
        indice_ramas = self.indices["ramas"]
        indice_autores_completo = dict(indice_autores)
        indice_autores_completo.update(autores_alias)
        for nota in self.colecciones["conceptos"]:
            propiedades = nota["propiedades"]
            autor_destino = destino_enlace(propiedades.get("autor"))
            autor_clave = id_de_nombre(autor_destino) if autor_destino else ""
            autor_ref = indice_autores_completo.get(autor_clave)
            if autor_destino and autor_ref is None:
                self.aviso(nota["ruta"], f"enlace inexistente a autores: {autor_destino}")
            concepto = {
                "id": nota["id"],
                "nombre": nota["nombre"],
                "aliases": self.lista_textos(propiedades.get("aliases"), nota["ruta"], "aliases"),
                "autor": autor_ref["id"] if autor_ref else None,
                "obras": self.normalizar_enlaces(propiedades.get("obras"), indice_obras, nota["ruta"], "obras"),
                "ramas": self.normalizar_enlaces(propiedades.get("ramas"), indice_ramas, nota["ruta"], "ramas"),
                "idea": extraer_idea(nota["cuerpo"]),
            }
            if concepto["idea"] is None and not self.es_marcador_seccion(nota["cuerpo"], "Idea"):
                self.aviso(nota["ruta"], "falta un texto válido en ## Idea")
            conceptos.append(concepto)
        return conceptos


def crear_argumentos() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vault", type=Path, help="ruta del vault de Obsidian")
    parser.add_argument("--canon", type=Path, default=Path("datos/canon.json"))
    parser.add_argument("--salida", type=Path, default=Path("web/datos.json"))
    parser.add_argument("--fecha", help="fecha de generación AAAA-MM-DD")
    return parser


def main(argv: list[str] | None = None) -> int:
    argumentos = crear_argumentos().parse_args(argv)
    if argumentos.fecha:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", argumentos.fecha):
            print("ERROR: --fecha debe tener formato AAAA-MM-DD", file=sys.stderr)
            return 1
        try:
            fecha = dt.date.fromisoformat(argumentos.fecha).isoformat()
        except ValueError:
            print("ERROR: --fecha debe tener formato AAAA-MM-DD", file=sys.stderr)
            return 1
    else:
        fecha = dt.date.today().isoformat()
    generador = Generador(argumentos.vault, argumentos.canon, fecha)
    try:
        datos = generador.preparar()
        salida = json.dumps(datos, ensure_ascii=False, indent=2) + "\n"
        argumentos.salida.parent.mkdir(parents=True, exist_ok=True)
        argumentos.salida.write_text(salida, encoding="utf-8")
    except (ErrorGeneracion, OSError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
