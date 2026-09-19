-- REN-1 — les versions dont la typographie ne se touche pas.
--
-- Un profil applique ses règles à ce qui sort. C'est ce qu'on veut presque toujours :
-- le texte en base est fidèle à la source, et le rendu l'accorde à l'usage du document
-- qu'on écrit.
--
-- Presque. Il y a des textes dont l'espacement EST le texte : une édition critique dont
-- on reproduit la ponctuation à l'identique, un vers dont l'espacement porte du sens,
-- une inscription, un fac-similé. Les réécrire selon l'usage courant, c'est les
-- dénaturer au moment précis où l'on prétend les citer.
--
-- Un drapeau par VERSION et non par langue : deux citations de la même langue peuvent
-- appeler des traitements différents, et c'est celle qui a été relevée avec soin qu'on
-- protège, pas toutes celles qui partagent son étiquette.
--
-- Il ne dispense de rien d'autre. `text_raw` restait déjà intouchable — invariant 1 —
-- et ce drapeau ne parle que du RENDU.
ALTER TABLE text_version
  ADD COLUMN typography_frozen INTEGER NOT NULL DEFAULT 0
  CHECK (typography_frozen IN (0, 1));

CREATE INDEX text_version_figee ON text_version(typography_frozen) WHERE typography_frozen = 1;
