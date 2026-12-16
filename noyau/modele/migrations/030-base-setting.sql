-- IHM-1 — les réglages de la base : la bibliothèque Zotero, le dossier des sauvegardes.
--
-- Une seule ligne, tenue par la base comme `memo_setting` : `CHECK (id = 'unique')`.
--
-- LA BIBLIOTHÈQUE ZOTERO appartient au corpus et voyage avec lui. Les éditions la citent
-- (`edition.zotero_library_id`) ; une base restaurée ailleurs doit savoir où chercher les
-- notices de ses propres livres. Elle n'était jusqu'ici qu'une option de commande, et
-- une base neuve ne pouvait pas chercher une notice à la saisie sans variable
-- d'environnement. NULL : « déduite des éditions déjà là », ce qui est le cas ordinaire.
--
-- LE DOSSIER DES SAUVEGARDES est une préférence de poste plus qu'un fait du corpus. Il est
-- ici quand même, parce qu'il n'y a pas d'autre endroit qui suive la base d'un poste à
-- l'autre, et qu'un dossier restauré ailleurs ne vaut qu'une proposition : l'écran le
-- montre et l'on en change. NULL : un dossier « sauvegardes » à côté de la base.
CREATE TABLE base_setting (
  id                 TEXT PRIMARY KEY CHECK (id = 'unique'),
  zotero_library_id  TEXT CHECK (zotero_library_id IS NULL
                                 OR (zotero_library_id <> '' AND zotero_library_id NOT GLOB '*[^0-9]*')),
  backup_folder      TEXT CHECK (backup_folder IS NULL OR backup_folder <> ''),
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
