-- MEM-1 — les cartes de révision, et l'état FSRS qu'elles portent.
--
-- L'ARBITRAGE, tranché le 19 septembre 2026 : une carte pend d'un objet qui CHANGE
-- avec le mode. Un texte à trous pend d'une version, parce que la formulation exacte
-- est ce qu'on restitue — un trou dans la traduction n'est pas un trou dans le grec.
-- Un thème au recto pend d'un USAGE, parce que c'est lui qui porte le `claim`, et que
-- le même passage peut être cité pour deux thèmes différents. Une confrontation de
-- versions pend de DEUX versions, et il n'y a pas de « la » version à désigner.
--
-- Trois formes étaient possibles, et la forme retenue est la seule où la base peut
-- encore EXIGER quelque chose :
--
--   · une table par mode, chacune avec son état FSRS : clés étrangères parfaites, mais
--     les six champs d'état recopiés cinq fois, donc cinq endroits à tenir d'accord, et
--     « ce qui est dû aujourd'hui » devenu une union de cinq requêtes ;
--   · une seule table à colonnes nullables : rien à joindre, mais une carte « thème »
--     sans usage devient représentable, et la cohérence retombe entièrement sur le code ;
--   · UNE carte qui porte l'état, UNE liaison par mode qui porte l'ancrage. C'est celle-ci.
--
-- Ce que le couple `UNIQUE (id, mode)` et les clés étrangères composées achètent : une
-- ligne de `card_claim` ne peut pendre que d'une carte dont le mode EST `claim_to_quote`.
-- Le mode n'est donc pas recopié pour la commodité, il est recopié pour être contraint.
--
-- LA LIMITE, nommée plutôt que tue : SQLite ne sait pas exiger l'inverse — qu'une carte
-- de mode `cloze` AIT sa ligne de `card_cloze`. Un sous-type obligatoire ne s'exprime
-- pas par une clé étrangère, et un déclencheur ne peut pas le vérifier au bon moment,
-- la liaison s'écrivant après la carte. La création passe donc par une seule fonction,
-- dans une seule transaction, et `cartesSansAncrage()` existe pour le dire si jamais un
-- chemin d'écriture futur oubliait la moitié du geste.

CREATE TABLE card (
  id           TEXT PRIMARY KEY,
  -- Ce que la carte demande. Liste fermée : un mode inconnu ne se présente pas, il se
  -- refuse — et c'est le CHECK qui le refuse, pas la coque qui l'ignore.
  mode         TEXT NOT NULL CHECK (mode IN (
                 'cloze',                  -- le texte à trous
                 'claim_to_quote',         -- le thème au recto, la citation au verso
                 'quote_to_source',        -- la citation au recto, sa source au verso
                 'source_to_quote',        -- la source au recto, la citation au verso
                 'version_confrontation'   -- une version contre une autre
               )),

  -- L'ÉTAT FSRS, et il vit ici seulement. Six champs, c'est tout ce que l'algorithme
  -- demande : il est markovien, il ne lit jamais l'historique des réponses.
  state        TEXT NOT NULL DEFAULT 'learning'
                 CHECK (state IN ('learning', 'review', 'relearning')),
  step         INTEGER,
  stability    REAL,
  difficulty   REAL,
  due_at       TEXT NOT NULL,
  reviewed_at  TEXT,

  -- Ce qui met une carte en attente sans la supprimer. `mask_stale` est posé par la
  -- base elle-même quand le texte masqué change : voir le déclencheur plus bas.
  suspended_at     TEXT,
  suspended_reason TEXT CHECK (suspended_reason IN ('mask_stale', 'manual')),

  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

  -- `step` est le palier court : il existe en apprentissage et en réapprentissage, et
  -- pas en révision. L'égalité dit les deux sens d'un coup.
  CHECK ((step IS NULL) = (state = 'review')),
  -- Les deux paramètres mémoriels naissent ensemble, à la première réponse.
  CHECK ((stability IS NULL) = (difficulty IS NULL)),
  CHECK (stability IS NULL OR stability > 0),
  CHECK (difficulty IS NULL OR (difficulty >= 1.0 AND difficulty <= 10.0)),
  CHECK ((suspended_at IS NULL) = (suspended_reason IS NULL)),
  -- La clé parente des liaisons. Redondante avec la clé primaire, et c'est le prix :
  -- SQLite exige une clé unique déclarée en face d'une clé étrangère composée.
  UNIQUE (id, mode)
) STRICT;

