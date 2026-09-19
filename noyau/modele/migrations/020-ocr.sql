-- OCR-1 — ce qu'une machine a cru lire, et la marque qui le dit.
--
-- « Ce qui revient est un `text_raw` marqué à vérifier », et c'est la décision qui tient
-- l'invariant 1 debout plutôt que de le contourner. Un texte océrisé n'est pas fidèle à la
-- source : il est fidèle à ce qu'une machine a cru lire. L'appeler `text_raw` sans rien
-- dire ferait entrer dans la base, sous le nom du texte exact, quelque chose qui ne l'est
-- pas — et une confusion de caractères deviendrait une citation fausse que rien ne
-- distingue d'une citation juste.
--
-- UNE TABLE À CÔTÉ, et non des colonnes sur `text_version`. Trois raisons, dans l'ordre
-- où elles pèsent :
--
--   · la présence de la ligne EST la provenance. Une version qui n'a pas de ligne ici
--     n'est pas océrisée, et il n'y a pas d'état intermédiaire à tenir ;
--   · l'écrasante majorité des versions n'est pas océrisée. Cinq colonnes nulles sur
--     chaque ligne de la table centrale pour servir une minorité, c'est le contraire du
--     rangement ;
--   · la cascade fait le ménage toute seule, et dans le seul sens qui a du sens.
--
-- CE QUI N'EST PAS FAIT, ET POURQUOI. `text_version.origin` connaît « manual »,
-- « zotero_annotation » et « file_import », et devrait connaître « ocr ». Mais c'est un
-- CHECK, que SQLite ne sait pas modifier : il faudrait reconstruire `text_version`, et
-- vingt-trois clés, index et déclencheurs pendent d'elle. Le prix est sans rapport avec le
-- gain — `origin` n'est aujourd'hui lu nulle part dans le code, et la présence d'une ligne
-- ici répond mieux à la même question. La reprise reste ouverte dans la fiche plutôt que
-- tue ici : le jour où `text_version` se reconstruira pour une autre raison, « ocr » entre
-- avec.
CREATE TABLE ocr_reading (
  version_id      TEXT PRIMARY KEY REFERENCES text_version(id) ON DELETE CASCADE,

  -- Le moteur et sa version, et ils sont OBLIGATOIRES. Sans l'image, une océrisation ne
  -- se refait pas ; le seul recours, le jour où un moteur se révèle confondre deux
  -- caractères du grec polytonique, est de RETROUVER les citations qu'il a produites pour
  -- les rouvrir. Sans son nom, on n'a même pas la liste.
  engine          TEXT NOT NULL,
  engine_version  TEXT NOT NULL,
  -- La langue DEMANDÉE au moteur, qui n'est pas forcément celle de la version : on
  -- découvre parfois en relisant qu'on s'était trompé, et c'est une explication de plus
  -- quand le texte est mauvais.
  language        TEXT NOT NULL,
  -- Entre 0 et 1, et bornée par la base : deux moteurs qui rendent l'un 0,87 et l'autre
  -- 87 se mélangeraient sans que rien ne le dise, et « confiance basse » cesserait de
  -- vouloir dire quelque chose. Nulle quand le moteur n'en rend pas — beaucoup n'en
  -- rendent aucune, et zéro ne serait pas la même chose.
  confidence      REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),

  read_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

  -- LA MARQUE. `reviewed_at IS NULL` veut dire « à vérifier ». Pas de colonne booléenne :
  -- la date répond à « quand », que « oui » ne sait pas dire, et l'absence répond à la
  -- question posée sans qu'on ait à tenir deux colonnes d'accord.
  reviewed_at     TEXT,
  -- COMMENT elle s'est levée, et c'est ce que l'arbitrage du 19 septembre a tranché :
  --   · `corrected` — le texte a été touché. On ne corrige pas un texte qu'on n'a pas lu,
  --     donc corriger relit. Posé par le déclencheur ci-dessous, sans qu'aucun chemin
  --     d'écriture ait à y penser.
  --   · `accepted` — accepté tel quel, par un geste qui le dit. Sans ce second chemin,
  --     un texte parfaitement océrisé garderait sa marque pour toujours, et la marque
  --     finirait par ne plus rien vouloir dire — tout marqué, donc rien marqué.
  -- Les deux ne se valent pas à la relecture : « accepté sans y toucher » est ce qu'on
  -- rouvrira en premier le jour où un moteur se révèle suspect.
  review_kind     TEXT CHECK (review_kind IN ('corrected', 'accepted')),
  CHECK ((reviewed_at IS NULL) = (review_kind IS NULL))
) STRICT;

-- « Retrouver les citations qu'un moteur suspect a produites » est LE geste que le cadrage
-- garde possible après avoir renoncé à l'image. Il mérite son index.
CREATE INDEX ocr_reading_moteur ON ocr_reading(engine, engine_version);

-- Et « les moins sûres d'abord », qui est l'autre moitié de la décision sur la confiance :
-- aucun seuil dans le code, mais de quoi trier ce qui reste à relire.
CREATE INDEX ocr_reading_a_verifier ON ocr_reading(confidence) WHERE reviewed_at IS NULL;

-- CORRIGER RELIT, et c'est la base qui le pose — pas la commande `corriger`.
--
-- La distinction n'est pas théorique, et elle a déjà servi une fois ce mois-ci : `corriger`
-- est le seul chemin d'écriture d'aujourd'hui, pas forcément celui de demain, et un import
-- qui écrirait `text_raw` sans passer par lui laisserait la marque en place sur un texte
-- qu'un humain a réécrit. Ici, aucun chemin n'y échappe.
--
-- `WHERE reviewed_at IS NULL` : une relecture déjà faite ne se réécrit pas. La date de la
-- PREMIÈRE relecture est la vraie, et « accepté tel quel » ne devient pas « corrigé »
-- parce qu'on a retouché une virgule six mois plus tard.
CREATE TRIGGER ocr_corriger_relit AFTER UPDATE OF text_raw ON text_version FOR EACH ROW
WHEN OLD.text_raw IS NOT NEW.text_raw
BEGIN
  UPDATE ocr_reading
     SET reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), review_kind = 'corrected'
   WHERE version_id = NEW.id AND reviewed_at IS NULL;
END;
