-- RCH-1 — les recherches sauvegardées.
--
-- Ce qu'on enregistre est un PRÉDICAT, pas une chaîne de requête et pas une liste de
-- résultats. Les deux erreurs sont symétriques et toutes deux silencieuses :
--
--   · une chaîne — « tag:mimèsis » — meurt au premier renommage du tag, et ce qu'elle
--     rend ensuite est faux sans être vide ;
--   · une liste figée cesse d'intégrer les citations ajoutées depuis, ce qui est
--     exactement ce qu'on attend d'une recherche qu'on rejoue.
--
-- Le prédicat référence des identifiants, comme les affectations de MOD-2. Il survit
-- donc au renommage par construction, et non par précaution.
CREATE TABLE saved_search (
  id          TEXT PRIMARY KEY,
  label       TEXT NOT NULL UNIQUE,
  -- Forme à trier, pas clé de collation : l'ordre se fait dans le noyau. Voir `concept`.
  sort_label  TEXT NOT NULL,
  -- Le prédicat, en JSON. Relu et validé par `noyau/recherche/predicat.ts` : une forme
  -- inattendue doit se refuser à la lecture, et non sortir en erreur devant une liste
  -- de résultats qu'on croit complète.
  predicate   TEXT NOT NULL,
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE INDEX saved_search_tri ON saved_search(sort_label);

CREATE TRIGGER saved_search_touche AFTER UPDATE ON saved_search FOR EACH ROW
WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE saved_search SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

-- Pas de table de liaison vers `concept` ni vers `collection`, et c'est délibéré.
--
-- Elle permettrait à la base de REFUSER la suppression d'un tag qu'une recherche
-- utilise. Mais MOD-2 a tranché l'inverse pour les affectations — supprimer un tag les
-- retire, et n'oblige pas à le détacher partout à la main d'abord —, et une recherche
-- sauvegardée n'a pas à être plus contraignante qu'une citation.
--
-- Ce qui reste dû à l'utilisateur, c'est de le SAVOIR : une recherche qui désigne un tag
-- disparu répond à une question amputée, et le taire donnerait sa liste pour entière.
-- La vérification se fait donc à l'exécution, dans `noyau/recherche/chercher.ts`, et
-- c'est le seul moment où elle est juste : un contrôle posé à l'enregistrement ne verrait
-- pas la suppression qui vient après.
