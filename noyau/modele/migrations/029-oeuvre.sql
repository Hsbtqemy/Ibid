-- MOD — ce qu'une œuvre porte (spécification des écrans, §15).
--
-- `work` n'avait qu'un titre et une forme à trier. La page d'une œuvre en demande trois
-- de plus, et chacun a sa raison.
--
-- L'ABRÉVIATION — « Rép. » —, qu'on écrit dans les adresses et qu'on reconnaît d'un coup
-- d'œil dans une liste.
--
-- LES AUTRES NOMS — « Politeia, Πολιτεία, Res publica » : une œuvre se cherche sous le nom
-- qu'on a en tête, pas forcément sous celui qu'on lui a donné en premier. Une table et
-- non une colonne : chaque nom est une valeur, et une liste séparée par des virgules ne
-- se chercherait pas.
--
-- LE DÉCOUPAGE — « livres · Stephanus » : la République se cite en pages Stephanus, mais
-- se lit en dix livres. Le système de Stephanus ne sait pas où commence le livre VII ;
-- c'est une connaissance sur CETTE œuvre, et elle se pose ici, livre par livre, avec ses
-- bornes encodées comme toute clé de tri (invariant 6) — c'est ce qui permet de ranger
-- chaque citation dans son livre par une simple comparaison. Les bornes du découpage
-- sont aussi celles de la frise : de 327a à 621d.
ALTER TABLE work ADD COLUMN abbreviation TEXT;
-- Le système dans lequel l'œuvre se découpe et s'adresse d'ordinaire.
ALTER TABLE work ADD COLUMN default_system_id TEXT REFERENCES locus_system(id);

CREATE TABLE work_alias (
  work_id     TEXT NOT NULL REFERENCES work(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (work_id, name)
) STRICT;
CREATE INDEX work_alias_nom ON work_alias(name);

CREATE TABLE work_division (
  id          TEXT PRIMARY KEY,
  work_id     TEXT NOT NULL REFERENCES work(id) ON DELETE CASCADE,
  system_id   TEXT NOT NULL REFERENCES locus_system(id),
  -- Ce qui s'affiche : « Livre VII ».
  label       TEXT NOT NULL,
  sort_start  TEXT NOT NULL,
  sort_end    TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (sort_end >= sort_start),
  UNIQUE (work_id, system_id, label)
) STRICT;
CREATE INDEX work_division_oeuvre ON work_division(work_id, system_id, sort_start);
