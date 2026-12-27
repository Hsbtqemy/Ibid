-- MOD-4 — la page et la langue que Zotero avait données, à côté de celles d'aujourd'hui.
--
-- La relecture de Zotero remettait la page et la langue à chaque passage : une correction
-- faite dans Ibid était perdue sans un mot. `texte_importe` protège déjà le texte ; ces deux
-- colonnes font la même chose pour elles. Une valeur qui n'est plus celle de l'import a été
-- corrigée ici, et la relecture n'y touche plus.
--
-- NULL vaut « on ne sait pas » : les lignes d'avant cette migration. Une page que Zotero ne
-- donnait pas s'écrit '', pour ne pas se confondre avec elles.
ALTER TABLE zotero_annotation ADD COLUMN imported_locator TEXT;
ALTER TABLE zotero_annotation ADD COLUMN imported_language TEXT;
