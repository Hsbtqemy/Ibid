-- ZOT-2 — ce que Zotero dit d'une annotation.
--
-- Une table à part, sur le modèle du cache d'items : nous gardons ce que Zotero nous
-- a dit, sans prétendre que c'est à nous. La forme du geste, sa couleur, sa position
-- dans la page et son rang de lecture ne sont pas des données du domaine — ce sont des
-- observations sur la façon dont quelqu'un a lu.
--
-- Pourquoi les garder plutôt que les consommer et les jeter :
--
--   · La FORME dit de qui sont les mots — auteur ou lecteur. C'est le fondement de la
--     règle d'import, et si cette règle se révélait fausse pour un type, il faut
--     pouvoir retrouver les lignes concernées. Une règle irréparable est une règle
--     qu'on ne peut plus corriger.
--   · La COULEUR est une taxonomie personnelle. Elle deviendra un tag quand MOD-2
--     existera ; en attendant, la jeter obligerait à tout réimporter.
--   · La POSITION porte la page et les coordonnées : c'est la matière première de la
--     lecture de la référence en marge, donc de MOD-3.
--   · L'ORDRE est le rang de lecture dans le document, déjà calculé par Zotero. Le
--     recalculer serait refaire ce qui est donné.
CREATE TABLE zotero_annotation (
  version_id    TEXT PRIMARY KEY REFERENCES text_version(id) ON DELETE CASCADE,
  -- Telle que Zotero la nomme, sans traduction ni normalisation : c'est une donnée
  -- observée, et une valeur inconnue doit pouvoir s'y ranger.
  forme         TEXT NOT NULL,
  -- De qui sont les mots. Déduit de la forme, et conservé parce que la déduction peut
  -- changer : « à confirmer » est un état, pas un défaut.
  provenance    TEXT NOT NULL CHECK (provenance IN ('auteur', 'lecteur', 'inconnue')),
  couleur       TEXT,
  position_json TEXT,
  ordre         TEXT,
  imported_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX zotero_annotation_forme      ON zotero_annotation(forme);
CREATE INDEX zotero_annotation_couleur    ON zotero_annotation(couleur);
CREATE INDEX zotero_annotation_provenance ON zotero_annotation(provenance);
