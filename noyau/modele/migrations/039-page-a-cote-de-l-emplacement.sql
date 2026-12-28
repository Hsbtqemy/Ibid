-- MOD-4 — une page à côté de l'emplacement Kindle.
--
-- Une liseuse dit où elle est dans SON fichier ; un travail se cite à la page. Une version
-- peut maintenant porter les deux. `locator` reste le lieu qu'on CITE : c'est lui que lisent
-- le rendu, la recherche et la copie, et rien n'y change. Quand une page s'ajoute, le lieu de
-- lecture passe à côté, dans `reading_locator` ; quand on la retire, il revient. D'où la
-- règle : un lieu de lecture ne se range à côté que d'une page.
ALTER TABLE text_version ADD COLUMN reading_locator TEXT;
ALTER TABLE text_version ADD COLUMN reading_locator_kind TEXT
  CHECK (reading_locator_kind IN ('epub_cfi', 'kindle_location', 'other'))
  CHECK ((reading_locator IS NULL) = (reading_locator_kind IS NULL))
  CHECK (reading_locator IS NULL OR locator_kind IS 'page');

-- Le lieu tel que le fichier de la liseuse l'a donné : une valeur qui n'est plus celle-là a
-- été corrigée ici, et un nouvel import n'y touche plus. Un emplacement ne se corrigeait pas
-- jusqu'ici, donc celui d'aujourd'hui est celui de l'import. Une page, si : NULL, on ne sait pas.
ALTER TABLE reader_highlight ADD COLUMN imported_locator TEXT;
UPDATE reader_highlight SET imported_locator =
  (SELECT locator FROM text_version v WHERE v.id = version_id AND v.locator_kind = 'kindle_location');