-- « Ce qui est dû aujourd'hui se calcule sans parcourir toute la base » : l'index
-- partiel est exactement la requête d'une séance, et il ne porte pas les suspendues.
CREATE INDEX card_du ON card(due_at) WHERE suspended_at IS NULL;
CREATE INDEX card_mode ON card(mode);

CREATE TRIGGER card_touche AFTER UPDATE ON card FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE card SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;


-- LE TEXTE À TROUS.
--
-- `mask` est un JSON : une liste d'intervalles [début, fin[ en POINTS DE CODE sur
-- `text_raw`, et non en unités UTF-16. Le grec polytonique tient dans le plan de base,
-- donc les deux coïncident presque toujours ; « presque » n'est pas une garantie, et un
-- masque décalé d'un caractère ne se voit pas, il interroge le mauvais mot.
--
-- `text_fingerprint` est l'empreinte du `text_raw` au moment où le masque a été posé.
-- C'est la réponse à « comment un masque survit à une correction » : il n'y survit PAS,
-- et il le dit. Une correction déplace tout ce qui la suit ; un masque qui se replacerait
-- tout seul se tromperait en silence, ce que l'invariant 1 rend inacceptable — le texte
-- est fidèle, c'est ce qui pointe dessus qui doit se déclarer périmé.
CREATE TABLE card_cloze (
  card_id           TEXT PRIMARY KEY,
  mode              TEXT NOT NULL CHECK (mode = 'cloze'),
  version_id        TEXT NOT NULL REFERENCES text_version(id) ON DELETE CASCADE,
  mask              TEXT NOT NULL,
  text_fingerprint  TEXT NOT NULL,
  FOREIGN KEY (card_id, mode) REFERENCES card(id, mode) ON DELETE CASCADE
) STRICT;
CREATE INDEX card_cloze_version ON card_cloze(version_id);


-- LE THÈME AU RECTO. Il pend de l'usage, seul porteur du `claim`. Une seule carte par
-- usage : deux thèmes, c'est deux usages, et c'est déjà ce que le modèle dit.
CREATE TABLE card_claim (
  card_id  TEXT PRIMARY KEY,
  mode     TEXT NOT NULL CHECK (mode = 'claim_to_quote'),
  use_id   TEXT NOT NULL UNIQUE REFERENCES passage_use(id) ON DELETE CASCADE,
  FOREIGN KEY (card_id, mode) REFERENCES card(id, mode) ON DELETE CASCADE
) STRICT;


-- LES DEUX SENS DE LA SOURCE. Une seule table pour deux modes, parce que l'ancrage est
-- le même — la version, qui porte le locator (invariant 3). Le mode reste dans la clé
-- étrangère, donc la base distingue toujours les deux, et l'unicité les tient séparées :
-- « citation → source » et « source → citation » sont bien deux cartes, avec chacune son
-- état, comme la fiche l'exige.
CREATE TABLE card_source (
  card_id     TEXT PRIMARY KEY,
  mode        TEXT NOT NULL CHECK (mode IN ('quote_to_source', 'source_to_quote')),
  version_id  TEXT NOT NULL REFERENCES text_version(id) ON DELETE CASCADE,
  UNIQUE (version_id, mode),
  FOREIGN KEY (card_id, mode) REFERENCES card(id, mode) ON DELETE CASCADE
) STRICT;


