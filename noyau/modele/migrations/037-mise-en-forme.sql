-- MOD-1 — l'italique, le gras et le surlignage d'une citation, À CÔTÉ de son texte.
--
-- Demandé par Hugo le 26 décembre. L'invariant 1 décide de la forme : `text_raw` reste le
-- texte nu, sans balise. La recherche, le tri, la clé de repli et les masques des cartes ne
-- savent donc rien de cette table, et n'ont rien à en savoir.
--
--   italic, bold     la mise en forme de la SOURCE : elle sort dans la copie et le document
--   emphasis_added   l'italique ajouté par celui qui cite : il sort, et la référence le dit
--                    (« je souligne »)
--   highlight        un repère du lecteur, qui ne sort JAMAIS d'Ibid
--
-- Les bornes sont en POINTS DE CODE sur `text_raw`, fin exclue, comme `card_cloze.mask`.
--
-- `words` garde les mots mis en forme, et c'est ce qui rend la péremption visible : une
-- ligne ne vaut que si ces mots sont encore à cette place. Une correction ou un import qui
-- les déplace la laisse là, sans effet, et l'écran le dit. La replacer d'office mettrait
-- parfois l'italique sur le mauvais mot, en silence. Une comparaison plutôt qu'un drapeau,
-- pour la raison de la migration 004 : elle vaut quelle que soit la main qui a corrigé.
CREATE TABLE text_format (
  version_id  TEXT NOT NULL REFERENCES text_version(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('italic', 'bold', 'emphasis_added', 'highlight')),
  char_start  INTEGER NOT NULL CHECK (char_start >= 0),
  char_end    INTEGER NOT NULL,
  words       TEXT NOT NULL,
  PRIMARY KEY (version_id, kind, char_start),
  CHECK (char_end > char_start)
) STRICT;

-- La mise en forme que Zotero avait donnée, en JSON, à côté de `texte_importe` et pour la
-- même raison : savoir si c'est lui qui a changé, ou nous. NULL vaut « aucune ».
ALTER TABLE zotero_annotation ADD COLUMN imported_formats TEXT;
