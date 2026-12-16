-- IHM-1 — la relecture du document d'un travail, gardée.
--
-- La relecture (`noyau/rendu/relecture.ts`) tenait la session de l'onglet : rouvrir
-- l'écran le lendemain, c'était relire le document pour revoir « Citées », et refaire
-- tous les « C'est elle ». On garde donc la DERNIÈRE relecture de chaque travail : ce
-- qu'elle a trouvé, et ce qu'on a tranché de l'approchant. Le document lui-même n'est
-- jamais gardé — seulement son nom.
--
-- Une relecture neuve remplace la précédente, et emporte ses verdicts : ils portaient sur
-- un état du document qui n'est plus.

CREATE TABLE collection_reading (
  collection_id  TEXT PRIMARY KEY REFERENCES collection(id) ON DELETE CASCADE,
  -- Le nom du fichier relu, pour que l'écran dise « document : chapitre-II.docx ».
  document_name  TEXT NOT NULL,
  read_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  -- Ce que le document portait : citations Zotero lues, illisibles, rangées en signets.
  field_count       INTEGER NOT NULL CHECK (field_count >= 0),
  unreadable_count  INTEGER NOT NULL CHECK (unreadable_count >= 0),
  bookmark_count    INTEGER NOT NULL CHECK (bookmark_count >= 0),
  -- Ce que la relecture a conclu, tel qu'elle l'a rendu : les usages cités, l'approchant
  -- et les ouvrages absents. Un instantané — il ne se requête pas, il se relit.
  result_json    TEXT NOT NULL CHECK (json_valid(result_json))
) STRICT;

-- Ce qu'on a tranché d'un usage « peut-être cité ». Pend de la relecture : une relecture
-- neuve, ou l'oubli, l'emporte.
CREATE TABLE collection_reading_verdict (
  collection_id  TEXT NOT NULL REFERENCES collection_reading(collection_id) ON DELETE CASCADE,
  use_id         TEXT NOT NULL REFERENCES passage_use(id) ON DELETE CASCADE,
  verdict        TEXT NOT NULL CHECK (verdict IN ('cited', 'not_cited')),
  decided_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (collection_id, use_id)
) STRICT;
