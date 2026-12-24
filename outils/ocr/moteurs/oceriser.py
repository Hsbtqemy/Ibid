"""OCR-1 — l'exécutant qui branche RapidOCR et Tesseract sur Ibid.

Le noyau l'invoque avec le chemin d'un travail, et lit le résultat à l'endroit que ce
travail nomme : voir `outils/ocr/contrat.ts`. Un seul exécutant se donne au lancement,
donc c'est lui qui choisit le moteur, d'après la langue demandée et la table `langues.py`.

Le moteur qui a vraiment lu est celui que le résultat nomme : c'est ce nom qui
s'enregistre à côté du texte, et jamais celui de l'aiguilleur.
"""

import json
import sys

from langues import moteur_pour
from panne import Panne

FORMAT = 1


def ouvrir(chemin):
    """L'image telle qu'on la regarde : redressée, et sans transparence.

    Un téléphone enregistre souvent la photo couchée, avec une note qui dit de la tourner.
    Ni RapidOCR ni Tesseract ne lisent cette note.
    """
    from PIL import Image, ImageOps, UnidentifiedImageError

    try:
        from pillow_heif import register_heif_opener
        register_heif_opener()
    except ImportError:
        pass  # seules les photos HEIC en ont besoin
    try:
        brute = Image.open(chemin)
    except UnidentifiedImageError:
        raise ValueError("ce fichier n'est pas une image lisible, ou il est abîmé")
    with brute:
        image = ImageOps.exif_transpose(brute)
        if image.has_transparency_data:
            image = image.convert("RGBA")
            fond = Image.new("RGBA", image.size, "white")
            fond.alpha_composite(image)
            image = fond
        return image.convert("RGB")


def lire_page(moteur, page):
    try:
        lignes, confiance = moteur.lire(ouvrir(page["image"]))
    except Exception as e:
        return {"id": page["id"], "echec": str(e) or type(e).__name__}
    if not any(ligne.strip() for ligne in lignes):
        return {"id": page["id"], "echec": "le moteur n'a rien lu sur cette page"}
    rendue = {"id": page["id"], "texte": "\n".join(lignes)}
    if confiance is not None:
        rendue["confiance"] = round(min(1.0, max(0.0, confiance)), 3)
    return rendue


def main(chemin):
    with open(chemin, encoding="utf-8") as f:
        travail = json.load(f)
    if travail.get("format") != FORMAT:
        raise Panne(f"travail au format {travail.get('format')}, cet exécutant lit le format {FORMAT}")
    nom, modele = moteur_pour(travail["langue"])
    if nom == "rapidocr":
        from moteur_rapidocr import RapidOcr as Moteur
    else:
        from moteur_tesseract import Tesseract as Moteur
    moteur = Moteur(modele)
    resultat = {
        "format": FORMAT,
        "moteur": {"nom": nom, "version": moteur.version},
        "pages": [lire_page(moteur, page) for page in travail["pages"]],
    }
    with open(travail["resultat"], "w", encoding="utf-8") as f:
        json.dump(resultat, f, ensure_ascii=False)


if __name__ == "__main__":
    # Ibid lit les pannes en UTF-8, quel que soit l'encodage du terminal.
    sys.stderr.reconfigure(encoding="utf-8")
    if len(sys.argv) != 2:
        sys.exit("usage : oceriser.py TRAVAIL.json — c'est Ibid qui l'appelle, voir LISEZMOI.md")
    try:
        main(sys.argv[1])
    except Panne as e:
        sys.exit(str(e))
