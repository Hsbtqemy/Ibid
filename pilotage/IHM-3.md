---
chantier: IHM-3
statut: interrompu
---

# IHM-3 — l'appli de bureau

**Arrêté sur** — la première appli d'essai, commit `fa20f74`, 25 décembre : la coque web dans
une fenêtre Electron, avec le choix de la base et ses menus, assemblée par `npm run appli`.

## Reste

### Éprouver
- [ ] L'appli téléchargée s'ouvre sur le Mac de l'auteur après « Ouvrir quand même »
- [ ] Une citation copiée depuis l'appli garde ses italiques dans Word
- [ ] Zotero ouvert, une notice se retrouve à la saisie depuis l'appli
- [ ] L'appli Windows s'ouvre sur un vrai Windows

### Arbitrages
- [x] Payer ou non la signature Apple — non, le 25 décembre : projet personnel, 99 $ par an
- [ ] Qui tient la base quand l'appli et le greffon Zotero sont ouverts ensemble

### Ce qui manque
- [ ] Les messages de l'écran qui conseillent une commande `npm run` disent autre chose dans l'appli
- [ ] L'océrisation se branche depuis l'appli
- [ ] L'appli signale qu'une version plus récente existe

## Contexte

Le noyau et la coque partent sans changement ni compilation : Electron 45 porte Node 24, qui
retire les types. La page n'a aucun accès à Node, et le service garde ses quatre gardes.

Une base neuve naît dans le dossier de réglages de l'appli et non dans « Documents », que
macOS peut synchroniser avec iCloud sans que le chemin le montre. Et l'appli tient sa propre
liste de bases récentes : elle ne s'empare pas d'une base de travail au premier lancement.
