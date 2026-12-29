---
chantier: IHM-3
statut: interrompu
---

# IHM-3 — l'appli de bureau

**Arrêté sur** — une appli qui s'installe sur Mac, Windows et Linux et se passe de terminal,
25 décembre : commits `f4208d5` (installeurs, saisie rapide, « Apprendre », messages en gestes
d'écran), `ff8c819` et `6f37042`. L'intégration continue installe chaque paquet et conduit l'appli
installée ; le raccourci y est pressé pour de bon sous Windows et Linux, pas sur Mac.

## Reste

### Éprouver
- [ ] L'appli téléchargée s'ouvre sur le Mac de l'auteur après « Ouvrir quand même »
- [ ] Une citation copiée depuis l'appli garde ses italiques dans Word
- [ ] Zotero ouvert, une notice se retrouve à la saisie depuis l'appli
- [x] L'appli Windows s'ouvre sur un vrai Windows — celui de l'intégration continue
- [ ] L'installeur Windows passe SmartScreen sur la machine de l'auteur
- [ ] Sur Mac, Cmd+Maj+Y ouvre la saisie rapide par-dessus un autre logiciel, et la fermer y ramène
- [ ] Sur le Mac de l'auteur, une mise à jour se pose et Ibid se rouvre ; sinon macOS bloque le remplacement et l'appli ouvre le disque

### Arbitrages
- [x] Payer ou non la signature Apple — non, le 25 décembre : projet personnel, 99 $ par an
- [ ] Qui tient la base quand l'appli et le greffon Zotero sont ouverts ensemble

### Ce qui manque
- [x] Les messages de l'écran qui conseillent une commande `npm run` disent autre chose dans l'appli
- [ ] L'océrisation se branche depuis l'appli
- [ ] Un Mac à puce Intel : l'appli n'est fabriquée que pour les puces Apple
- [x] L'appli signale qu'une version plus récente existe, et l'installe
- [ ] Une première version publiée avec ses installeurs : sans elle, l'appli se dit toujours à jour

## Contexte

La mise à jour (commit `d9c1b10`) est écrite à la main : `electron-updater` exige sur Mac une
signature Apple. Le fichier vient des versions publiées du dépôt, et son empreinte est celle que
GitHub donne. macOS peut refuser qu'une appli non signée se remplace : d'où le repli, qui ouvre
le disque. Une version trouvée se dit dans un bandeau (`1c251e6`), que la page lit par
`/api/mise-a-jour` : elle n'a toujours aucun accès à Node.

Le noyau et la coque partent sans changement ni compilation : Electron 45 porte Node 24, qui
retire les types. La page n'a aucun accès à Node, et le service garde ses quatre gardes.

Une base neuve naît dans le dossier de réglages de l'appli et non dans « Documents », que
macOS peut synchroniser avec iCloud sans que le chemin le montre. Et l'appli tient sa propre
liste de bases récentes : elle ne s'empare pas d'une base de travail au premier lancement.

La saisie rapide lit le presse-papier au moment du raccourci et jamais avant. Elle ne tient
rien à elle : le livre et la langue repris viennent de la dernière saisie à la main, lus dans
la base. La page reçoit le texte par un événement, et n'a toujours aucun accès à Node.

Rien ici n'engage la synchronisation à venir. Une carte posée par erreur se met de côté, elle
ne se supprime pas : pas de suppression de plus à suivre d'un appareil à l'autre.
