-- MOD-1 — schéma initial.
--
-- SQL nu, sans aucune fonction applicative : le schéma est le contrat entre les
-- runtimes, et il doit se lire, se dumper et se recharger avec un client `sqlite3`
-- quelconque. C'est ce qui interdit les colonnes générées appelant du code à nous.
--
-- Conventions
--   · Tout identifiant est un ULID en TEXT(26) : généré hors ligne, ordonné dans le
--     temps, sans collision entre appareils. Jamais d'auto-incrément — deux appareils
--     créeraient tous deux la ligne 42.
--   · Les données de référence semées ici portent un identifiant STABLE en toutes
--     lettres et non un ULID : elles doivent être identiques sur chaque appareil,
--     sinon la synchronisation les dédoublerait.
--   · Les horodatages sont en ISO 8601 UTC.
--   · Les énumérations fermées sont tenues par des CHECK, pas par le code.

-- ─── personnes ────────────────────────────────────────────────────────────────
-- Invariant 4 : les personnes nous appartiennent en propre. Pour une édition
-- publiée, l'affichage vient du cache Zotero ; mais une traduction personnelle n'a
-- aucun item Zotero, et il faut bien que son traducteur existe quelque part.
CREATE TABLE person (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  -- Clé de collation, pas clé de pliage : elle ordonne, elle ne rapproche pas.
  sort_name   TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

-- ─── œuvres et éditions ───────────────────────────────────────────────────────
-- Une œuvre existe sans qu'aucune édition soit connue : c'est le cas du fragment,
-- et c'est un cas normal, pas un cas dégradé.
CREATE TABLE work (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  sort_title  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE work_creator (
  work_id    TEXT NOT NULL REFERENCES work(id) ON DELETE CASCADE,
  person_id  TEXT NOT NULL REFERENCES person(id) ON DELETE RESTRICT,
  role       TEXT NOT NULL CHECK (role IN ('author', 'editor', 'compiler')),
  rank       INTEGER NOT NULL,
  PRIMARY KEY (work_id, person_id, role)
) STRICT;
CREATE UNIQUE INDEX work_creator_rank ON work_creator(work_id, role, rank);

-- Le cache Zotero. Invariant 4 : Zotero fait foi, nous n'en tenons qu'une copie
-- datée, en lecture seule, jamais réécrite vers lui, jamais promue en source de
-- vérité. Sans elle, une citation orpheline n'aurait plus de source à afficher et la
-- base serait muette dès que Zotero est fermé hors ligne.
CREATE TABLE zotero_item_cache (
  zotero_library_id    TEXT NOT NULL,
  zotero_item_key      TEXT NOT NULL,
  -- Version de l'ITEM chez Zotero. Rien à voir avec un `text_version` : le mot nu est
  -- proscrit, tout sens importé porte le préfixe de son système.
  zotero_item_version  INTEGER NOT NULL,
  fields_json          TEXT NOT NULL,
  fetched_at           TEXT NOT NULL,
  -- Invariant 5 : un item disparu côté Zotero se marque, il ne se supprime pas, et
  -- rien ne part en cascade derrière lui.
  disappeared_at       TEXT,
  PRIMARY KEY (zotero_library_id, zotero_item_key)
) STRICT;

CREATE TABLE edition (
  id                 TEXT PRIMARY KEY,
  work_id            TEXT REFERENCES work(id) ON DELETE SET NULL,
  -- Ce qu'on affiche quand Zotero ne répond pas et que le cache est vide.
  label              TEXT NOT NULL,
  -- Pas de clé étrangère vers le cache : une édition peut désigner un item dont on
  -- n'a pas encore rapatrié les champs, et l'absence de cache n'est pas une erreur.
  zotero_library_id  TEXT,
  zotero_item_key    TEXT,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((zotero_library_id IS NULL) = (zotero_item_key IS NULL))
) STRICT;
CREATE INDEX edition_zotero ON edition(zotero_library_id, zotero_item_key);

-- ─── passages ─────────────────────────────────────────────────────────────────
-- Le passage est un lieu textuel dans l'œuvre, indépendant de toute édition
-- (invariant 2). Son identité est une clé de substitution et rien d'autre : MOD-3
-- devra pouvoir fusionner deux passages, donc toute référence doit rester
-- repointable — aucune donnée de passage n'est recopiée ailleurs.
--
-- `work_id` est nullable : une citation dont la source n'est pas identifiée
-- s'enregistre et reste retrouvable.
CREATE TABLE passage (
  id          TEXT PRIMARY KEY,
  work_id     TEXT REFERENCES work(id) ON DELETE SET NULL,
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX passage_work ON passage(work_id);

-- Le système de référence est OUVERT : l'utilisateur doit pouvoir en ajouter un.
-- D'où une table, et des affectations qui pointent un identifiant et jamais un
-- libellé — sans quoi renommer un système casserait tout ce qui l'utilise.
CREATE TABLE locus_system (
  id          TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  -- La FORME appartient au système, pas à l'adresse : Stephanus s'écrit toujours en
  -- canonique, un livre et vers toujours en hiérarchique. La laisser sur l'adresse
  -- permettait à deux adresses du même système de se contredire.
  --   hierarchical  livre/chapitre/verset, acte/scène/vers
  --   canonical     Stephanus 514a, Bekker 1094a
  --   corpus_id     DK 22 B 12 : auteur, section, numéro
  --   opaque        cote d'inventaire : aucun ordre textuel à retrouver
  form        TEXT NOT NULL CHECK (form IN ('hierarchical', 'canonical', 'corpus_id', 'opaque')),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  -- Clé parente : l'adresse reprend la forme pour que son propre CHECK sur les clés
  -- de tri puisse la lire, et la clé composée garantit qu'elle ne peut pas en
  -- inventer une autre.
  UNIQUE (id, form)
) STRICT;

INSERT INTO locus_system (id, label, form) VALUES
  ('stephanus',         'Stephanus',               'canonical'),
  ('bekker',            'Bekker',                  'canonical'),
  ('diels-kranz',       'Diels-Kranz',             'corpus_id'),
  ('book-verse',        'Livre, chapitre, verset', 'hierarchical'),
  ('book-line',         'Livre et vers',           'hierarchical'),
  ('septuagint',        'Septante',                'hierarchical'),
  ('vulgate',           'Vulgate',                 'hierarchical'),
  ('masoretic',         'Texte massorétique',      'hierarchical'),
  ('papyrus-inventory', 'Cote de papyrus',         'opaque');

-- L'adresse du passage. Une TABLE et non des colonnes sur le passage : un même
-- passage porte plusieurs adresses dans des systèmes différents dès qu'on ouvre une
-- bible ou une édition bilingue — le psaume 51 de l'hébreu est le 50 de la Vulgate.
-- Un seul jeu de colonnes ne les tiendrait pas, et la moitié du corpus cible
-- entrerait de travers.
--
-- Un INTERVALLE et non un point : une citation réelle en est presque toujours un.
-- Un locus ponctuel a simplement ses deux bornes égales.
--
-- L'absence de locus n'est pas une forme, c'est l'absence de toute ligne ici — le
-- cas le plus fréquent, puisqu'un surlignage de PDF n'apporte qu'une page, et que la
-- page appartient à la version (invariant 3).
CREATE TABLE locus (
  id            TEXT PRIMARY KEY,
  passage_id    TEXT NOT NULL REFERENCES passage(id) ON DELETE CASCADE,
  system_id     TEXT NOT NULL,
  -- Reprise du système, et tenue en accord avec lui par la clé composée plus bas.
  -- Elle est ici plutôt que là-bas seulement pour que le CHECK sur les clés de tri
  -- puisse la lire : un CHECK ne regarde jamais une autre table.
  form          TEXT NOT NULL,
  -- Ce qui s'affiche, tel que le domaine l'écrit : « Rép. 514a–517a ».
  label         TEXT NOT NULL,
  -- Invariant 6 : un locus porte une clé de tri. Encodage à la charge du noyau —
  -- composantes numériques cadrées à gauche par des zéros, séparées par des points —
  -- de sorte que l'ordre lexicographique soit l'ordre du texte.
  sort_start    TEXT,
  sort_end      TEXT,
  is_preferred  INTEGER NOT NULL DEFAULT 0 CHECK (is_preferred IN (0, 1)),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  -- Seule la forme opaque échappe au tri, et elle y échappe complètement : ailleurs
  -- les deux bornes sont obligatoires et ordonnées.
  CHECK (
    (form =  'opaque' AND sort_start IS NULL AND sort_end IS NULL) OR
    (form <> 'opaque' AND sort_start IS NOT NULL AND sort_end IS NOT NULL
                      AND sort_end >= sort_start)
  ),
  FOREIGN KEY (system_id, form) REFERENCES locus_system(id, form) ON DELETE RESTRICT
) STRICT;
CREATE INDEX locus_passage ON locus(passage_id);
CREATE INDEX locus_ordre   ON locus(system_id, sort_start, sort_end);
-- Une adresse par système et par passage. Limite connue : une citation disjointe
-- dans un même système — « 514a–b et 517c » — ne s'exprime pas, et devrait s'écrire
-- comme deux passages.
CREATE UNIQUE INDEX locus_un_systeme_par_passage ON locus(passage_id, system_id);
-- Au plus une adresse préférée par passage, tenue par la base et non par le code.
CREATE UNIQUE INDEX locus_une_preferee ON locus(passage_id) WHERE is_preferred = 1;

-- ─── versions de texte ────────────────────────────────────────────────────────
-- Une réalisation particulière du passage. Les versions ne forment pas une liste
-- plate sous le passage mais un petit graphe : on translittère LE GREC, pas le lieu
-- textuel, d'où `derived_from_id`.
--
-- Aucune contrainte d'unicité sur le rôle : plusieurs originaux coexistent — un grec
-- perdu conservé en syriaque et en arménien, une auto-traduction, deux recensions.
-- Ce qui est unique, c'est le texte de base, tenu par un index unique partiel.
CREATE TABLE text_version (
  id                   TEXT PRIMARY KEY,
  passage_id           TEXT NOT NULL REFERENCES passage(id) ON DELETE CASCADE,
  role                 TEXT NOT NULL CHECK (role IN ('original', 'translation', 'transliteration', 'modernized')),
  -- Étiquette BCP 47. La seule facette que les invariants imposent : sans elle,
  -- « une requête restreinte à une langue ignore les autres versions du passage »
  -- est infaisable.
  language             TEXT NOT NULL,
  derived_from_id      TEXT,

  -- Invariant 1 : fidèle à la source, jamais modifié. Toute mise en forme s'applique
  -- au rendu, selon un profil.
  text_raw             TEXT NOT NULL,

  -- Invariant 3 : la page appartient à la version, jamais au passage. Une traduction
  -- n'a pas la pagination de l'original, et un EPUB n'a pas de page du tout.
  edition_id           TEXT REFERENCES edition(id) ON DELETE SET NULL,
  locator              TEXT,
  locator_kind         TEXT CHECK (locator_kind IN ('page', 'epub_cfi', 'kindle_location', 'other')),
  -- Une édition supprimée laisse ses versions ORPHELINES, pas anéanties — et
  -- l'orphelinat se distingue de l'absence d'édition, qui est un état légitime.
  edition_orphaned_at  TEXT,

  -- Deux colonnes et non une : elles ne servent pas au même moment, et les confondre
  -- mènerait à lire une origine technique pour dire quelque chose sur l'autorité d'un
  -- texte. Un `edition_id` nul ne suffit pas non plus — il vaut pour une traduction
  -- personnelle, un inédit et un texte saisi depuis une source non cataloguée.
  authority            TEXT NOT NULL CHECK (authority IN ('published', 'own', 'unpublished_other')),
  origin               TEXT NOT NULL CHECK (origin IN ('manual', 'zotero_annotation', 'file_import')),
  -- Clé externe de la ligne d'origine : c'est elle qui porte l'idempotence de ZOT-2,
  -- et non une quelconque reconnaissance de passage.
  origin_key           TEXT,

  is_base              INTEGER NOT NULL DEFAULT 0 CHECK (is_base IN (0, 1)),
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (id <> derived_from_id),
  CHECK ((locator IS NULL) = (locator_kind IS NULL)),
  -- Clé parente pour les liens qui doivent rester DANS le passage. Redondante avec
  -- la clé primaire, et c'est le prix : SQLite exige une clé unique déclarée en face
  -- d'une clé étrangère composée.
  UNIQUE (id, passage_id),
  -- On translittère le grec DE CE PASSAGE. Sans la colonne de passage dans la clé,
  -- rien n'empêchait une version de dériver d'une version d'un autre passage.
  -- Différée : la suppression d'un passage efface ses versions dans un ordre que
  -- SQLite ne garantit pas, et le contrôle à la validation laisse l'effacement
  -- complet passer tout en refusant qu'on supprime une source en laissant sa
  -- dérivée seule. Pas de SET NULL ici : sur une clé composée il annulerait aussi
  -- `passage_id`, qui est obligatoire.
  --
  -- Limite connue : le cycle long n'est pas empêché — A dérive de B et B de A reste
  -- possible. Le CHECK ne couvre que l'auto-référence directe.
  FOREIGN KEY (derived_from_id, passage_id)
    REFERENCES text_version(id, passage_id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX text_version_passage  ON text_version(passage_id);
CREATE INDEX text_version_langue   ON text_version(language);
CREATE INDEX text_version_edition  ON text_version(edition_id);
CREATE UNIQUE INDEX text_version_origine ON text_version(origin, origin_key) WHERE origin_key IS NOT NULL;
-- Au plus un texte de base par passage. Un index unique partiel plutôt qu'un
-- pointeur sur le passage : celui-ci créerait un cycle entre les deux tables et
-- rendrait le rechargement du schéma dépendant d'un `PRAGMA foreign_keys=OFF`
-- implicite. Ici, plus de cycle, la contrainte est tenue par la base, et l'absence de
-- texte de base reste lisible — aucune ligne marquée.
CREATE UNIQUE INDEX text_version_une_base ON text_version(passage_id) WHERE is_base = 1;

-- La clé de rapprochement, dérivée du texte et rangée à part de lui.
--
-- À part, parce que c'est une donnée DÉRIVÉE : elle se recalcule, elle ne se
-- synchronise pas, et sa perte ne perd rien. Sur la version elle-même, la recalculer
-- aurait touché `updated_at` sur chaque ligne — et une simple amélioration de la
-- règle aurait marqué toute la base comme modifiée, forçant une resynchronisation de
-- textes qui n'ont pas bougé d'un octet.
--
-- `rule_version` est ce qui rend les lignes périmées repérables : une ligne absente
-- ou portant un numéro ancien est à recalculer, et rien d'autre ne l'est.
CREATE TABLE text_version_fold (
  version_id    TEXT PRIMARY KEY REFERENCES text_version(id) ON DELETE CASCADE,
  fold_key      TEXT NOT NULL,
  rule_version  INTEGER NOT NULL,
  computed_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX text_version_fold_cle     ON text_version_fold(fold_key);
CREATE INDEX text_version_fold_perime  ON text_version_fold(rule_version);

-- Un texte corrigé rend sa clé fausse. Sans ce déclencheur, elle restait celle de
-- l'ancien texte et RIEN ne le disait : le compte des périmées restait à zéro, et le
-- mot nouveau devenait introuvable. Une sous-correspondance silencieuse, c'est-à-dire
-- le défaut même que la normalisation existe pour éliminer.
--
-- Effacer la ligne plutôt que la marquer : une clé absente est déjà « à recalculer »
-- pour l'indexeur, et une clé fausse ne doit pas survivre une seconde à son texte.
CREATE TRIGGER text_version_texte_change_efface_la_cle
AFTER UPDATE OF text_raw ON text_version FOR EACH ROW WHEN NEW.text_raw IS NOT OLD.text_raw
BEGIN
  DELETE FROM text_version_fold WHERE version_id = NEW.id;
END;

CREATE TABLE text_version_creator (
  version_id  TEXT NOT NULL REFERENCES text_version(id) ON DELETE CASCADE,
  person_id   TEXT NOT NULL REFERENCES person(id) ON DELETE RESTRICT,
  role        TEXT NOT NULL CHECK (role IN ('translator', 'transliterator', 'editor')),
  rank        INTEGER NOT NULL,
  PRIMARY KEY (version_id, person_id, role)
) STRICT;
CREATE UNIQUE INDEX text_version_creator_rank ON text_version_creator(version_id, role, rank);

-- Supprimer une édition laisse ses passages en place et marque ses versions
-- orphelines. Le déclencheur court AVANT la suppression, donc avant que la clé
-- étrangère ne mette `edition_id` à NULL : sans lui, on ne saurait plus distinguer
-- « édition disparue » de « jamais eu d'édition ».
CREATE TRIGGER edition_supprimee_marque_orphelins
BEFORE DELETE ON edition
BEGIN
  UPDATE text_version
     SET edition_orphaned_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE edition_id = OLD.id AND edition_orphaned_at IS NULL;
END;

-- ─── fraîcheur ────────────────────────────────────────────────────────────────
-- Une colonne nommée `updated_at` qui ne bouge pas ment, et le mensonge se découvre
-- le jour où on en a besoin — au moment de synchroniser. La condition évite de
-- réécrire une date que l'appelant a posée lui-même.
CREATE TRIGGER person_touche       AFTER UPDATE ON person       FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE person       SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER work_touche         AFTER UPDATE ON work         FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE work         SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER edition_touche      AFTER UPDATE ON edition      FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE edition      SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER passage_touche      AFTER UPDATE ON passage      FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE passage      SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER text_version_touche AFTER UPDATE ON text_version FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE text_version SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

-- ─── l'acte de citer ──────────────────────────────────────────────────────────
-- `passage_use` et non `citation` : en anglais *citation* est l'acte et *quotation*
-- le texte, alors qu'en français « citation » désigne le texte. Moche et sans piège.
--
-- Il s'ancre sur le PASSAGE : un profil « grec et traduction en regard » est un seul
-- acte de citation pour deux versions rendues, et le raisonnement survit au
-- changement d'édition alors que la traduction citée n'y survit pas.
--
-- `claim` est nullable, et ça compte : l'helléniste qui révise l'original contre sa
-- traduction n'a aucun claim à formuler.
CREATE TABLE passage_use (
  id          TEXT PRIMARY KEY,
  passage_id  TEXT NOT NULL REFERENCES passage(id) ON DELETE RESTRICT,
  claim       TEXT,
  context     TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (id, passage_id)
) STRICT;
CREATE INDEX passage_use_passage ON passage_use(passage_id);

CREATE TRIGGER passage_use_touche  AFTER UPDATE ON passage_use  FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE passage_use  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;


-- Les versions effectivement rendues, dans l'ordre. Liste vide : on retombe sur le
-- texte de base du passage. Le locator cité suit CES versions, jamais l'usage —
-- sinon la pagination repasserait par le passage et l'invariant 3 sauterait.
CREATE TABLE passage_use_version (
  use_id      TEXT NOT NULL,
  version_id  TEXT NOT NULL,
  -- Repris de l'usage pour que la base puisse EXIGER que la version rendue soit une
  -- version du passage cité. Sans cette colonne, un usage ancré sur un passage
  -- pouvait rendre la version d'un autre, et rien ne s'y opposait.
  --
  -- Ce n'est pas de la donnée de passage recopiée au sens que MOD-3 interdit : c'est
  -- une référence, qu'une fusion repointe comme les autres. Les deux clés sont
  -- différées pour qu'une fusion puisse repointer l'usage et ses versions dans la
  -- même transaction sans que l'ordre des UPDATE importe.
  passage_id  TEXT NOT NULL,
  rank        INTEGER NOT NULL,
  PRIMARY KEY (use_id, version_id),
  FOREIGN KEY (use_id, passage_id)
    REFERENCES passage_use(id, passage_id)  ON DELETE CASCADE  DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (version_id, passage_id)
    REFERENCES text_version(id, passage_id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE UNIQUE INDEX passage_use_version_rank ON passage_use_version(use_id, rank);
