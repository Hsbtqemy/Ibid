"""RapidOCR, avec les réglages mesurés sur des livres : voir LISEZMOI.md."""

from importlib.metadata import version
from statistics import median

from panne import Panne


class RapidOcr:
    def __init__(self, _modele=None):
        try:
            from rapidocr import RapidOCR
        except ImportError as e:
            raise Panne(f"RapidOCR ne se charge pas ({e}).\n"
                        "L'installer : .venv-ocr/bin/pip install -r outils/ocr/moteurs/requirements.txt")
        self.version = version("rapidocr")
        self._lire = RapidOCR(params={
            "Global.log_level": "error",
            "Global.use_cls": False,
            "Det.limit_type": "max",
            "Det.limit_side_len": 1536,
        })

    def lire(self, image):
        import numpy as np

        # RapidOCR attend l'ordre des couleurs d'OpenCV, bleu d'abord.
        rendu = self._lire(np.asarray(image)[:, :, ::-1])
        if not rendu.txts:
            return [], None
        boites = [(min(x), min(y), max(x), max(y))
                  for x, y in (zip(*coins) for coins in rendu.boxes.tolist())]
        lignes = [rendu.txts[i] for i in ordre_de_lecture(boites)]
        return lignes, sum(rendu.scores) / len(rendu.scores)


def ordre_de_lecture(boites):
    """Le rang des lignes dans l'ordre où elles se lisent, deux colonnes comprises.

    RapidOCR rend les lignes de haut en bas : sur deux colonnes, il alterne la gauche et la
    droite. La gouttière se reconnaît aux lignes qui se font face. Une ligne qui la
    traverse — un titre, un paragraphe pleine largeur — ferme les colonnes au-dessus
    d'elle. Sur une seule colonne presque toutes la traversent, et l'ordre ne bouge pas.

    Une boîte est (gauche, haut, droite, bas).
    """
    rang = sorted(range(len(boites)), key=lambda i: boites[i][1] + boites[i][3])
    if not rang:
        return []
    # Plus étroit, ce serait un numéro de page ou de vers, à garder au bout de sa ligne.
    large = (max(b[2] for b in boites) - min(b[0] for b in boites)) / 12
    milieux = []
    for n, i in enumerate(rang):
        for j in rang[n + 1:]:
            a, b = sorted((boites[i], boites[j]))
            haut = min(a[3] - a[1], b[3] - b[1])
            if boites[j][1] >= boites[i][3]:
                break
            en_face = min(a[3], b[3]) - max(a[1], b[1]) > haut / 2 and a[2] <= b[0] + haut
            if en_face and min(a[2] - a[0], b[2] - b[0]) > large:
                milieux.append((a[2] + b[0]) / 2)
    if len(milieux) < 4:
        return list(range(len(boites)))  # l'ordre de RapidOCR
    gouttiere = median(milieux)
    ordre, gauche, droite = [], [], []
    for i in rang:
        g, h, d, b = boites[i]
        marge = (b - h) / 2
        if d <= gouttiere + marge:
            gauche.append(i)
        elif g >= gouttiere - marge:
            droite.append(i)
        else:
            ordre += [*gauche, *droite, i]
            gauche, droite = [], []
    return ordre + gauche + droite
