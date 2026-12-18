import json
import shutil
import subprocess
import sys
import tempfile
import unittest
import unicodedata
from pathlib import Path


RAIZ = Path(__file__).resolve().parents[1]
VAULT = RAIZ / "tests" / "vault_ejemplo"
CANON = RAIZ / "tests" / "canon_ejemplo.json"
GENERADOR = RAIZ / "generar.py"


class PruebasGenerador(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directorio = tempfile.TemporaryDirectory()
        cls.salida = Path(cls.directorio.name) / "datos.json"
        cls.comando = [
            sys.executable,
            str(GENERADOR),
            str(VAULT),
            "--canon",
            str(CANON),
            "--salida",
            str(cls.salida),
            "--fecha",
            "2026-12-19",
        ]
        cls.ejecucion = subprocess.run(
            cls.comando, cwd=RAIZ, capture_output=True, text=True, check=False
        )
        if cls.ejecucion.returncode != 0:
            raise AssertionError(cls.ejecucion.stderr)
        cls.datos = json.loads(cls.salida.read_text(encoding="utf-8"))

    @classmethod
    def tearDownClass(cls):
        cls.directorio.cleanup()

    def autor(self, identificador):
        return next(a for a in self.datos["autores"] if a["id"] == identificador)

    def obra(self, identificador):
        return next(o for o in self.datos["obras"] if o["id"] == identificador)

    def concepto(self, identificador):
        return next(c for c in self.datos["conceptos"] if c["id"] == identificador)

    def generar_temporal(self, vault, canon=None, salida=None):
        if salida is None:
            salida = Path(self.directorio.name) / "temporal.json"
        comando = [sys.executable, str(GENERADOR), str(vault), "--salida", str(salida)]
        # Sin canon indicado, uno inexistente: los tests no dependen de datos/canon.json.
        comando.extend(["--canon", str(canon or Path(self.directorio.name) / "sin-canon.json")])
        return subprocess.run(comando, cwd=RAIZ, capture_output=True, text=True), salida

    def vault_minimo(self, nombre="Autor.md", propiedades="tipo: autor\n", cuerpo=""):
        raiz = Path(self.directorio.name) / "vault_temporal"
        if raiz.exists():
            shutil.rmtree(raiz)
        for carpeta in ("Autores", "Obras", "Conceptos", "Ramas"):
            (raiz / carpeta).mkdir(parents=True)
        (raiz / "Autores" / nombre).write_text(
            f"---\n{propiedades}---\n{cuerpo}", encoding="utf-8"
        )
        return raiz

    def test_caso_01_tildes_y_puntuacion(self):
        self.assertIn("ignorancia-socratica", {c["id"] for c in self.datos["conceptos"]})
        self.assertIn("techne-vs-inspiracion", {c["id"] for c in self.datos["conceptos"]})
        self.assertEqual(self.concepto("ignorancia-socratica")["nombre"], "Ignorancia socrática")

    def test_caso_02_influencias_de_platon(self):
        self.assertEqual(self.autor("platon")["influencias"], ["socrates", "protagoras", "heraclito"])
        self.assertIn("enlace inexistente a autores: Nadie", self.ejecucion.stderr)

    def test_caso_03_protagoras_es_autor_y_obra(self):
        self.assertIn("protagoras", {a["id"] for a in self.datos["autores"]})
        self.assertIn("protagoras", {o["id"] for o in self.datos["obras"]})
        self.assertIn("protagoras", self.autor("platon")["influencias"])

    def test_caso_04_platon_se_fusiona_con_el_canon(self):
        platon = [a for a in self.datos["autores"] if a["id"] == "platon"]
        self.assertEqual(len(platon), 1)
        self.assertEqual((platon[0]["nacimiento"], platon[0]["muerte"]), (-428, -348))

    def test_caso_05_san_agustin_se_empareja_por_alias(self):
        agustin = [a for a in self.datos["autores"] if a["id"] == "san-agustin"]
        self.assertEqual(len(agustin), 1)
        self.assertEqual(agustin[0]["muerte"], 430)
        self.assertEqual(agustin[0]["vida"], "354 - 430 d.C.")
        self.assertEqual(agustin[0]["escuela"], "Patrística")
        self.assertEqual(agustin[0]["influencias"], ["platon"])

    def test_caso_06_tomas_solo_en_el_canon(self):
        tomas = self.autor("tomas-de-aquino")
        self.assertFalse(tomas["leido"])
        self.assertIsNone(tomas["resumen"])
        self.assertEqual(tomas["obras"], [])
        self.assertEqual(tomas["influencias"], ["san-agustin"])

    def test_caso_07_influencia_desconocida_del_canon(self):
        self.assertEqual(self.autor("protagoras")["influencias"], [])
        self.assertIn("autor-inexistente", self.ejecucion.stderr)

    def test_caso_08_valores_vacios_y_alias_textual(self):
        socrates = self.autor("socrates")
        self.assertIsNone(socrates["escuela"])
        self.assertEqual(socrates["influencias"], [])

    def test_caso_09_resumen_de_platon(self):
        self.assertEqual(
            self.autor("platon")["resumen"],
            "Ateniense de familia aristocrática. Fue discípulo de Sócrates y fundó en Atenas la Academia.",
        )

    def test_caso_10_resumen_de_apologia(self):
        self.assertEqual(
            self.obra("apologia-de-socrates")["resumen"],
            "Defensa de Sócrates ante el tribunal de Atenas. Su única sabiduría es no creer saber lo que no sabe.",
        )

    def test_caso_11_marcador_provisional_sin_aviso(self):
        self.assertIsNone(self.obra("fedon")["resumen"])
        self.assertNotIn("Fedón.md: falta el callout", self.ejecucion.stderr)

    def test_caso_12_protagoras_sin_callout(self):
        protagoras = self.obra("protagoras")
        self.assertIsNone(protagoras["resumen"])
        self.assertIsNone(protagoras["pregunta"])
        self.assertIn("Obras/Protágoras.md: falta el callout En pocas líneas", self.ejecucion.stderr)

    def test_caso_13_obra_huerfana_se_omite(self):
        self.assertNotIn("obra-huerfana", {o["id"] for o in self.datos["obras"]})
        self.assertEqual(self.autor("heraclito")["obras"], [])
        self.assertIn("Obras/Obra huérfana.md: obra sin autor válido", self.ejecucion.stderr)

    def test_caso_14_obras_de_platon_se_ordenan(self):
        self.assertEqual(
            self.autor("platon")["obras"],
            ["apologia-de-socrates", "laques", "protagoras", "fedon"],
        )

    def test_caso_15_fecha_y_fecha_dramatica(self):
        self.assertEqual(self.obra("apologia-de-socrates")["fecha"], -395)
        for obra in self.datos["obras"]:
            if obra["id"] != "apologia-de-socrates":
                self.assertIsNone(obra["fecha"])

    def test_caso_16_obras_de_andreia_y_enlace_roto(self):
        self.assertEqual(self.concepto("andreia")["obras"], ["laques", "protagoras"])
        self.assertIn("enlace inexistente a obras: Menón", self.ejecucion.stderr)

    def test_caso_17_enlace_a_obras_como_texto_y_autor_vacio(self):
        techne = self.concepto("techne-vs-inspiracion")
        self.assertEqual(techne["obras"], ["apologia-de-socrates"])
        self.assertIsNone(techne["autor"])

    def test_caso_18_relacion_inversa_de_conceptos(self):
        self.assertEqual(
            self.obra("laques")["conceptos"],
            ["andreia", "ignorancia-socratica"],
        )

    def test_caso_19_tesis_se_incluye_en_conceptos(self):
        self.assertIn("ignorancia-socratica", {c["id"] for c in self.datos["conceptos"]})

    def test_caso_20_idea_con_dos_parrafos(self):
        self.assertEqual(
            self.concepto("ignorancia-socratica")["idea"],
            "La única sabiduría humana es no creer saber lo que no se sabe. Este segundo párrafo también es parte de la idea.",
        )

    def test_caso_21_notas_invalidas_se_omiten_con_aviso(self):
        for nombre in ("Vacío.md", "Sin propiedades.md", "YAML roto.md"):
            self.assertIn(f"Conceptos/{nombre}:", self.ejecucion.stderr)
        self.assertNotIn("vacio", {c["id"] for c in self.datos["conceptos"]})
        self.assertNotIn("sin-propiedades", {c["id"] for c in self.datos["conceptos"]})
        self.assertNotIn("yaml-roto", {c["id"] for c in self.datos["conceptos"]})

    def test_caso_22_ignora_plantillas_e_inicio(self):
        nombres = {
            elemento.get("nombre", elemento.get("titulo"))
            for coleccion in ("autores", "obras", "conceptos", "ramas")
            for elemento in self.datos[coleccion]
        }
        self.assertNotIn("Plantilla de autor", nombres)
        self.assertNotIn("Inicio", nombres)

    def test_caso_23_no_publica_contenido_del_argumento(self):
        self.assertNotIn("no se publica", json.dumps(self.datos, ensure_ascii=False).lower())

    def test_caso_24_nombre_nfd_se_normaliza(self):
        nombre_nfc = "Aporía"
        nombre_nfd = unicodedata.normalize("NFD", nombre_nfc)
        vault = self.vault_minimo()
        (vault / "Autores" / "Autor.md").unlink()
        (vault / "Conceptos" / f"{nombre_nfd}.md").write_text(
            "---\ntipo: concepto\n---\n## Idea\nUna idea.\n", encoding="utf-8"
        )
        resultado, salida = self.generar_temporal(vault)
        self.assertEqual(resultado.returncode, 0, resultado.stderr)
        generado = json.loads(salida.read_text(encoding="utf-8"))
        self.assertEqual(generado["conceptos"][0]["id"], "aporia")
        self.assertEqual(generado["conceptos"][0]["nombre"], nombre_nfc)

    def test_caso_25_ids_duplicados_no_tocan_salida(self):
        vault = self.vault_minimo()
        (vault / "Autores" / "Autor.md").unlink()
        (vault / "Conceptos" / "Aporía.md").write_text(
            "---\ntipo: concepto\n---\n## Idea\nIdea.\n", encoding="utf-8"
        )
        (vault / "Conceptos" / "Aporia-.md").write_text(
            "---\ntipo: concepto\n---\n## Idea\nIdea.\n", encoding="utf-8"
        )
        salida = Path(self.directorio.name) / "sin-cambios.json"
        salida.write_text("conservar\n", encoding="utf-8")
        resultado, _ = self.generar_temporal(vault, salida=salida)
        self.assertEqual(resultado.returncode, 1)
        self.assertIn("ids duplicados", resultado.stderr)
        self.assertEqual(salida.read_text(encoding="utf-8"), "conservar\n")

    def test_caso_26_falta_carpeta_obras(self):
        vault = self.vault_minimo()
        shutil.rmtree(vault / "Obras")
        salida = Path(self.directorio.name) / "sin-cambios.json"
        salida.write_text("conservar\n", encoding="utf-8")
        resultado, _ = self.generar_temporal(vault, salida=salida)
        self.assertEqual(resultado.returncode, 1)
        self.assertIn("falta la carpeta obligatoria: Obras/", resultado.stderr)
        self.assertEqual(salida.read_text(encoding="utf-8"), "conservar\n")

    def test_caso_27_fecha_no_interpretable_se_ignora(self):
        vault = self.vault_minimo("Autor.md", "tipo: autor\nnacimiento: c. 428\n")
        resultado, salida = self.generar_temporal(vault)
        self.assertEqual(resultado.returncode, 0, resultado.stderr)
        generado = json.loads(salida.read_text(encoding="utf-8"))
        self.assertIsNone(generado["autores"][0]["nacimiento"])
        self.assertIn("Autores/Autor.md: la propiedad nacimiento debe ser un entero", resultado.stderr)

    def test_canon_inexistente_avisa_y_continua_vacio(self):
        vault = self.vault_minimo()
        resultado, salida = self.generar_temporal(vault, canon=Path(self.directorio.name) / "no-existe.json")
        self.assertEqual(resultado.returncode, 0, resultado.stderr)
        self.assertIn("no existe el canon; se continúa vacío", resultado.stderr)
        self.assertEqual(json.loads(salida.read_text(encoding="utf-8"))["autores"][0]["id"], "autor")

    def test_canon_json_invalido_no_toca_salida(self):
        vault = self.vault_minimo()
        canon = Path(self.directorio.name) / "canon-invalido.json"
        canon.write_text("{", encoding="utf-8")
        salida = Path(self.directorio.name) / "salida-invalida.json"
        salida.write_text("conservar\n", encoding="utf-8")
        resultado, _ = self.generar_temporal(vault, canon=canon, salida=salida)
        self.assertEqual(resultado.returncode, 1)
        self.assertIn("canon no válido", resultado.stderr)
        self.assertEqual(salida.read_text(encoding="utf-8"), "conservar\n")

    def test_vault_inexistente_no_toca_salida(self):
        vault = Path(self.directorio.name) / "vault-no-existe"
        salida = Path(self.directorio.name) / "salida-vault.json"
        salida.write_text("conservar\n", encoding="utf-8")
        resultado, _ = self.generar_temporal(vault, salida=salida)
        self.assertEqual(resultado.returncode, 1)
        self.assertIn("el vault no existe", resultado.stderr)
        self.assertEqual(salida.read_text(encoding="utf-8"), "conservar\n")

    def test_texto_con_cursiva_en_los_extremos_no_es_marcador(self):
        vault = self.vault_minimo(cuerpo="## Quién es\n\n*Kalón* no equivale a *bello*\n")
        resultado, salida = self.generar_temporal(vault, CANON)
        self.assertEqual(resultado.returncode, 0, resultado.stderr)
        datos = json.loads(salida.read_text(encoding="utf-8"))
        autor = next(a for a in datos["autores"] if a["id"] == "autor")
        self.assertEqual(autor["resumen"], "Kalón no equivale a bello")

    def test_el_nombre_de_una_nota_manda_sobre_el_alias_de_otra(self):
        vault = self.vault_minimo("Ana.md", "tipo: autor\naliases: [Zenón]\n")
        (vault / "Autores" / "Zenón.md").write_text(
            "---\ntipo: autor\n---\n", encoding="utf-8"
        )
        (vault / "Autores" / "Luis.md").write_text(
            '---\ntipo: autor\ninfluencias: ["[[Zenón]]"]\n---\n', encoding="utf-8"
        )
        resultado, salida = self.generar_temporal(vault, CANON)
        self.assertEqual(resultado.returncode, 0, resultado.stderr)
        datos = json.loads(salida.read_text(encoding="utf-8"))
        luis = next(a for a in datos["autores"] if a["id"] == "luis")
        self.assertEqual(luis["influencias"], ["zenon"])

    def test_avisos_son_de_una_linea(self):
        self.assertTrue(all(linea.startswith("AVISO ") for linea in self.ejecucion.stderr.splitlines()))

    def test_salida_json_es_determinista(self):
        segunda = Path(self.directorio.name) / "segunda.json"
        comando = self.comando.copy()
        comando[comando.index(str(self.salida))] = str(segunda)
        resultado = subprocess.run(comando, cwd=RAIZ, capture_output=True, check=False)
        self.assertEqual(resultado.returncode, 0, resultado.stderr.decode())
        self.assertEqual(self.salida.read_bytes(), segunda.read_bytes())

    def test_todos_los_campos_de_salida_estan_presentes(self):
        self.assertEqual(set(self.datos), {"generado", "autores", "obras", "conceptos", "ramas"})
        for autor in self.datos["autores"]:
            self.assertEqual(
                set(autor),
                {"id", "nombre", "nacimiento", "muerte", "vida", "epoca", "escuela",
                 "leido", "resumen", "influencias", "obras"},
            )
        for obra in self.datos["obras"]:
            self.assertEqual(
                set(obra),
                {"id", "titulo", "autor", "periodo", "orden", "fecha", "estado",
                 "pregunta", "resumen", "conceptos"},
            )
        for concepto in self.datos["conceptos"]:
            self.assertEqual(
                set(concepto),
                {"id", "nombre", "aliases", "autor", "obras", "ramas", "idea"},
            )

    def test_salida_tiene_orden_y_referencias_validas(self):
        self.assertEqual(self.datos["generado"], "2026-12-19")
        autores = {a["id"]: a for a in self.datos["autores"]}
        obras = {o["id"]: o for o in self.datos["obras"]}
        conceptos = {c["id"]: c for c in self.datos["conceptos"]}
        ramas = {r["id"] for r in self.datos["ramas"]}
        for autor in self.datos["autores"]:
            self.assertTrue(all(i in autores for i in autor["influencias"]))
            self.assertTrue(all(i in obras for i in autor["obras"]))
        for obra in self.datos["obras"]:
            self.assertIn(obra["autor"], autores)
            self.assertTrue(all(i in conceptos for i in obra["conceptos"]))
        for concepto in self.datos["conceptos"]:
            self.assertTrue(concepto["autor"] is None or concepto["autor"] in autores)
            self.assertTrue(all(i in obras for i in concepto["obras"]))
            self.assertTrue(all(i in ramas for i in concepto["ramas"]))


if __name__ == "__main__":
    unittest.main()
