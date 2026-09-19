-- ZOT-2 — l'identité d'une citation importée porte enfin sa bibliothèque.
--
-- Le défaut était écrit en toutes lettres dans la fiche depuis le 18 septembre, et il
-- attendait une décision plutôt qu'une correction à la hâte. La voici.
--
-- ─── Ce qui n'allait pas ─────────────────────────────────────────────────────
--
-- L'index unique portait sur `(origin, origin_key)`, et `origin_key` est la clé Zotero
-- d'une annotation — laquelle n'est unique QUE dans sa bibliothèque. Importer deux
-- bibliothèques dont deux annotations partagent une clé faisait que la seconde METTAIT À
-- JOUR la citation de la première : son texte, sa page et son édition étaient réécrits, et
-- la citation d'origine disparaissait sans qu'aucune erreur ne se produise.
--
-- Une clé Zotero fait huit caractères en base 32 : entre deux bibliothèques de six mille
-- items, la collision est de l'ordre d'une chance sur trente mille. Rare et silencieuse —
-- le pire profil pour être découvert au bon moment.
--
-- ─── La portée, et non un préfixe ────────────────────────────────────────────
--
-- On aurait pu coller la bibliothèque devant la clé — « 2979700/ABCD1234 ». Ce serait une
-- donnée composite dans une colonne, donc une chose qu'il faut découper pour s'en servir,
-- et qui se découpe mal le jour où un identifiant contient le séparateur.
--
-- Une colonne à part, donc, et NOMMÉE POUR CE QU'ELLE EST : la portée dans laquelle la
-- clé d'origine est unique. Pour `zotero_annotation` c'est la bibliothèque ; pour
-- `file_import`, ce sera le fichier — et c'est exactement le même défaut qui attendait
-- là-bas, deux fichiers pouvant porter les mêmes identifiants internes.
-- NON NULLE, avec la chaîne vide pour « portée inconnue ». Et c'est le point qui compte :
-- dans un index unique SQLite, NULL n'est égal à rien, pas même à un autre NULL. Une
-- colonne nullable dans une clé d'unicité DÉSACTIVE donc l'unicité partout où elle est
-- nulle — le jeu d'essai, dont le second chargement doit être refusé net, l'a montré
-- dans la minute.
ALTER TABLE text_version ADD COLUMN origin_scope TEXT NOT NULL DEFAULT '';

-- Les lignes existantes prennent la bibliothèque de leur édition : c'est un fait, pas une
-- supposition. Une citation importée SANS notice — un PDF déposé seul dans la
-- bibliothèque — n'a pas d'édition, donc rien à prendre ici : elle garde une portée vide,
-- et le premier import qui la revoit l'adopte. C'est l'importeur qui le fait, parce que
-- lui seul sait quelle bibliothèque il est en train de lire.
UPDATE text_version
   SET origin_scope = (SELECT e.zotero_library_id FROM edition e WHERE e.id = text_version.edition_id)
 WHERE origin = 'zotero_annotation' AND origin_scope = '' AND edition_id IS NOT NULL;

DROP INDEX text_version_origine;
-- La portée étant non nulle, l'unicité vaut PARTOUT, y compris entre deux lignes de portée
-- encore vide. Ce qui subsiste de l'ancien défaut se limite donc aux lignes d'avant cette
-- migration qui n'avaient pas d'édition — et elles cessent d'être ambiguës au premier
-- import qui les revoit.
CREATE UNIQUE INDEX text_version_origine
    ON text_version(origin, origin_scope, origin_key) WHERE origin_key IS NOT NULL;
