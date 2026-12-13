-- IMP-1 — ce qu'un surlignage de liseuse apporte, et qui n'est pas du texte cité.
--
-- La version porte le texte (`text_raw`), son identité (`origin = 'file_import'`,
-- `origin_scope`, `origin_key`) et, pour Kindle, son emplacement (`locator`,
-- `locator_kind = 'kindle_location'`). Il reste ce qui n'a sa place dans aucune colonne
-- de `text_version`, et qui ne doit surtout pas finir dans `text_raw` :
--
--   · `note` : les mots du LECTEUR, attachés au surlignage par l'appareil. Ils restent à
--     côté, comme le commentaire d'une annotation Zotero — l'invariant 1 les exclut du
--     texte cité dans son esprit même.
--   · `texte_importe` : le texte tel que l'appareil l'a donné au dernier import. C'est
--     lui qui permet de distinguer, à la réimportation, une correction faite ICI (gardée)
--     d'un texte inchangé (rafraîchi) — la même mécanique que ZOT-2.
--   · `ouvrage` : le titre tel que l'appareil l'écrit. L'édition en porte une copie, que
--     l'utilisateur peut renommer ; celui-ci reste la trace de ce que le fichier disait.
--   · `position_json` : ce que Kobo sait de l'endroit — chemin dans le chapitre, décalage —
--     tel quel. Le retour au texte s'en servira le jour où il existera ; d'ici là, on le
--     garde plutôt que de le perdre à l'import.
--   · `ajoute_le` : la date que l'appareil donne, telle qu'il l'écrit. Une date Kindle
--     est écrite dans la langue de l'appareil, et la convertir serait deviner.
CREATE TABLE reader_highlight (
  version_id     TEXT PRIMARY KEY REFERENCES text_version(id) ON DELETE CASCADE,
  device         TEXT NOT NULL CHECK (device IN ('kindle', 'kobo')),
  ouvrage        TEXT NOT NULL,
  texte_importe  TEXT NOT NULL,
  note           TEXT,
  position_json  TEXT,
  ajoute_le      TEXT,
  imported_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX reader_highlight_device ON reader_highlight(device);
