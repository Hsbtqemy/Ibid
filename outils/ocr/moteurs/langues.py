"""Quelle langue va à quel moteur.

POUR AJOUTER UNE LANGUE : une ligne ici, et la même étiquette dans `ibid-ocr.json`.
Un essai vérifie que les deux disent la même chose.

Les étiquettes sont celles d'Ibid, en BCP 47. À droite, le ou les modèles que Tesseract
charge, dans SES codes ; RapidOCR n'a qu'un modèle pour toutes ses langues.
"""

from panne import Panne

# Un moteur n'écrit que les caractères de sa liste. Ces langues-ci ont tout leur alphabet
# dans celle du modèle livré avec RapidOCR (vérifié contre CLDR 49). C'est une condition
# nécessaire, pas une mesure de qualité : LISEZMOI.md dit ce qui a été mesuré.
RAPIDOCR = (
    "fr", "en", "de", "es", "it", "pt", "nl", "ca", "gl", "eu", "oc", "br", "ga",
    "ro", "pl", "cs", "sl", "hr", "hu", "sq", "mt",
    "da", "sv", "nb", "nn", "no", "fi", "et", "lv",
    "af", "id", "ms", "sw", "zh", "ja",
    "la",
)

# Celles dont RapidOCR perd des lettres, sans prévenir : elles manquent à sa liste, ou il
# les rend par une voisine (« ť » lu « t », « ı » lu « i »).
TESSERACT = {
    "sk": "slk", "tr": "tur", "lt": "lit", "is": "isl", "eo": "epo",
    "ru": "rus", "uk": "ukr", "be": "bel", "bg": "bul", "mk": "mkd", "sr": "srp",
    "el": "ell", "cy": "cym", "vi": "vie",
    "ar": "ara", "fa": "fas", "ur": "urd", "he": "heb",
    "hi": "hin", "bn": "ben", "ka": "kat",
    # Le latin avec le grec : les éditions savantes mêlent les deux.
    "grc": "grc+lat",
}


def moteur_pour(etiquette):
    """Rend ("rapidocr", None) ou ("tesseract", modèles)."""
    morceaux = etiquette.strip().lower().split("-")
    base = morceaux[0]
    if base == "sr" and "latn" in morceaux:
        return "rapidocr", None  # le serbe s'écrit dans deux alphabets
    if base in RAPIDOCR:
        return "rapidocr", None
    if base in TESSERACT:
        return "tesseract", TESSERACT[base]
    raise Panne(f"aucun moteur n'est réglé pour la langue « {etiquette} » : "
                "l'ajouter dans outils/ocr/moteurs/langues.py et ibid-ocr.json")
