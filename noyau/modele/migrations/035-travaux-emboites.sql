-- ibid: reconstruit
--
-- CON-1 — les travaux s'emboîtent : une thèse porte ses chapitres.
--
-- Tranché par Hugo le 16 décembre, parmi trois formes (travaux emboîtables, un « projet »
-- au-dessus, rester à plat) : la forme des dossiers, déjà connue à l'écran. Un travail
-- peut en contenir d'autres, et garde ses propres usages — une thèse tient les citations
-- qu'aucun chapitre n'a encore prises.
--
-- LE NOM N'EST PLUS UNIQUE DANS TOUTE LA BASE, mais entre frères : deux thèses ont
-- chacune leur « Chapitre I ». SQLite ne sait pas retirer une contrainte UNIQUE ; la
-- table se reconstruit, clés étrangères suspendues (la marque en tête, voir `migrer.ts`) :
-- sans quoi le DROP détacherait tous les usages et effacerait les relectures.
--
-- LE RANG ENTRE FRÈRES. Des chapitres ne s'ordonnent pas par leur nom : « Chapitre IX »
-- passe avant « Chapitre V » dans tout ordre alphabétique, et l'export d'une thèse suit
-- l'ordre de ses chapitres. NULL : jamais déplacé, rangé après les autres, par la forme à
-- trier — la règle des usages d'un travail (migration 031).
CREATE TABLE collection_neuve (
  id          TEXT PRIMARY KEY,
  -- RESTRICT, comme les dossiers : une thèse qui porte des chapitres ne se supprime pas
  -- d'un geste. Effacer une branche sur un clic n'est pas une suppression, c'est un
  -- accident.
  parent_id   TEXT REFERENCES collection_neuve(id) ON DELETE RESTRICT,
  label       TEXT NOT NULL,
  -- Forme à trier, pas clé de collation : voir `concept`. L'ordre se fait dans le noyau.
  sort_label  TEXT NOT NULL,
  sibling_rank INTEGER CHECK (sibling_rank IS NULL OR sibling_rank >= 0),
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (parent_id, label),
  CHECK (parent_id IS NULL OR parent_id <> id)
) STRICT;

INSERT INTO collection_neuve (id, parent_id, label, sort_label, note, created_at, updated_at)
SELECT id, NULL, label, sort_label, note, created_at, updated_at FROM collection;

DROP TABLE collection;
ALTER TABLE collection_neuve RENAME TO collection;

-- LE PIÈGE DU NULL, fermé comme pour les dossiers (migration 026) : deux NULL sont
-- distincts pour UNIQUE, et deux travaux « Thèse » à la racine passeraient sans cet index.
CREATE UNIQUE INDEX collection_racine ON collection(label) WHERE parent_id IS NULL;
CREATE INDEX collection_parent ON collection(parent_id);
CREATE INDEX collection_tri ON collection(sort_label);

CREATE TRIGGER collection_touche AFTER UPDATE ON collection FOR EACH ROW
WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE collection SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
