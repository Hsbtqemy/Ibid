-- IHM-2 — une troisième source de lecture : le greffon, dans le processus de Zotero.
--
-- Le greffon lit la bibliothèque sans passer par aucune API. Son compteur de version n'a
-- de rapport ni avec celui de l'API locale ni avec celui de l'API web : le noter sous
-- l'un des deux ferait repartir une commande `--rapide` d'un point qui ne désigne rien,
-- et sauter des items en silence. D'où une partition à lui, qui ne sert qu'à dater la
-- lecture — le greffon relit toujours tout.
--
-- SQLite ne sait pas modifier une contrainte CHECK : la table se reconstruit. Elle est
-- petite — une ligne par bibliothèque et par source.
CREATE TABLE zotero_sync_state_neuve (
  zotero_library_id       TEXT NOT NULL,
  source                  TEXT NOT NULL CHECK (source IN ('local', 'web', 'interne')),
  zotero_library_version  INTEGER NOT NULL,
  last_sync_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  integral_at             TEXT,
  PRIMARY KEY (zotero_library_id, source)
) STRICT;

INSERT INTO zotero_sync_state_neuve
       (zotero_library_id, source, zotero_library_version, last_sync_at, integral_at)
SELECT zotero_library_id, source, zotero_library_version, last_sync_at, integral_at
  FROM zotero_sync_state;

DROP TABLE zotero_sync_state;
ALTER TABLE zotero_sync_state_neuve RENAME TO zotero_sync_state;
