"""Tesseract, avec les modèles « best » rangés à côté de ce fichier."""

import csv
import io
import os
import shutil
import subprocess
from pathlib import Path

from panne import Panne

MODELES = Path(__file__).resolve().parent / "tessdata"
SOURCE = "https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/4.1.0"


class Tesseract:
    def __init__(self, modeles):
        self._programme = shutil.which("tesseract")
        if not self._programme:
            raise Panne("Tesseract n'est pas installé, ou n'est pas dans le chemin.\n"
                        "Sur un Mac : brew install tesseract")
        manquants = [m for m in modeles.split("+") if not (MODELES / f"{m}.traineddata").is_file()]
        if manquants:
            raise Panne(f"il manque à Tesseract le modèle de cette langue : {', '.join(manquants)}.\n"
                        "Le télécharger, depuis le dossier d'Ibid :\n" + "\n".join(
                            f"  curl -fL --create-dirs -o outils/ocr/moteurs/tessdata/{m}.traineddata "
                            f"{SOURCE}/{m}.traineddata" for m in manquants))
        self._modeles = modeles
        # « tesseract 5.5.1 » ; certaines constructions écrivent « tesseract v5… ».
        annonce = subprocess.run([self._programme, "--version"], capture_output=True,
                                 encoding="utf-8", errors="replace")
        dit = (annonce.stdout or annonce.stderr).split()
        if len(dit) < 2:
            raise Panne("Tesseract ne dit pas sa version : l'installation est abîmée.")
        # Les modèles font partie de l'identité : le même programme avec un autre modèle
        # ne rend pas le même texte.
        self.version = f"{dit[1].lstrip('v')} ({modeles}, tessdata_best 4.1.0)"

    def lire(self, image):
        # L'image passe par l'entrée standard : aucune copie de la page sur le disque.
        png = io.BytesIO()
        image.save(png, "PNG", compress_level=1)
        fini = subprocess.run(
            [self._programme, "stdin", "stdout", "--tessdata-dir", str(MODELES),
             "-l", self._modeles, "--psm", "3", "-c", "tessedit_create_tsv=1"],
            # Un seul fil : aussi rapide sur une page, et plusieurs lectures ne s'étranglent pas.
            input=png.getvalue(), capture_output=True, env={**os.environ, "OMP_THREAD_LIMIT": "1"})
        if fini.returncode:
            raise RuntimeError(fini.stderr.decode("utf-8", "replace").strip()
                               or f"Tesseract s'est arrêté (code {fini.returncode})")
        texte = fini.stdout.decode("utf-8")
        if self._modeles.startswith(("ell", "grc")):
            # Le modèle grec écrit parfois le signe « micro », qui a la même forme, au lieu
            # de la lettre mu.
            texte = texte.replace("\u00b5", "\u03bc")
        return lignes_du_tableau(texte)


def lignes_du_tableau(tsv):
    """Le tableau de Tesseract, un mot par rangée, rendu en lignes et en une confiance
    de 0 à 1. Tesseract compte de 0 à 100."""
    lignes, confiances = {}, []
    for mot in csv.DictReader(io.StringIO(tsv), delimiter="\t", quoting=csv.QUOTE_NONE):
        if mot["level"] != "5" or not (mot["text"] or "").strip():
            continue
        place = (int(mot["block_num"]), int(mot["par_num"]), int(mot["line_num"]))
        lignes.setdefault(place, []).append(mot["text"])
        confiances.append(float(mot["conf"]) / 100)
    if not confiances:
        return [], None
    return [" ".join(mots) for mots in lignes.values()], sum(confiances) / len(confiances)
