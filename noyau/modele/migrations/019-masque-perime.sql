-- MEM-1 — un masque périme même sur une carte déjà mise de côté.
--
-- LE DÉFAUT, trouvé en conduisant la commande et non en relisant le code. Le déclencheur
-- de la migration 017 ne marquait que les cartes ACTIVES :
--
--     WHERE suspended_at IS NULL AND id IN (SELECT card_id FROM card_cloze …)
--
-- Une carte mise de côté à la main traversait donc une correction sans rien apprendre.
-- `reprendre` regardait ensuite la RAISON de la mise à l'écart — « manual », pas
-- « mask_stale » — et se dispensait de revérifier le masque. La carte revenait en séance,
-- active, avec un masque posé sur un texte qui n'existait plus :
--
--     avant       Qui suis-je ? Un homme : […] de plus.
--     après       Je suis un homme : rien […]lus, rien de moins.
--
-- Aucune erreur, aucun avis : exactement l'invalidation silencieuse que l'arbitrage sur
-- le masque existait pour interdire. Trois conditions devaient se réunir — une mise de
-- côté à la main, une correction, une reprise — et aucun essai ne les réunissait.
--
-- La correction tient en deux mots : le déclencheur ne regarde plus si la carte est déjà
-- suspendue, et `COALESCE` garde la date de la PREMIÈRE mise à l'écart, qui est la vraie.
-- La raison, elle, devient « mask_stale », parce que c'est désormais la plus grave des
-- deux et la seule qui demande un geste : reprendre une carte périmée exige de revoir son
-- masque, reprendre une carte mise de côté n'exige rien.
--
-- Un fichier de plus plutôt qu'une retouche de la 017 : une migration déjà jouée ne se
-- rejoue pas, donc corriger son fichier ne corrigerait aucune base existante.
DROP TRIGGER card_cloze_perime;

CREATE TRIGGER card_cloze_perime AFTER UPDATE OF text_raw ON text_version FOR EACH ROW
WHEN OLD.text_raw IS NOT NEW.text_raw
BEGIN
  UPDATE card
     SET suspended_at = COALESCE(suspended_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')),
         suspended_reason = 'mask_stale'
   WHERE id IN (SELECT card_id FROM card_cloze WHERE version_id = NEW.id);
END;
