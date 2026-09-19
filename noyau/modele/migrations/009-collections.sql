-- MOD-2 — les collections, et l'usage qui les relie aux citations.
--
-- Une collection est un contenant de TRAVAIL : elle naît avec un chapitre, un article,
-- un séminaire, et elle meurt avec eux. C'est ce qui la distingue du thésaurus, qui se
-- stabilise et se partage, et du tag libre, qui est une soupape.
--
-- Elle ne contient pas des citations : elle contient des USAGES. La nuance est tout le
-- chantier. « La même citation portée par deux collections y porte deux `claim`
-- distincts » — donc ce qui appartient à une collection est l'acte de citer, pas le
-- texte cité. Le passage, lui, n'est jamais dupliqué : deux usages le visent.
--
-- `passage_use` existait déjà et portait son `claim` depuis MOD-1. Il ne lui manquait
-- que de savoir dans quel travail il s'inscrit.
CREATE TABLE collection (
  id          TEXT PRIMARY KEY,
  label       TEXT NOT NULL UNIQUE,
  -- Forme à trier, pas clé de collation : voir `concept`. L'ordre se fait dans le noyau.
  sort_label  TEXT NOT NULL,
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE INDEX collection_tri ON collection(sort_label);

CREATE TRIGGER collection_touche AFTER UPDATE ON collection FOR EACH ROW
WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE collection SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

-- SET NULL et non CASCADE : supprimer une collection ne supprime aucune citation — la
-- case l'exige — mais ne doit pas non plus emporter les USAGES. Un `claim` est du
-- travail de chercheur ; il survit au chapitre qui l'a fait naître, et il se rattache
-- ailleurs. Une collection qui meurt laisse donc ses usages orphelins, pas anéantis.
--
-- C'est le même raisonnement que l'invariant 5 sur Zotero, appliqué ici entre nos
-- propres tables : ce qui contient ne détruit pas ce qu'il contenait.
ALTER TABLE passage_use ADD COLUMN collection_id TEXT REFERENCES collection(id) ON DELETE SET NULL;

CREATE INDEX passage_use_collection ON passage_use(collection_id);
