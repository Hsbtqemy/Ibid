-- IMP-1 — la page que Kindle donne à côté de l'emplacement.
--
-- Elle s'ignorait : l'emplacement passait devant. Les deux entrent maintenant. Celle du
-- fichier se retient à part, comme l'emplacement (`imported_locator`) : une page corrigée ou
-- retirée ici ne revient pas à l'import suivant. NULL : aucune page n'est encore venue d'un
-- fichier, et une citation déjà là, sans page, la reçoit au prochain import.
ALTER TABLE reader_highlight ADD COLUMN imported_page TEXT;
-- Un surlignage sans emplacement rangeait sa page dans `imported_locator` : chacune sa colonne.
UPDATE reader_highlight SET imported_page = imported_locator, imported_locator = NULL
 WHERE imported_locator = (SELECT locator FROM text_version v
                            WHERE v.id = version_id AND v.locator_kind = 'page' AND v.reading_locator IS NULL);
