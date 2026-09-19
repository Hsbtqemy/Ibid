-- ZOT-2 — les couleurs d'annotation deviennent des tags.
--
-- Le cadrage l'avait tranché : des tags LIBRES, préfixés par leur origine, et non des
-- facettes. Le sens d'une couleur est propre à chaque lecteur — jaune veut dire « à
-- citer » chez l'un et « à vérifier » chez l'autre —, alors qu'une facette suppose un
-- vocabulaire partagé. Et MOD-2 offre exactement le geste qui manquait : promouvoir un
-- tag libre dans le thésaurus sans perdre une seule affectation.
--
-- Il manquait deux choses pour que ça tienne.

-- ─── 1. De qui vient l'affectation ───────────────────────────────────────────
--
-- « Une annotation modifiée dans Zotero met à jour sa version sans effacer les tags
-- ajoutés localement. » Sans cette colonne, la garantie reposait sur la prudence du
-- code : quand la couleur d'un surlignage change, l'import doit retirer le tag de
-- l'ancienne couleur — et rien ne lui disait si ce tag venait de lui ou de la main de
-- l'utilisateur. Il aurait retiré les deux, ou aucun.
--
-- Avec elle, le retrait est chirurgical : l'import ne défait que ce que l'import a
-- fait. Une affectation posée à la main sur le même tag survit, parce qu'elle n'a pas
-- la même origine — et deux affectations ne peuvent pas coexister sur la même paire,
-- donc c'est bien une seule ligne dont on connaît le geste d'origine.
--
-- Le défaut est `manual` : ce qui existe déjà a été posé à la main, puisque l'import
-- ne savait pas encore poser de tags.
ALTER TABLE passage_concept ADD COLUMN origine TEXT NOT NULL DEFAULT 'manual'
  CHECK (origine IN ('manual', 'zotero'));

-- ─── 2. Quelle couleur est quel tag ──────────────────────────────────────────
--
-- Retrouver le tag d'une couleur par son LIBELLÉ serait défaire MOD-2 d'une main après
-- l'avoir posé de l'autre : l'utilisateur a le droit de renommer « zotero:jaune » en
-- « à citer », et de le promouvoir dans son thésaurus. Le libellé change alors, et un
-- import qui cherche par libellé n'en trouve plus — il en recrée un second, et les
-- affectations se dispersent entre deux tags qui désignent la même chose.
--
-- D'où une table de correspondance, qui pointe l'IDENTIFIANT. C'est la même règle que
-- partout ailleurs dans MOD-2 : les affectations pointent des identifiants, jamais des
-- libellés.
--
-- CASCADE : si l'utilisateur supprime le tag, la correspondance n'a plus d'objet. Le
-- prochain import en recréera une — ce qui est le comportement souhaitable, et non une
-- perte : supprimer un tag dit « je n'en veux pas », pas « je ne veux plus jamais que
-- cette couleur en ait un ». Pour ce second sens il faudra un geste qui le dise.
CREATE TABLE zotero_couleur (
  -- Le code hexadécimal, en minuscules : c'est NOTRE clé, donc elle se normalise.
  -- `zotero_annotation.couleur` garde, elle, ce que Zotero a écrit — l'une est une
  -- observation, l'autre une identité, et les confondre ferait de « #FFD400 » et
  -- « #ffd400 » deux couleurs. Une couleur hors palette s'y range comme les autres.
  couleur     TEXT PRIMARY KEY,
  concept_id  TEXT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE INDEX zotero_couleur_concept ON zotero_couleur(concept_id);
