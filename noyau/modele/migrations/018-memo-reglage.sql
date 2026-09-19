-- MEM-1 — le paramétrage de FSRS, dans la base plutôt que dans le code.
--
-- Pourquoi la base et non un fichier de profil, comme le rendu. Un profil typographique
-- se prête, se reçoit, s'applique à n'importe quelle base : il appartient au document
-- qu'on écrit. Les paramètres de FSRS, non — ils se réentraînent sur l'historique de
-- CETTE base, et un jeu de vingt-et-un nombres appliqué à l'historique d'un autre ne veut
-- rien dire. Ils appartiennent au corpus, donc ils voyagent avec lui, donc ils sont dans
-- la sauvegarde.
--
-- Une seule ligne, et c'est la base qui le tient : `CHECK (id = 'unique')` avec une clé
-- primaire fait qu'il ne peut pas y en avoir deux. Sans lui, une seconde ligne écrite par
-- mégarde donnerait un réglage tiré au sort par l'ordre de lecture.
--
-- Toutes les colonnes sont nullables, et ça veut dire quelque chose de précis : NULL =
-- « ce que le code propose », et non « zéro ». Un réglage qui ne fixe que la rétention
-- visée laisse les vingt-et-un paramètres à leur valeur d'origine, ce qui est le cas
-- ordinaire — personne ne réentraîne FSRS le premier jour.
--
-- CE QUE CHANGER LES PARAMÈTRES NE FAIT PAS : il ne réécrit aucune carte. La stabilité et
-- la difficulté déjà calculées restent telles quelles ; seules les révisions à venir
-- suivent le nouveau réglage. C'est voulu — recalculer tout l'historique à chaque
-- changement serait une opération lourde, irréversible, et qui déplacerait des échéances
-- qu'on avait déjà annoncées.
CREATE TABLE memo_setting (
  id                 TEXT PRIMARY KEY CHECK (id = 'unique'),
  -- Les vingt-et-un, en JSON. La forme se vérifie au chargement, pas ici : SQLite ne
  -- sait pas compter les éléments d'un tableau JSON dans un CHECK portable.
  parameters         TEXT,
  desired_retention  REAL CHECK (desired_retention IS NULL
                                 OR (desired_retention > 0 AND desired_retention < 1)),
  -- Les paliers courts, en minutes, en JSON. Une liste vide est légitime : elle veut dire
  -- « pas de palier », donc une carte qui passe en révision dès la première réponse.
  learning_steps     TEXT,
  relearning_steps   TEXT,
  maximum_interval   INTEGER CHECK (maximum_interval IS NULL OR maximum_interval >= 1),
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
