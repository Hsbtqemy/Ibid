-- MOD-4 — ce qu'on sait d'un livre que Zotero ne connaît pas : éditeur, lieu, date.
--
-- Demandé par Hugo le 26 décembre : « la maison d'édition, la date et le lieu, c'est
-- primordial ». Un livre nommé à la main n'avait qu'un libellé. Aucun style ne pouvait
-- donc en écrire la référence, et il manquait à la bibliographie.
--
-- L'invariant 4 n'est pas touché : ces colonnes ne valent que pour une édition SANS notice.
-- Pour les autres, Zotero fait foi et le cache porte déjà tout ; `decrireLeLivre` refuse
-- d'y écrire. Le CHECK ne peut pas le dire : `ALTER TABLE ADD COLUMN` ne pose de contrainte
-- que sur la colonne ajoutée.
--
-- Du TEXTE, et non une année en nombre : « 1913-1927 », « vers 1890 » et « s. d. » sont des
-- dates d'édition. Tout est facultatif.
--
-- `edition_statement` et non `edition` : la mention « 2e éd. revue » n'est pas l'objet.
ALTER TABLE edition ADD COLUMN publisher TEXT;
ALTER TABLE edition ADD COLUMN publisher_place TEXT;
ALTER TABLE edition ADD COLUMN issued TEXT;
ALTER TABLE edition ADD COLUMN series TEXT;
ALTER TABLE edition ADD COLUMN volume TEXT;
ALTER TABLE edition ADD COLUMN edition_statement TEXT;
ALTER TABLE edition ADD COLUMN isbn TEXT;
