-- ZOT-2 — le registre des annotations écartées porte lui aussi sa bibliothèque.
--
-- Même défaut que celui de la migration 013, à un endroit qu'on n'avait pas regardé : la
-- clé d'une annotation n'est unique QUE dans sa bibliothèque, et ce registre l'identifiait
-- par la clé seule.
--
-- Il se manifestait au pire moment. Réparer un numéro de bibliothèque fautif avec
-- `oublier --avec-citations` supprime ses citations, donc ÉCARTE leurs annotations — pour
-- que l'import suivant ne les ramène pas. Or les mêmes clés désignent aussi les
-- annotations de la BONNE bibliothèque : on réparait une chose et on en cassait une
-- autre, en silence. L'import suivant comptait les bonnes annotations parmi les écartées
-- et cessait de rafraîchir des citations parfaitement valables.
--
-- SQLite ne sait pas changer une clé primaire par `ALTER` : on refait la table et on
-- recopie. La portée se retrouve par la citation qui a été supprimée… sauf qu'elle l'a
-- été, justement. On prend donc ce qu'on peut : la portée de la version qui porte encore
-- cette clé, s'il en reste une, et la chaîne vide sinon.
--
-- Une portée vide reste ACCEPTÉE à la lecture, comme en 013 : les décisions déjà prises
-- valaient pour la seule bibliothèque connue à l'époque, et rien ne justifie de les
-- perdre. Elles cessent d'être ambiguës dès qu'on les reprend.
CREATE TABLE zotero_annotation_ecartee_neuve (
  -- La portée dans laquelle la clé est unique : la bibliothèque Zotero.
  origin_scope TEXT NOT NULL DEFAULT '',
  origin_key   TEXT NOT NULL,
  raison       TEXT,
  ecartee_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (origin_scope, origin_key)
) STRICT;

INSERT INTO zotero_annotation_ecartee_neuve (origin_scope, origin_key, raison, ecartee_at)
SELECT COALESCE((SELECT v.origin_scope FROM text_version v
                  WHERE v.origin = 'zotero_annotation' AND v.origin_key = e.origin_key
                  LIMIT 1), ''),
       e.origin_key, e.raison, e.ecartee_at
  FROM zotero_annotation_ecartee e;

DROP TABLE zotero_annotation_ecartee;
ALTER TABLE zotero_annotation_ecartee_neuve RENAME TO zotero_annotation_ecartee;

CREATE INDEX zotero_annotation_ecartee_cle ON zotero_annotation_ecartee(origin_key);
