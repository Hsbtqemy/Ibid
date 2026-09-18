-- ZOT-1 — l'état de synchronisation.
--
-- Un seul client, deux URL de base : l'API locale de Zotero sur la boucle locale, et
-- `api.zotero.org`. Elles servent les mêmes endpoints, mais leurs compteurs de version
-- de bibliothèque n'ont AUCUN rapport depuis Zotero 10. Les mélanger produit une
-- resynchronisation complète ou, pire, des items silencieusement sautés.
--
-- D'où des partitions distinctes : la clé primaire porte la source.
CREATE TABLE zotero_sync_state (
  zotero_library_id       TEXT NOT NULL,
  -- `local` ou `web`. Le compteur de l'une ne vaut jamais pour l'autre.
  source                  TEXT NOT NULL CHECK (source IN ('local', 'web')),
  -- Le `Last-Modified-Version` rendu par l'API. C'est lui qu'on repasse en `?since=`,
  -- et c'est tout le mécanisme de la synchronisation incrémentale : rien à inventer.
  zotero_library_version  INTEGER NOT NULL,
  last_sync_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (zotero_library_id, source)
) STRICT;

-- Aucune colonne pour la clé d'API, et c'est délibéré : la sauvegarde de ce produit
-- est une copie du fichier, et ça ne tient que si rien de secret n'y entre jamais. La
-- clé vit dans le trousseau du système, ou dans l'environnement pour un usage en
-- ligne de commande.
