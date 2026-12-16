-- IHM-1 — l'écran Travaux : écarter un usage, et ordonner ceux d'un travail.
--
-- ÉCARTER n'est pas retirer. Un usage écarté garde son passage, son `claim` et ses
-- versions : c'est un « pas dans ce chapitre, pour l'instant », qu'on reprend d'un geste.
-- Le retirer détruirait le raisonnement que porte son `claim` — la migration 009 dit
-- pourquoi il survit même au travail qui l'a fait naître. NULL : l'usage est en jeu.
-- Le document d'un travail ne porte pas ses usages écartés.
--
-- LE RANG DANS LE TRAVAIL est celui que l'écran donne en glissant les cartes, et c'est
-- l'ordre du document qu'on exporte. NULL : jamais déplacé, rangé après les autres dans
-- l'ordre de création — un usage ajouté après un classement arrive donc à la fin, ce qui
-- est l'ordre qu'on attend, sans renuméroter quoi que ce soit à l'ajout.
ALTER TABLE passage_use ADD COLUMN set_aside_at TEXT;
ALTER TABLE passage_use ADD COLUMN collection_rank INTEGER
  CHECK (collection_rank IS NULL OR collection_rank >= 0);
