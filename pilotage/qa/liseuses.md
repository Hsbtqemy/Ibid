---
passe: Les surlignages d'une liseuse
chantier: IMP-1
duree: 30 min
derniere: 2026-12-14
---

# QA — les liseuses, l'appli Kindle et Apple Books, sur de vrais fichiers

Tout l'import a été écrit machine éteinte, sur la forme publique des formats. Cette passe
est son premier contact avec le réel. Elle se joue **sur une base d'essai neuve**, pas sur
la base de travail : `--base essai-liseuse.db` partout, et l'écran lancé sur la même.

Ce qu'on cherche d'abord n'est pas un défaut de l'écran, c'est un format qui ne ressemble
pas à ce qu'on a supposé. Chaque fois qu'une ligne « non reconnue » apparaît, noter sa
forme telle que le compte rendu la donne : c'est ce qu'il faut ajouter.

### Kindle branché (My Clippings.txt)

- [ ] `npm run relever -- --clippings "<volume>/documents/My Clippings.txt"` rend des formes de métadonnées dans la langue de la liseuse, et aucun texte surligné
- [ ] `npm run recueillir -- --clippings … --langue fr --base essai-liseuse.db` annonce sans écrire : aucune entrée « non reconnue », ou leur forme est notée ici
- [ ] Les comptes (surlignages, notes, signets, limite de l'éditeur) ressemblent à ce que la liseuse montre
- [ ] Avec `--ecrire`, une citation se retrouve dans l'écran par ses mots, avec son emplacement et sa note
- [ ] Une seconde fois avec `--ecrire` : « déjà là » pour tout, rien de nouveau
- [ ] Le fichier sur la liseuse n'a pas changé de date de modification

### Kobo branché

- [ ] `.kobo/KoboReader.sqlite` se choisit dans l'écran (montrer les fichiers cachés : Cmd+Maj+. sur Mac, « Éléments masqués » sous Windows)
- [ ] `npm run relever -- --kobo …` montre une table `Bookmark` avec `BookmarkID`, `VolumeID`, `Text`
- [ ] L'annonce ne signale aucune colonne absente, ou leur liste est notée ici
- [ ] Les titres d'ouvrages sont des titres, pas des chemins `file:///mnt/onboard/…`
- [ ] Aucun fichier `-wal` ni `-shm` n'est apparu à côté de la base sur la liseuse

### L'appli Kindle (carnet exporté)

- [ ] Le carnet HTML reçu par courriel se choisit dans l'écran et nomme le bon ouvrage, avec son auteur
- [ ] Les en-têtes ne sont pas « non reconnus » ; sinon noter leur forme exacte
- [ ] S'il y a un CSV, il nomme le même ouvrage et donne le même nombre de surlignages
- [ ] Un livre déjà recueilli depuis la liseuse : ses surlignages sont « déjà là », pas doublés — sinon noter comment chacun écrit le titre
- [ ] Après le carnet, la note d'un surlignage est visible, et sa date et son emplacement Kindle n'ont pas disparu

### Apple Books, sur le Mac

- [ ] « Lire Apple Books sur ce Mac » annonce des surlignages, ou demande l'accès complet au disque pour le Terminal
- [ ] Les ouvrages portent leur titre et leur auteur, pas un identifiant
- [ ] Une annotation supprimée dans Apple Books n'entre pas
- [ ] Apple Books ouvert pendant la lecture : rien ne casse, et l'appli ne signale rien

### Choisir et corriger

- [ ] Reprendre un « My Clippings.txt » déjà importé qui porte des pages : l'annonce dit combien de citations la recevront, et « p. … · empl. … » se lit ensuite dans leur fiche
- [ ] Relire Apple Books : les livres déjà importés annoncent « recevra son auteur », et l'ont après l'écriture
- [ ] Décocher un livre et quelques surlignages : ils n'entrent pas, et reviennent à la lecture suivante
- [ ] « corriger » sur un livre neuf : le titre et l'auteur saisis sont ceux de la Bibliothèque
- [ ] « voir et corriger ses citations », après l'écriture, ouvre la Bibliothèque sur ce livre seul
- [ ] Cocher les citations de deux livres, corriger l'auteur : toutes changent, et l'écran l'avait dit
- [ ] Zotero : décocher un document ou une annotation, écrire, relire : elle est proposée de nouveau

### Suppression

- [ ] Supprimer une citation recueillie, puis recueillir à nouveau le même fichier : elle ne revient pas, et le compte rendu la compte « écartée »
- [ ] `npm run supprimer -- --ecartees --base essai-liseuse.db` la liste, et `--reprendre CLE` la fait revenir au recueil suivant
