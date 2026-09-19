-- ZOT-2 — une notice Zotero ne désigne qu'une édition, et le schéma le dit.
--
-- Troisième et dernier endroit où la même passe a regardé. Ici, contrairement aux deux
-- précédents, la clé était déjà QUALIFIÉE par sa bibliothèque : `edition` porte le couple
-- `(zotero_library_id, zotero_item_key)` depuis le premier jour. Ce qui manquait n'est pas
-- la portée, c'est l'unicité — l'index existant n'était qu'un index de recherche.
--
-- Rien ne crée de doublon aujourd'hui : `rapatrier` cherche la ligne avant d'en écrire une,
-- et il est le seul chemin d'écriture d'une édition Zotero. Mais c'est exactement la forme
-- de garantie qui a mordu deux fois cette semaine — une règle qui vit dans une fonction et
-- non dans le schéma tient tant que personne n'écrit une seconde fonction. Le jour où une
-- coque, un script d'import ou une reprise de sauvegarde en écrit une, deux éditions
-- désigneraient la même notice, les citations se répartiraient entre elles, et « mes
-- citations de ce livre » en montrerait la moitié sans que rien ne soit signalé.
--
-- La colonne est nullable, et c'est ce qui rend l'index possible : une édition SANS notice
-- Zotero — saisie à la main, déposée en PDF seul — doit pouvoir exister en nombre. Dans un
-- index unique SQLite, NULL n'est égal à rien, pas même à un autre NULL : la propriété qui
-- a fait échouer la migration 013 est ici exactement celle qu'on veut, et la clause
-- partielle la rend lisible plutôt que subie.
--
-- Si une base existante portait déjà un doublon, cette migration échoue et s'annule. C'est
-- le bon comportement : deux éditions pour une notice est un état qu'il faut voir et
-- trancher, pas contourner en silence.
DROP INDEX edition_zotero;
CREATE UNIQUE INDEX edition_zotero ON edition(zotero_library_id, zotero_item_key)
    WHERE zotero_item_key IS NOT NULL;
