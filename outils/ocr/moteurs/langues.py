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
    "sr-Latn",  # le serbe s'écrit dans deux alphabets
)

# Celles dont RapidOCR perd des lettres, sans prévenir : elles manquent à sa liste, ou il
# les rend par une voisine (« ť » lu « t », « ı » lu « i »).
TESSERACT = {
    "sk": "slk", "tr": "tur", "lt": "lit", "is": "isl", "eo": "epo",
    "ru": "rus", "uk": "ukr", "be": "bel", "bg": "bul", "mk": "mkd", "sr": "srp",
    "el": "ell", "cy": "cym", "vi": "vie",
    "ar": "ara", "fa": "fas", "ur": "urd", "he": "heb",
    "hi": "hin", "bn": "ben", "ka": "kat",
    # L'allemand gothique (Fraktur). RapidOCR y prend un s long sur trois pour un « f ».
    "de-Latf": "frk+script/Fraktur",
    # Le latin avec le grec : les éditions savantes mêlent les deux.
    "grc": "grc+lat",
}


def moteur_pour(etiquette):
    """Rend ("rapidocr", None) ou ("tesseract", modèles).

    L'écriture compte quand la table la nomme : « de-Latf » a sa ligne, « de-AT » suit « de ».
    """
    base, *reste = etiquette.strip().lower().split("-")
    ecriture = next((m for m in reste if len(m) == 4 and m.isalpha()), None)
    for cherchee in (f"{base}-{ecriture}", base):
        for langue in RAPIDOCR:
            if langue.lower() == cherchee:
                return "rapidocr", None
        for langue, modeles in TESSERACT.items():
            if langue.lower() == cherchee:
                return "tesseract", modeles
    raise Panne(f"aucun moteur n'est réglé pour la langue « {etiquette} » : "
                "l'ajouter dans outils/ocr/moteurs/langues.py et ibid-ocr.json")
