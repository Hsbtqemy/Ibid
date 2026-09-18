-- ZOT-2 — ne pas écraser une citation corrigée à la main.
--
-- Un surlignage de PDF commence et finit là où la souris a relâché : très souvent au
-- milieu d'un mot. Le texte importé est fidèle au geste, pas citable pour autant, et la
-- première chose qu'on fait d'une citation importée est de la recouper proprement.
-- Sans trace de ce que Zotero avait donné, la réimportation suivante rendait ce travail
-- à sa forme d'origine, sans le dire.
--
-- Pourquoi une base plutôt qu'un drapeau « corrigé » : un drapeau, il faut penser à le
-- lever. Toute écriture qui ne le lèverait pas — une correction faite en SQL, une coque
-- future, un script — serait écrasée au tour suivant. En gardant ce que Zotero a dit,
-- la divergence se CONSTATE par comparaison, et elle se constate quelle que soit la
-- main qui a corrigé.
--
-- La colonne appartient bien à cette table : c'est une observation sur ce que Zotero
-- nous a transmis, au même titre que la couleur ou la position, et non une donnée du
-- domaine. `text_raw` reste ce que la citation dit — intouchable au sens de
-- l'invariant 1, qui interdit d'y appliquer une mise en forme, pas d'y rétablir la
-- phrase que le surlignage avait coupée.
ALTER TABLE zotero_annotation ADD COLUMN texte_importe TEXT;

-- Les lignes antérieures au marqueur adoptent leur texte actuel pour base. Nous n'avons
-- aucun moyen de savoir si l'une d'elles a déjà été corrigée ; les tenir toutes pour
-- corrigées ferait signaler une divergence à chaque import, sur toute la bibliothèque,
-- et le signalement ne voudrait plus rien dire.
--
-- NULL reste possible pour une ligne écrite hors de l'import : le code la traite comme
-- intouchée, c'est-à-dire exactement comme avant que ce marqueur existe.
UPDATE zotero_annotation
   SET texte_importe = (SELECT text_raw FROM text_version WHERE id = version_id)
 WHERE texte_importe IS NULL;
