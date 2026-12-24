"""RapidOCR, avec les réglages mesurés sur des livres : voir LISEZMOI.md."""

from importlib.metadata import version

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
        return list(rendu.txts), sum(rendu.scores) / len(rendu.scores)
