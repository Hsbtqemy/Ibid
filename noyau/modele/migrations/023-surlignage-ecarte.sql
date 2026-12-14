-- IMP-1 — le registre des surlignages qu'on refuse de recueillir.
--
-- Le pendant, pour les liseuses, de `zotero_annotation_ecartee`. Sans lui, une citation
-- recueillie puis supprimée ici revenait au recueil suivant : le fichier de l'appareil
-- la porte toujours, et rien ne disait qu'on l'avait retirée exprès. La décision était
-- défaite en silence, à chaque branchement de la liseuse.
--
-- L'identité est celle de l'import : (portée, clé). La portée nomme l'APPAREIL, et la
-- clé n'est unique que sous elle — écarter un surlignage du Kindle du bureau ne doit
-- rien écarter sur celui de la maison.
--
-- `ouvrage` et `extrait` ne servent qu'à la liste. Une clé Kindle est une empreinte de
-- trente-deux chiffres hexadécimaux : sans un bout du texte, personne ne saurait ce
-- qu'il reprend. Ils sont copiés au moment d'écarter, puisque la citation, elle, est
-- partie.
CREATE TABLE reader_highlight_ecarte (
  origin_scope TEXT NOT NULL,
  origin_key   TEXT NOT NULL,
  ouvrage      TEXT,
  extrait      TEXT,
  raison       TEXT,
  ecarte_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (origin_scope, origin_key)
) STRICT;

CREATE INDEX reader_highlight_ecarte_cle ON reader_highlight_ecarte(origin_key);
