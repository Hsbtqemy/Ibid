-- MOD — les dossiers : un corpus, emboîtable, qui contient des passages.
--
-- Schéma validé par Hugo le 14 décembre (`docs/2026-12-14-ecrans.md`, §2). Trois
-- contenants, trois rôles, et l'écran ne doit jamais les confondre :
--
--   la BASE      un fichier, qui contient tout ;
--   le DOSSIER   des PASSAGES, rangés comme dans une bibliothèque ;
--   le TRAVAIL   (`collection`) des USAGES, avec ce qu'ils servent à établir.
--
-- Le dossier contient des passages, pas des versions : l'original et sa traduction sont
-- la même citation (invariant 2), et les ranger chacun de leur côté ferait deux lignes
-- pour une. Un passage peut être dans plusieurs dossiers — « Moralistes » et « Corpus du
-- chapitre II » ne s'excluent pas —, et les dossiers s'emboîtent.
CREATE TABLE folder (
  id          TEXT PRIMARY KEY,
  -- RESTRICT : un dossier qui en porte d'autres ne se supprime pas d'un geste. Effacer
  -- une branche entière sur un clic n'est pas une suppression, c'est un accident — la
  -- règle du thésaurus, ici aussi.
  parent_id   TEXT REFERENCES folder(id) ON DELETE RESTRICT,
  label       TEXT NOT NULL,
  -- Forme à trier, pas clé de collation : voir `concept`. L'ordre se fait dans le noyau.
  sort_label  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (parent_id, label),
  CHECK (parent_id IS NULL OR parent_id <> id)
) STRICT;

-- LE PIÈGE DU NULL. Dans une contrainte UNIQUE, SQLite tient deux NULL pour distincts :
-- `UNIQUE (parent_id, label)` laisse donc passer deux dossiers « Platon » à la racine, et
-- seulement là. Deux dossiers que rien ne distingue, c'est la faute que la contrainte
-- était faite pour empêcher ; cet index la ferme au seul étage où elle restait ouverte.
CREATE UNIQUE INDEX folder_racine ON folder(label) WHERE parent_id IS NULL;
CREATE INDEX folder_parent ON folder(parent_id);

CREATE TRIGGER folder_touche AFTER UPDATE ON folder FOR EACH ROW
WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE folder SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

-- CASCADE des deux côtés, et c'est le bon sens dans les deux cas. Supprimer un dossier
-- ne supprime AUCUNE citation : seule l'appartenance part. Supprimer une citation la
-- retire des dossiers où elle était, qui n'ont rien à garder d'elle.
CREATE TABLE folder_passage (
  folder_id   TEXT NOT NULL REFERENCES folder(id) ON DELETE CASCADE,
  passage_id  TEXT NOT NULL REFERENCES passage(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (folder_id, passage_id)
) STRICT;

-- La clé primaire sert « ce que contient ce dossier » ; cet index sert l'autre question,
-- « dans quels dossiers est cette citation », et « Non classées », qui la pose pour tous.
CREATE INDEX folder_passage_passage ON folder_passage(passage_id);
