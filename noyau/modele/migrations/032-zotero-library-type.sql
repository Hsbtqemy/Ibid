-- IHM-1 — le type de la bibliothèque Zotero : personnelle (`users`) ou de groupe (`groups`).
--
-- La base gardait le numéro de la bibliothèque et jamais son type. Or un compte et un
-- groupe se numérotent chacun de leur côté : « 4321 » peut désigner les deux, et deux
-- notices de même clé dans deux bibliothèques de même numéro se seraient confondues.
-- Tranché par Hugo le 16 décembre : une colonne, plutôt qu'un préfixe glissé dans le
-- numéro — le type est une donnée, il se lit dans le schéma, et c'est lui qui permettra
-- d'écrire l'URI exacte d'un item (`zotero.org/groups/<id>/items/<clé>`) à l'export.
--
-- Les valeurs sont les segments d'URL de l'API, `users` et `groups`, comme dans le client.
-- Tout ce que la base tient déjà vient de la bibliothèque personnelle : l'import et le
-- recueil n'ont jamais lu un groupe.

-- L'édition : deux valeurs possibles. SQLite vérifie une contrainte ajoutée sur les
-- lignes déjà là, où la colonne est encore vide : la règle « le type va avec le numéro,
-- présent ou absent ensemble » ne peut donc pas être un CHECK de colonne ajoutée. Elle
-- est tenue par deux déclencheurs, posés une fois les lignes anciennes remplies.
ALTER TABLE edition ADD COLUMN zotero_library_type TEXT
  CHECK (zotero_library_type IS NULL OR zotero_library_type IN ('users', 'groups'));
UPDATE edition SET zotero_library_type = 'users' WHERE zotero_library_id IS NOT NULL;

CREATE TRIGGER edition_zotero_type_insert BEFORE INSERT ON edition
  WHEN (NEW.zotero_library_type IS NULL) <> (NEW.zotero_library_id IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'edition: zotero_library_type and zotero_library_id go together');
END;
CREATE TRIGGER edition_zotero_type_update BEFORE UPDATE OF zotero_library_type, zotero_library_id ON edition
  WHEN (NEW.zotero_library_type IS NULL) <> (NEW.zotero_library_id IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'edition: zotero_library_type and zotero_library_id go together');
END;

DROP INDEX edition_zotero;
CREATE UNIQUE INDEX edition_zotero
    ON edition(zotero_library_type, zotero_library_id, zotero_item_key)
 WHERE zotero_item_key IS NOT NULL;

-- Le cache : le type entre dans la clé. SQLite ne sait pas changer une clé primaire, la
-- table se reconstruit — une ligne par notice rapatriée.
CREATE TABLE zotero_item_cache_neuve (
  zotero_library_type  TEXT NOT NULL DEFAULT 'users'
                       CHECK (zotero_library_type IN ('users', 'groups')),
  zotero_library_id    TEXT NOT NULL,
  zotero_item_key      TEXT NOT NULL,
  zotero_item_version  INTEGER NOT NULL,
  fields_json          TEXT NOT NULL,
  fetched_at           TEXT NOT NULL,
  disappeared_at       TEXT,
  csljson              TEXT,
  PRIMARY KEY (zotero_library_type, zotero_library_id, zotero_item_key)
) STRICT;

INSERT INTO zotero_item_cache_neuve
       (zotero_library_type, zotero_library_id, zotero_item_key, zotero_item_version,
        fields_json, fetched_at, disappeared_at, csljson)
SELECT 'users', zotero_library_id, zotero_item_key, zotero_item_version,
       fields_json, fetched_at, disappeared_at, csljson
  FROM zotero_item_cache;

DROP TABLE zotero_item_cache;
ALTER TABLE zotero_item_cache_neuve RENAME TO zotero_item_cache;
