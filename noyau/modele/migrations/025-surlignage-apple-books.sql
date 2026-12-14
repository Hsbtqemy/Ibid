-- IMP-1 — un troisième appareil : Apple Books.
--
-- `reader_highlight.device` n'acceptait que `kindle` et `kobo`. Le carnet de l'appli Kindle
-- n'a pas besoin d'une valeur de plus — c'est le même compte Amazon, et ses surlignages
-- sont rangés sous `kindle` exprès, pour retrouver ceux du `My Clippings.txt` quand les
-- deux disent la même chose. Apple Books, lui, est un autre appareil, avec sa propre
-- identité (un UUID par annotation) et sa propre position (un EPUB CFI).
--
-- SQLite ne sait pas changer une contrainte CHECK par `ALTER` : on refait la table et on
-- recopie, comme en 014. Aucune table ne pointe vers celle-ci, et elle pend de
-- `text_version` en CASCADE, ce que la nouvelle reprend à l'identique.
CREATE TABLE reader_highlight_neuve (
  version_id     TEXT PRIMARY KEY REFERENCES text_version(id) ON DELETE CASCADE,
  device         TEXT NOT NULL CHECK (device IN ('kindle', 'kobo', 'apple_books')),
  ouvrage        TEXT NOT NULL,
  texte_importe  TEXT NOT NULL,
  note           TEXT,
  position_json  TEXT,
  ajoute_le      TEXT,
  imported_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

INSERT INTO reader_highlight_neuve
  (version_id, device, ouvrage, texte_importe, note, position_json, ajoute_le, imported_at)
SELECT version_id, device, ouvrage, texte_importe, note, position_json, ajoute_le, imported_at
  FROM reader_highlight;

DROP TABLE reader_highlight;
ALTER TABLE reader_highlight_neuve RENAME TO reader_highlight;
CREATE INDEX reader_highlight_device ON reader_highlight(device);