-- LA CONFRONTATION DE VERSIONS.
--
-- `passage_id` est repris pour que la base EXIGE que les deux versions soient deux
-- versions du MÊME passage — exactement le procédé de `passage_use_version`, et pour la
-- même raison : sans lui, on pourrait confronter le grec de Platon à une traduction
-- d'Aristote, et rien ne s'y opposerait. Ce n'est pas de la donnée de passage recopiée
-- au sens que MOD-3 interdit, c'est une référence, qu'une fusion repointe comme les
-- autres. Différées, pour que cette fusion n'ait pas à ordonner ses UPDATE.
CREATE TABLE card_confrontation (
  card_id       TEXT PRIMARY KEY,
  mode          TEXT NOT NULL CHECK (mode = 'version_confrontation'),
  passage_id    TEXT NOT NULL,
  version_a_id  TEXT NOT NULL,
  version_b_id  TEXT NOT NULL,
  CHECK (version_a_id <> version_b_id),
  UNIQUE (version_a_id, version_b_id),
  FOREIGN KEY (card_id, mode) REFERENCES card(id, mode) ON DELETE CASCADE,
  FOREIGN KEY (version_a_id, passage_id)
    REFERENCES text_version(id, passage_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (version_b_id, passage_id)
    REFERENCES text_version(id, passage_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX card_confrontation_passage ON card_confrontation(passage_id);


-- LA CARTE SUIT SA CITATION. Supprimer une citation supprime sa liaison par cascade ;
-- ces déclencheurs font que la carte s'en va avec, au lieu de rester à interroger le
-- vide. C'est une suppression VOULUE, pas une cascade venue d'une source externe :
-- l'invariant 5 ne s'y oppose pas, il interdit qu'un item disparu côté Zotero détruise
-- quoi que ce soit ici.
CREATE TRIGGER card_cloze_orpheline AFTER DELETE ON card_cloze FOR EACH ROW
BEGIN DELETE FROM card WHERE id = OLD.card_id; END;
CREATE TRIGGER card_claim_orpheline AFTER DELETE ON card_claim FOR EACH ROW
BEGIN DELETE FROM card WHERE id = OLD.card_id; END;
CREATE TRIGGER card_source_orpheline AFTER DELETE ON card_source FOR EACH ROW
BEGIN DELETE FROM card WHERE id = OLD.card_id; END;
CREATE TRIGGER card_confrontation_orpheline AFTER DELETE ON card_confrontation FOR EACH ROW
BEGIN DELETE FROM card WHERE id = OLD.card_id; END;


-- LE MASQUE PÉRIME AVEC LE TEXTE, et c'est la base qui le pose, pas la commande de
-- correction. La différence n'est pas théorique : `corriger` est le seul chemin
-- d'écriture d'aujourd'hui, pas forcément celui de demain, et un import qui écrirait
-- `text_raw` sans passer par lui laisserait des masques pointant à côté sans que rien
-- ne l'annonce. Ici, aucun chemin n'y échappe.
CREATE TRIGGER card_cloze_perime AFTER UPDATE OF text_raw ON text_version FOR EACH ROW
WHEN OLD.text_raw IS NOT NEW.text_raw
BEGIN
  UPDATE card SET suspended_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
                  suspended_reason = 'mask_stale'
   WHERE suspended_at IS NULL
     AND id IN (SELECT card_id FROM card_cloze WHERE version_id = NEW.id);
END;


-- LE JOURNAL DES RÉVISIONS.
--
-- Il SURVIT à la suppression de sa carte, et c'est pour ça qu'il n'a pas de clé
-- étrangère. Ce n'est pas un oubli : `card_id` est ici une clé de REGROUPEMENT, pas une
-- référence. Ce que la réoptimisation des paramètres FSRS consomme, c'est une suite de
-- réponses par carte ; la suite d'une carte supprimée reste une suite d'apprentissage
-- parfaitement valable, et l'effacer amputerait des années d'historique pour honorer
-- une intégrité dont personne n'a besoin ici.
--
-- L'état est celui d'APRÈS la réponse. Il rend le journal rejouable, ce qui est
-- exactement ce que demande « une séance interrompue ne perd aucune des réponses déjà
-- données » : la réponse est écrite dans la même transaction que la mise à jour de la
-- carte, donc les deux tiennent ou aucune.
CREATE TABLE card_review (
  id            TEXT PRIMARY KEY,
  card_id       TEXT NOT NULL,
  mode          TEXT NOT NULL,
  rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),
  reviewed_at   TEXT NOT NULL,
  state         TEXT NOT NULL CHECK (state IN ('learning', 'review', 'relearning')),
  stability     REAL,
  difficulty    REAL,
  -- Le nombre de jours entiers depuis la révision précédente, tel que FSRS l'a compté.
  -- Le garder évite de le recalculer dans un fuseau qui aurait changé entre-temps.
  elapsed_days  INTEGER,
  -- Le temps passé sur la carte, quand la coque sait le dire. Il ne sert à rien à
  -- l'ordonnanceur ; il sert à répondre « combien de temps coûte une séance », qui est
  -- une case ouverte de cette fiche.
  duration_ms   INTEGER
) STRICT;
CREATE INDEX card_review_carte ON card_review(card_id, reviewed_at);
