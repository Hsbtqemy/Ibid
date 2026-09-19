-- MOD-2 — les tags libres et le thésaurus, qui sont la même table.
--
-- Le cadrage le demandait sans le dire tout à fait : « promouvoir un tag libre devient un
-- changement de NATURE du nœud et non un déplacement de données ». C'est réalisable à une
-- condition — que le tag libre et le nœud de thésaurus soient la même ligne dès le départ,
-- et qu'ils ne se distinguent que par ce qu'ils déclarent d'eux-mêmes.
--
-- Deux tables séparées auraient obligé, à la promotion, à créer une ligne ailleurs et à
-- repointer toutes les affectations. C'est exactement l'opération qui perd des données un
-- jour où elle est interrompue, et la case « conserve toutes ses affectations » aurait
-- reposé sur la prudence du code plutôt que sur la forme des données.
--
-- Ici, promouvoir est un `UPDATE` d'une colonne sur une ligne. Les affectations ne
-- bougent pas : elles n'ont aucune raison de bouger.
CREATE TABLE concept (
  id           TEXT PRIMARY KEY,
  -- Ce qui s'affiche et se saisit. Unique : deux tags du même nom seraient deux tags
  -- que rien ne distingue, et l'utilisateur en affecterait un puis l'autre sans le voir.
  label        TEXT NOT NULL UNIQUE,
  -- Clé de COLLATION, pas de pliage : elle ordonne, elle ne rapproche pas. Calculée par
  -- le noyau, qui seul sait quelle langue trie quoi.
  sort_label   TEXT NOT NULL,

  -- `free` : la soupape. Saisi à 23 h sans rien valider, et c'est son objet.
  -- `thesaurus` : contrôlé, hiérarchique, il se stabilise et se partage.
  nature       TEXT NOT NULL CHECK (nature IN ('free', 'thesaurus')),

  -- Liste d'adjacence, sans profondeur maximale : `WITH RECURSIVE` s'en charge. Une
  -- limite, s'il en faut une, est une décision d'interface — pas une contrainte gravée
  -- dans les données.
  --
  -- RESTRICT et non CASCADE : supprimer un nœud dont d'autres pendent effacerait une
  -- branche entière du thésaurus sur un seul geste.
  parent_id    TEXT REFERENCES concept(id) ON DELETE RESTRICT,

  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

  -- La hiérarchie appartient au thésaurus. Un tag libre qui aurait un parent serait un
  -- nœud de thésaurus qui n'ose pas dire son nom, et la promotion n'aurait plus de sens.
  CHECK (nature = 'thesaurus' OR parent_id IS NULL),
  -- Un nœud ne peut pas être son propre parent. Les cycles plus longs ne se voient pas
  -- d'ici — c'est le noyau qui les refuse, et une case le vérifie.
  CHECK (parent_id IS NULL OR parent_id <> id)
) STRICT;

CREATE INDEX concept_parent ON concept(parent_id);
CREATE INDEX concept_nature ON concept(nature);
CREATE INDEX concept_tri    ON concept(sort_label);

CREATE TRIGGER concept_touche AFTER UPDATE ON concept FOR EACH ROW
WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE concept SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

-- L'affectation porte sur le PASSAGE et non sur la version.
--
-- Invariant 2 : une citation pend d'un passage, et le passage est le lieu textuel dans
-- l'œuvre. « Mimèsis » qualifie ce que le passage dit, pas la traduction par laquelle on
-- le lit — sans quoi le même thème devrait être réaffecté à chaque version, et une
-- recherche par tag manquerait les autres.
CREATE TABLE passage_concept (
  passage_id  TEXT NOT NULL REFERENCES passage(id) ON DELETE CASCADE,
  -- CASCADE ici, et c'est le bon sens de la cascade : supprimer un tag retire ses
  -- affectations, et ne touche à aucune citation. L'inverse — refuser de supprimer un
  -- tag affecté — obligerait à le retirer partout à la main avant de pouvoir le jeter.
  concept_id  TEXT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (passage_id, concept_id)
) STRICT;

CREATE INDEX passage_concept_concept ON passage_concept(concept_id);
