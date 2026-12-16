---
passe: Le greffon Zotero
chantier: IHM-2
duree: 20 min
derniere: 2026-12-13
---

# QA — le greffon dans un vrai Zotero

Le greffon a été écrit et éprouvé sans Zotero : ses essais le chargent dans un faux, bâti
sur ce que la documentation de Zotero promet. Cette passe vérifie que le vrai tient les
mêmes promesses. Elle se joue **sur la machine de l'auteur, avec sa vraie bibliothèque**,
et dans Zotero tel qu'il est installé — pas dans une version de développement, qui
n'applique pas les bornes de version.

Avant de commencer : sauvegarder le dossier de données de Zotero n'est pas nécessaire — le
greffon n'écrit rien dans Zotero —, mais noter le numéro de version (Aide → À propos).

Le paquet se fait par `npm run greffon` ; il est dans `construit/`.

### Installer

- [ ] Outils → Greffons → Installer depuis un fichier accepte `ibid-<version>.xpi` sans avertissement de compatibilité
- [ ] Après installation, Outils montre « Recueillir mes annotations dans Ibid », en toutes lettres et non sous un identifiant
- [ ] Le panneau de droite d'un document montre une section « Ibid », avec son icône dans la barre latérale
- [ ] Sur un document, avant tout recueil, la section dit « Pas encore de base Ibid » et aucun `ibid.db` n'apparaît dans le dossier de données

### Recueillir

- [ ] Le menu ouvre une annonce qui dit combien d'annotations ont été lues et combien deviendraient des citations, et rien n'est encore écrit
- [ ] « Annuler » ne fait rien entrer : la section d'un document annoté reste vide
- [ ] « Faire entrer » dit combien de citations sont entrées, et le nombre est celui de l'annonce
- [ ] L'interface ne reste pas figée plus de quelques secondes pendant l'écriture — noter la durée et le nombre de citations
- [ ] Un second recueil n'ajoute rien : il annonce des mises à jour, pas des créations
- [ ] Un document mis à la corbeille puis recueilli est annoncé disparu, et ses citations restent dans la section quand on le restaure

### Un groupe

- [ ] Un groupe sélectionné à gauche, le menu annonce « Groupe « <nom> » » en tête, et compte les annotations de ce groupe seulement
- [ ] « Faire entrer » range ces citations à part : `npm run oublier -- --groupe <numéro> --base <dossier de données>/ibid.db` les compte, sans toucher à la bibliothèque personnelle
- [ ] Sa bibliothèque sélectionnée de nouveau, le menu annonce « dans ta bibliothèque », sans le nom du groupe
- [ ] Sous un document du groupe, la section montre les citations du groupe, et pas celles du même livre dans la bibliothèque personnelle

### La section

- [ ] Sous un livre annoté en PDF, les citations s'affichent dans l'ordre du livre, avec leur page
- [ ] La même liste s'affiche quand on sélectionne le PDF lui-même, et dans l'onglet du lecteur
- [ ] Une note de lecture portée par un surlignage s'affiche sous la citation
- [ ] Une citation en grec polytonique s'affiche avec ses accents ; une citation en hébreu se lit de droite à gauche
- [ ] Les annotations d'un EPUB entrent aussi, et s'affichent sans numéro de page

### Avec les commandes

- [ ] `npm run trouver -- --base <dossier de données>/ibid.db MOT` retrouve une citation recueillie par le greffon
- [ ] `npm run coque -- --base <dossier de données>/ibid.db` refuse pendant que Zotero est ouvert, en nommant Zotero
- [ ] Zotero fermé, le fichier `ibid.db.verrou` a disparu, et l'écran s'ouvre sur la même base
- [ ] `npm run importer -- --bibliotheque <numéro> --base <dossier de données>/ibid.db` sur la même base ne crée aucun doublon

### Désactiver

- [ ] Désactiver le greffon retire le menu et la section sans redémarrer Zotero
- [ ] Le réactiver les remet, et la section montre de nouveau les citations
