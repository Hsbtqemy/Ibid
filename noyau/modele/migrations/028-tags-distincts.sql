-- RCH — deux tags qui se ressemblent et qu'on a déclarés distincts (spécification des
-- écrans, §14).
--
-- La page des tags propose les paires qui se ressemblent — « éducation » et
-- « education », « caverne » et « allégorie de la caverne » —, avec « fusionner » et
-- « ce sont deux tags ». Le second geste doit se GARDER : une proposition qu'on a écartée
-- et qui revient à chaque visite n'est plus une proposition, c'est un reproche.
--
-- Une paire est rangée dans un ordre fixe (`a_id < b_id`), pour qu'elle ne puisse pas
-- s'écrire deux fois. CASCADE : un tag supprimé ou fusionné n'a plus de paire.
CREATE TABLE concept_distinct (
  a_id        TEXT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  b_id        TEXT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (a_id, b_id),
  CHECK (a_id < b_id)
) STRICT;
