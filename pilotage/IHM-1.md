---
chantier: IHM-1
statut: interrompu
---

# IHM-1 — la première coque

**Arrêté sur** — l'écran « Base » renommé « Réglages », une roue dentée dans le bandeau (demande de Hugo), commit `28ab9fa`,
29 décembre. Avant lui, le menu des bases, par noms et non plus par chemins (demande de Hugo), commit `84649be`, 29 décembre ;
la passe de Hugo reste à faire (zone « Changer de base » de `qa/refonte.md`). Avant lui, les auteurs des notices Zotero dans la liste « Auteurs » (accord de Hugo), commit `fc90e61`,
28 décembre. Avant eux, « Sans auteur », « Sans œuvre ni livre » et « sans tag » dans le volet de la Bibliothèque (demande de Hugo),
commit `d6b9204`, 28 décembre ; la passe de Hugo reste à faire (zone « Bibliothèque, barre latérale et dossiers » de `qa/refonte.md`). Avant eux, page et emplacement Kindle côte à côte dans « Modifier », commit `7a27fd1`, 28 décembre. Avant eux, le repère et le traducteur dans « Modifier », commit `642e97a`, 27 décembre. Avant eux, corriger titre, auteur, adresse, langue et livre, une à une dans « Modifier » et en lot
dans la Bibliothèque (demande de Hugo), commit `c6e01f2`, 27 décembre ; la passe de Hugo reste à faire (zone
« Choisir et corriger » de `qa/liseuses.md`). Avant lui, l'écran Travaux renommé « Chantiers », dans les libellés seulement (décision de Hugo), commit
`314fb9c`, 27 décembre ; les adresses, l'API et le schéma gardent « travail ». Avant lui, un seul écran « Ajouter » pour écrire, scanner et importer, sans onglet Importer ni
Océriser (décision de Hugo), commit `a5bd4ec`, 26 décembre, conduit dans un navigateur sans tête avec un
moteur d'essai ; la passe de Hugo reste à faire (zone « Ajouter, les trois modes » de `qa/refonte.md`).
Avant lui, la mise en forme montrée partout où une citation s'affiche, commit `6b6863a`, 26 décembre (PR 59 vers `dev`),
après sa barre sur la saisie et Modifier (`ce35157`). Avant elle,
le volet gauche en un seul arbre et les tags à son pied, comme dans Zotero,
commit `4e91b27`, 26 décembre (PR 58 vers `dev`), après la fenêtre des dossiers (`1e2e820`). Avant lui, la Bibliothèque en tableau, une colonne par champ et le tri par colonne, la barre en icônes, commit
`6ca9be5`, 26 décembre (PR séparée vers `dev`). Avant elle, éditeur, lieu et date d'un livre nommé à la main (migration 036), commit
`25dc4f0`, 26 décembre (PR séparée vers `dev`). Avant eux, la Bibliothèque au livre et à la page, allégée, commit `1a0a843`, 26 décembre (PR
séparée vers `dev`). Avant elle, la saisie d'un livre courant (livre, auteur en nom et prénom, page ; le
reste replié), commit `7fa2cd0`, 26 décembre (PR séparée vers `dev`). Avant elle, le mode sombre, commit `95066d9`,
23 décembre (PR séparée vers `dev`). Avant lui, la passe `qa/refonte.md` jouée au navigateur et ses défauts repris, commit `c80833c`,
23 décembre (PR séparée vers `dev`). Avant elle, les travaux emboîtés à l'écran, commit `dbca83c`, 16 décembre (PR
séparée vers `dev`) : la décision de CON-1 portée dans Travaux et dans la barre latérale
de la Bibliothèque. Vérifié dans un navigateur sans tête ; la passe de Hugo reste à faire
(zone « Travaux » de `qa/refonte.md`). Avant eux, les états vides de la Bibliothèque, commit `086196b`, 16 décembre (PR
séparée vers `dev`) : base vide, dossier vide, recherche sans résultat avec graphie grecque
proposée par le noyau, alerte d'index avec son bouton. Vérifiés à l'écran dans un
navigateur sans tête ; la passe de Hugo reste à faire (zone « Bibliothèque, liste » de
`qa/refonte.md`). Avant eux, l'abréviation d'une œuvre devant le lieu, commit `59d2541`, 16 décembre :
« Rép. 514 a » dans la liste, la fiche, le reçu et la référence copiée sans style ; l'index
des passages cités garde le lieu nu. Avant lui, l'écran Réviser refait d'après la maquette, commit `cac5db2`, 16 décembre :
le compte par mode en tête, le filtre « travail » (calculé dans le noyau), la barre de
progression, Espace et 1 à 4 au clavier, et la fin de séance qui dit quand tombe la
suivante. Éprouvé dans un navigateur sans tête sur une base d'essai. Avant lui, l'écran
Importer refait d'après la maquette, commit `80e2a71`, 16 décembre :
cinq cartes, l'annonce en table ouvrage par ouvrage (langue par livre, « Rattacher » à la
notice Zotero suggérée, surlignages d'un ouvrage dépliés), et Zotero relu depuis l'écran
avec l'état « Zotero ne répond pas ». Éprouvé dans un navigateur sans tête, sur un faux
Zotero seulement pour la relecture. Avant lui, le recueil d'un groupe depuis le greffon,
commit `ec19ce8`, 16 décembre :
le recueil lit la bibliothèque sélectionnée dans Zotero (`bibliothequeVisee`, par
`Libraries.get().libraryType` et `Groups.getGroupIDFromLibraryID`) et range un groupe sous
« groups/ID ». Éprouvé sur le faux Zotero seulement : les deux appels de Zotero restent à
voir dans le vrai, section « Un groupe » de `qa/greffon.md`.

## Reste

### Arbitrages
- [x] Trancher quelle coque vient en premier
- [x] Trancher quel geste le premier écran sert
- [x] Trancher si la coque sait importer, ou si l'import reste en ligne de commande — À TERME, TOUT DEPUIS L'ÉCRAN
- [x] Trancher ce qui se passe quand la base est ailleurs que dans le dossier courant — LE SERVICE L'OUVRE PAR SON CHEMIN ABSOLU, depuis le bandeau ; tranché le 15 décembre
- [x] Trancher si « un seul écrivain » vaut aussi contre les commandes du noyau, ou seulement contre une seconde coque

### La couture
- [x] Le noyau reste le seul écrivain : aucune requête SQL ne part de l'écran
- [x] La couture est une surface d'appel testable sans navigateur
- [x] Chaque route de la couture est éprouvée, facettes comprises — testable et testé ne sont pas le même mot
- [x] Une seconde instance sur la même base est refusée, et le dit
- [x] L'écran ne porte aucune décision : tout ce qui se décide se décide dans le noyau

### L'écran
- [x] Chercher par les mots, par tag, par collection et par langue, dans le même écran
- [x] Un résultat se lit avec sa source, son adresse et sa page
- [x] Une citation se copie, prête à coller dans Word, avec sa référence
- [x] Une version en hébreu s'affiche dans le bon sens, et se colle dans le bon sens
- [x] Le grec polytonique et l'hébreu ponctué s'affichent sans fonte à installer
- [x] L'écran s'ouvre et fonctionne sans aucun accès au réseau

### Ce que la couture doit refuser
- [x] Un champ qu'une route ne LIT pas est refusé, sur les sept routes et non sur trois
- [x] Un booléen ne se devine pas : « oui » ne vaut pas `true`, et ferait le contraire
- [x] Ce que l'écran dit de la provenance d'une océrisation ne passe pas — il était ignoré
- [x] Le rôle d'une version se contrôle dans le noyau, donc aux deux portes à la fois

### Ce que la coque n'a pas le droit de faire
- [x] Une liste bornée montre son total, toujours, et dit qu'elle est bornée
- [x] L'avertissement d'index périmé est visible à l'écran, pas seulement en console
- [ ] Ce qui est approchant s'annonce comme tel et ne se mêle jamais à une liste exhaustive — rien d'approchant n'existe encore, la case garde l'avenir
- [x] Aucune mise en forme typographique n'est refaite en CSS : le rendu vient du noyau
- [x] La feuille ne DÉFAIT pas non plus ce que le noyau a produit — les vers gardent leurs lignes
- [x] Les fichiers de l'écran se parsent dans la suite, sans qu'il faille un navigateur
- [x] Un saut de ligne de `text_raw` s'affiche : les quatre écrans le portent, REN-1 ayant tranché

### Ce que la passe du 22 septembre a ajouté
- [x] Les cinq champs ajoutés aux deux écrans répondent pour de bon, dans un navigateur
- [x] Ce que le formulaire promet de garder, il le garde ; ce qu'il promet d'effacer, il
      l'efface ; et un refus n'efface rien
- [x] Un refus lu à l'écran ne nomme pas une option de ligne de commande — sauf une ligne
      `npm run`, qui est un vrai remède
- [x] Un refus du noyau devient une réponse, jamais une sortie du service — par le TYPE
      et non par une liste que chaque route recopie
- [x] Les quatre routes qui écrivent sont passées avec douze corps fautifs, une à une
- [x] Un message de refus ne s'ouvre pas sur une option de ligne de commande
- [x] Une seule fonction lit les éditions : l'écran et le noyau ne la tiennent plus chacun
- [x] La couture n'envoie au formulaire que les champs qu'il lit
- [x] La phrase de la liste vide vit dans `vue.js`, et non en un exemplaire par écran

### Ce que la passe adverse a ajouté
- [x] Rendre une citation ne dépend plus de l'index de recherche
- [x] Deux bases ouvertes en même temps ne se chassent plus l'une l'autre
- [x] Le compte parle de ce qui est affiché, et non de la dernière page reçue

### Ce que la pose de l'écran a ajouté
- [x] Le jeton passe au cookie : sans lui, la page se chargeait sans un seul de ses gestes
- [ ] Éprouver un écran demande un navigateur — décider si le dépôt en adopte un, et lequel

### Ce que la pose de la couture a ajouté
- [x] Un `Host` qui n'est pas le nôtre est refusé — sans quoi les trois autres mesures tombent
- [x] Un verrou abandonné par un processus mort se reprend, au lieu de condamner la base
- [x] Un verrou d'avant le démarrage de la machine ne tient personne, et le refus dit quel fichier effacer
- [x] Le chemin d'un fichier servi ne sort pas du dossier public

### Les deux verbes, à l'écran
- [x] Chercher, lire et copier une citation, avec sa référence
- [x] Réviser : la carte due, son verso, la note — et c'est la coque qui écrit
- [x] Saisir une citation, avec sa langue, sa page et son adresse dans l'œuvre
- [x] Ce que l'écran rend d'une saisie est RELU dans la base, clé de tri comprise
- [x] Le reçu porte le sens d'écriture, et ne survit pas à l'appel suivant
- [x] Océriser depuis l'écran : la page, le texte proposé, le passage qu'on coupe — sans éditeur de texte
- [x] La page reste sous les yeux pendant qu'on coupe, et le service n'en garde rien
- [x] La provenance d'une océrisation vient de la lecture gardée, jamais de ce que l'écran raconte
- [x] Ajouter une version — traduction, translittération — à un passage déjà saisi
- [x] Recueillir les surlignages d'une liseuse depuis l'écran : annoncer, puis faire entrer — l'appareil se lit au fichier
- [ ] Importer un EPUB, un PDF depuis l'écran — aucun import de ces formats n'existe encore dans le noyau
- [x] Ranger une citation dans une collection, et la classer, depuis l'écran
- [x] Voir sous une citation où elle est déjà citée, et retirer un usage : l'annonce d'abord, l'écriture au second clic
- [x] Le traducteur entre par les deux formulaires et par le geste d'ajout de version, et le reçu le relit

### Un service local est un service
- [x] Le service n'écoute que sur la boucle locale
- [x] Une page web quelconque ne peut pas parler au service
- [x] Le service ne démarre pas sans que l'utilisateur l'ait lancé, et s'arrête avec lui

### La refonte des écrans, d'après la maquette validée le 14 décembre
- [x] Les dossiers, dans le noyau puis à l'écran — `docs/2026-12-14-ecrans.md`, §2, schéma validé ; Hugo les veut en premier
- [x] « Toute la base » se liste à l'écran — le noyau la rend quand on la demande en toutes lettres (`tout`), et refuse toujours un prédicat vide
- [ ] Glisser une citation sur un dossier — le geste existe sous chaque citation, pas encore au glisser
- [x] Le changement de base depuis le bandeau, après les dossiers — sur place, tranché par Hugo le 15 décembre
- [x] La Bibliothèque : barre latérale, fiche, bascules « texte entier » et « en regard » — premier tour, ce qui manque est ci-dessous
- [ ] Bibliothèque, Parcourir : « Livres et éditions » groupés par œuvre, et « Provenance »
- [x] Bibliothèque, Parcourir : ce qui n'a ni auteur, ni œuvre ni livre, ni tag
- [x] Bibliothèque, Parcourir : « Auteurs » donne aussi les auteurs des notices Zotero, que la colonne « auteur » montrait seule
- [ ] Bibliothèque, Vues : Sans source, À réunir, Entrées cette semaine
- [ ] Bibliothèque, fiche : « et la ranger dans le travail en cours » et « Apprendre » — le travail en cours est à écrire, Apprendre attend MEM
- [ ] Les intitulés de la barre latérale en petites capitales, comme la maquette — trancher contre `style.test.ts`, qui interdit à la feuille de toucher à la casse
- [x] La saisie refaite : champs qui grandissent, « Classer », aperçu pour citer, « à vérifier » à la main — mode « je tape le texte » ; ce qui manque est ci-dessous
- [x] Saisie, mode « Scanner » dans le même écran, avec tout le formulaire
- [ ] Saisie, le livre en liste de choix à trois groupes (déjà dans Ibid, dans Zotero, à la main) — attend la route de recherche Zotero
- [ ] Saisie, l'encadré « s'affichera Il. I, 1–7 · ordre du texte : 1.1 → 1.7 » avant d'enregistrer, et « déjà sur cette œuvre » sous les tags
- [x] Ce que la saisie propose sans l'appliquer : doublon probable, défauts de PDF, langue reconnue
- [ ] Doublon dans une autre langue, sur la même œuvre et la même adresse : « c'en est la traduction », vers l'écran Réunir
- [ ] « Voir où » montre des extraits des défauts ; les souligner dans le texte même demanderait un autre champ que `textarea`
- [x] Agir sur plusieurs citations, en une transaction — cases, barre, panneau du lot ; ce qui manque est ci-dessous
- [ ] Lot : « Rattacher à un livre de Zotero… » — attend la recherche de notice Zotero
- [ ] Lot : « Apprendre les N » — attend MEM
- [ ] Lot : suggestions de tags sous « ajouter un tag » — aujourd'hui la liste de tous les tags, sans choix
- [x] Modifier une citation, version par version — l'écran 10 ; ce qui manque est ci-dessous
- [ ] Modifier : changer l'œuvre, l'auteur et l'endroit — « Référence » les montre sans les modifier
- [ ] Modifier : « détacher la traduction (elle redevient une citation à part) » — à écrire, MOD-3
- [ ] Modifier : « voir la carte » depuis le bandeau des cartes à refaire
- [x] La page des tags — l'écran 11 ; ce qui manque est ci-dessous
- [x] Tags : le glisser au clavier — Ctrl+X sur un tag, Ctrl+V sur un nœud ; l'arbre a les flèches
- [x] La page d'une œuvre — l'écran 12 ; ce qui manque est ci-dessous
- [ ] Œuvre : les autres noms servent aussi à la recherche — ils sont enregistrés, pas encore cherchés
- [ ] Œuvre : « ou aller à « 518 » », « tout déplier », « les 32 autres du livre VII »
- [ ] Œuvre : « pas de traduction · l'ajouter » et « leur donner une adresse, une à une » — attendent un geste d'adresse dans « Modifier »
- [ ] Œuvre : « + un livre de cette œuvre », « Exporter l'index de cette œuvre », « Apprendre le livre VII »
- [ ] Barre latérale : « Auteurs et œuvres › Platon › La République » en arbre — aujourd'hui deux listes
- [x] La barre d'onglets sur téléphone — ce qui manque est ci-dessous
- [x] Onglets : « Travaux » dans la barre — entre Bibliothèque et le (+)
- [x] L'écran Base et sauvegarde — l'écran 6 ; ce qui manque est ci-dessous
- [ ] Base : « Les voir » sous les citations muettes, « relire les annotations » Zotero et « Ajouter un style .csl… » — l'écran montre, il ne lance pas encore ces trois gestes
- [x] L'écran Travaux — l'écran 5, liste à plat ; ce qui manque est ci-dessous
- [x] Travaux : la relecture d'un .docx — « Citées », « Peut-être citées — à confirmer » à part, « absentes d'Ibid »
- [x] Travaux : « copiée le 12 déc., pas encore dans le document » — migration 033, posée par « copier pour citer » sur la carte ; une copie depuis la Bibliothèque ne dit pas pour quel travail
- [x] Travaux : garder la relecture au-delà de la session, et « C'est elle » en base — migration 034
- [x] Travaux : « en saisir une citation » préremplit le travail et le livre absent — la notice si le document la désigne, sinon le titre à chercher
- [x] Travaux : les travaux emboîtés (thèse › chapitre) — liste en arbre, ariane, « + Sous-travail », « ranger sous », chapitres ordonnables, export avec les sous-travaux
- [ ] Travaux : glisser un travail sur un autre dans la liste pour l'y ranger — aujourd'hui par le menu « ranger sous »
- [x] Travaux : la note du travail et son renommage à l'écran — en place, au clic sur le nom et sous lui
- [x] Trancher si la saisie interroge Zotero en direct — OUI, quand Zotero répond ; l'écran reste utilisable sans lui
- [x] La recherche de notice Zotero à la saisie, sur une route à part de `/api/saisie` — ce qui manque est ci-dessous
- [x] Notice Zotero : une base qui n'a jamais rien importé reçoit son numéro de bibliothèque à l'écran Base
- [x] Notice Zotero : les bibliothèques de groupe — cherchées à la saisie ; le type est une colonne (migration 032)
- [x] Groupes Zotero : l'import des annotations d'un groupe — `importer --groupe ID`, portée « groups/ID »
- [x] Groupes Zotero : le recueil depuis le greffon — la bibliothèque sélectionnée ; à voir dans un vrai Zotero (`qa/greffon.md`)
- [ ] Notice Zotero : choisir une notice crée son œuvre d'après le titre, même si l'œuvre tapée existe déjà — à rapprocher avec la fusion d'éditions (MOD-3)
- [x] « Ajouter » : écrire, scanner, importer sous un seul bouton
- [x] Ajouter sur iPad et téléphone : ce qui reste fixé, ce qui défile, textes raccourcis — vérifié au navigateur ; Safari reste à voir (`qa/refonte.md`)
- [x] Les autres écrans sur iPad et téléphone : onglets du téléphone revenus en bas, liste qui défile sous ses noms de colonnes, volet qui se ferme, textes raccourcis
- [ ] Réviser : créer des cartes depuis l'écran — elles ne se créent encore qu'en ligne de commande
- [ ] Scanner : prendre plusieurs passages de la même page — une lecture ne s'enregistre aujourd'hui qu'une fois
- [ ] Base : dire comment installer la lecture de page sans commande à taper
- [x] Importer, Réviser et Océriser prennent le bandeau commun — ils gardaient l'ancien, sans Travaux ni Base
- [x] Importer refait d'après la maquette — l'écran 2 : cartes de source, annonce en table, barre collée ; ce qui manque est ci-dessous
- [ ] Importer : la source « aucune · choisir… » — rattacher un ouvrage à n'importe quelle édition, pas seulement à la notice suggérée
- [ ] Importer : relire un groupe Zotero depuis l'écran — la carte relit la bibliothèque de la base ; un groupe passe par le greffon ou `--groupe`
- [x] Réviser refait d'après la maquette — l'écran 5 : compte par mode, filtre par travail, barre de progression
- [ ] Bandeau : la pastille des cartes dues sur « Réviser » à pleine largeur — elle n'existe que dans la barre d'onglets du téléphone
- [x] États vides — l'écran 8 : base vide, dossier vide, travail vide, recherche sans résultat ; la graphie grecque proposée vient du noyau (`noyau/recherche/graphie.ts`), à part de la liste ; l'index en retard a son bouton « Indexer maintenant »
- [ ] Erreurs de l'écran 8 hors Importer (base déjà ouverte, base introuvable) — à reprendre d'après la maquette ; Zotero fermé et fichier refusé sont faits dans Importer
- [ ] Le compte du bas de la barre latérale (« 0 dossier(s) ») ne suit pas la création d'un dossier avant rechargement
- [x] Œuvre : l'abréviation s'écrit devant le lieu (« Rép. 514 a ») et dans la référence copiée sans style — jamais deux fois ; l'index des passages cités garde le lieu nu
- [x] La passe `qa/refonte.md` jouée au navigateur sur une base d'essai le 23 décembre, et ses défauts repris — les cases de la passe restent à Hugo
- [x] L'audit noté d'impeccable, le 23 décembre — de 14 à 17 sur 20, commit `8c28d25`
- [x] Mode sombre — d'après le système ou au choix dans Base, commit `95066d9`
- [x] Mode sombre : la teinte — noir profond, choisie par Hugo sur captures le 23 décembre
- [x] Mise en forme : italique, gras, « je souligne », surlignage à la saisie et dans Modifier, montrés partout ; le collage garde l'italique et le gras de Word
- [x] Mise en forme : aussi dans « + autre version » de la fiche, Océriser, le reçu, le doublon signalé et la section Ibid de Zotero
- [ ] Éprouver les écrans avec un vrai lecteur d'écran — seul le contrôle automatique est passé
- [ ] Modifier : quitter l'écran avec des changements non enregistrés ne prévient pas
- [ ] À voir sur la machine de Hugo : vrai Zotero, vraies liseuses, collage et index dans Word, moteur d'océrisation, vrai téléphone
- [ ] Œuvre : avec un style CSL, la référence copiée ne porte pas le lieu dans l'œuvre du tout — CSL ne connaît que la page ; à trancher avec REN

## Ce que la passe du 21 septembre a appris sur la couture

Quatre défauts, et trois sont la même chose vue de trois côtés : **une règle qui tient
d'un côté du noyau et pas de l'autre.** Le rôle d'une version était contrôlé par la ligne
de commande et pas par la couture ; un champ inconnu était refusé au terminal et accepté
à l'écran ; une forme à trier donnée s'appliquait dans un module et se jetait dans deux
autres.

La leçon n'est pas « vérifier les deux côtés » — c'est **que la règle n'a rien à faire aux
portes**. Chaque fois, le correctif juste a été de la descendre dans le noyau, où les deux
portes l'héritent sans qu'on y pense. Une liste de rôles tenue par la commande était déjà
une seconde copie.

**Et une garantie s'est renforcée en tombant.** Un essai vérifiait qu'un écran prétendant
un autre moteur d'océrisation ne dictait pas la provenance, parce que ce qu'il disait était
ignoré. La demande est maintenant refusée : l'ancienne garantie était « ce mensonge ne sert
à rien », la nouvelle est « ce mensonge ne passe pas ». Un envoi ignoré laisse son auteur
croire qu'il a posé quelque chose — c'est la famille de défauts du dépôt, du côté de la
couture cette fois.

## Contexte

Onze commandes existent, et elles ont fait leur travail : elles ont permis d'éprouver le
noyau avant qu'aucun écran n'existe, et plusieurs défauts trouvés cette semaine l'ont été
parce qu'une commande rendait visible ce qu'une fonction taisait. Elles ne sont pas une
coque pour autant — elles importent le noyau directement, et une interface ne peut pas
faire ça.

Le produit a deux publics et deux verbes sur le même objet : *mémoriser* et *citer*. Le
noyau ne sert aujourd'hui que le second, de bout en bout. C'est donc lui que le premier
écran sert, et `MEM` reste devant nous.

## Décisions du cadrage

**Une coque web locale, servie sur `127.0.0.1`.** Le noyau tourne tel quel : même runtime,
même `node:sqlite`, aucun portage, aucune chaîne de compilation. Et l'écran hérite d'un
moteur de texte de premier ordre, ce qui n'est pas un confort dans ce projet précis : le
grec polytonique, l'hébreu ponctué, le bidi et les retraits de bloc sont le cœur de ce
qu'on affiche, et ce sont exactement les choses qu'un terminal rend mal.

La note de runtime autorisait déjà ce chemin — « le service local sur la boucle locale
résout le greffon de bureau ». Ce qu'elle disait aussi, et qui vaut d'être redit : il ne
résout rien du mobile. Ce n'est donc pas une réponse à tout, c'est la première coque.

Et il y a un précédent dans cette maison : `pilote` est exactement cela — un service local,
une page sur `localhost:4123`, sans chaîne de compilation. Ce qui marche pour le journal
marche pour la base.

**Ce n'est pas le serveur distant que le local-first interdit.** La distinction n'est pas
un jeu de mots : le fichier ne quitte pas la machine, personne d'autre n'y accède, et
l'utilisateur peut débrancher le réseau sans rien perdre. Un service qui écoute sur la
boucle locale reste néanmoins **un service**, avec ce que ça implique, et qui est traité
plus bas.

**Ni Electron ni greffon maintenant, et aucun des deux n'est fermé.** L'écran étant du
HTML, un Electron ultérieur l'emballe sans le réécrire. Le greffon, lui, est le plus cher
des trois : runtime Gecko, ni `node:sqlite`, ni `node:test`, ni retrait de types — il
demande une chaîne de compilation, un adaptateur de stockage, et FTS5 y est toujours
inconnu. Il vaudra son prix quand la lecture aura été éprouvée ; pas avant.

**Aucun cadre, aucune chaîne de compilation.** HTML, CSS et JavaScript de module, servis
tels quels. C'est le style du dépôt — une dépendance d'exécution en tout et pour tout —,
et c'est ce qui permet qu'un écran écrit ce mois-ci s'ouvre encore dans cinq ans. Un cadre
d'interface est le composant qui vieillit le plus vite du lot.

**Le noyau reste le seul écrivain.** L'écran n'ouvre pas la base : il parle au processus
qui la tient. C'est la règle d'architecture prise à MOD-1, et une page qui ouvrirait le
fichier en parallèle la casserait sans qu'aucune erreur ne se produise — SQLite sait gérer
deux écrivains, mais nos invariants, eux, vivent dans le noyau et pas dans le fichier.
Conséquence directe : lancer une seconde fois le service sur la même base doit être refusé,
et le port sert de verrou.

**La couture vit dans `coques/`, jamais dans `noyau/`.** Un service HTTP est une interface,
et `noyau/` n'importe rien de `coques/`. Le noyau ne connaîtra donc jamais `node:http` —
ce qui est aussi ce qui le garde chargeable dans un greffon, où ce module n'existe pas.

**L'écran ne porte aucune décision.** Tout ce qui se décide — ce qui est exhaustif, comment
un locator s'annonce, où vont les insécables, quel texte est le texte de base — se décide
dans le noyau et se teste sans navigateur. La coque affiche. C'est une règle
d'architecture et une règle de testabilité à la fois : ce qui ne vit qu'à l'écran n'est
couvert par rien.

**La typographie ne se refait pas en CSS.** REN-1 produit le rendu selon un profil ; une
règle d'espacement réécrite en feuille de style donnerait deux résultats différents pour la
même citation selon qu'on la lit ou qu'on la colle, et c'est `text_raw` qu'on finirait par
soupçonner. La feuille de style met en page, elle ne compose pas.

**L'invariant 7 est une affaire d'écran autant que de requête.** `chercher` rend déjà un
total exact, une troncature déclarée et un avertissement séparés, précisément pour qu'aucune
coque n'ait à les confondre. Un écran qui affiche vingt lignes sans dire qu'il y en a trois
cents ment, même si la requête, elle, disait vrai. La règle se coche ici parce que c'est ici
qu'elle peut être violée.

**Rien ne se charge depuis le réseau.** Ni fonte distante, ni bibliothèque sur un CDN. Une
application local-first qui affiche mal quand le wifi tombe n'est pas local-first, et une
fonte distante dit à un tiers quand et combien on travaille.

**Le presse-papier est un gain propre à ce choix.** L'interface presse-papier d'un
navigateur écrit simultanément du HTML et du texte brut — ce que REN-1 exige, et ce qu'une
coque de terminal ne peut pas faire. Elle demande un contexte sécurisé, et `127.0.0.1` en
est un.

## Ce que la pose a appris, le 19 septembre 2026

**Le cadrage avait nommé trois mesures ; il en fallait une quatrième.** Rien n'empêche un
attaquant de faire pointer `mechant.example` vers 127.0.0.1. Le navigateur envoie alors
nos requêtes avec `Host: mechant.example`, et considère la réponse comme venant de
`mechant.example` — donc la page de l'attaquant peut la LIRE, origine identique à la
sienne. Ni le jeton ni la vérification d'origine n'y font quoi que ce soit : c'est le
réattachement de nom de domaine, et la seule parade est de refuser un `Host` qu'on ne
reconnaît pas. Elle défait les trois autres si on l'oublie.

**Le port ne suffisait pas comme verrou.** Il attrape « le même service relancé deux
fois » et laisse passer « le même service lancé deux fois sur des ports différents », qui
est exactement ce que fait quelqu'un qui a oublié la première fenêtre. D'où un fichier de
verrou à côté de la base, qui porte le pid et le port — un refus actionnable nomme
l'autre service. Et un verrou abandonné par un processus mort se reprend : sans ça, une
coupure de courant rendrait la base inouvrable jusqu'à ce que quelqu'un devine qu'il faut
effacer un fichier.

**Le jeton passe par un en-tête, pas par l'adresse.** Un en-tête rend la requête non
simple, donc soumise à une vérification préalable qu'aucune page tierce ne franchira.
L'adresse ne le porte que pour l'ouverture de la page — le seul moment où le navigateur
n'a pas encore notre code — et la page l'efface de la barre d'adresse aussitôt.

**Les essais passent par des requêtes brutes et non par `fetch`.** `Host` est un en-tête
interdit côté client : `fetch` le laisse tomber en silence, et l'essai qui croyait
éprouver la quatrième mesure ne l'éprouvait pas. Un essai qui ne peut pas mentir ne
vérifie rien.

## Ce que le navigateur a trouvé, le 19 septembre 2026

**Le jeton cassait les sous-ressources**, et rien ne pouvait le montrer sans navigateur.
Un navigateur va chercher la feuille de style et les modules TOUT SEUL, et n'y met aucun
en-tête : ils partaient donc sans jeton et se faisaient refuser en 403. La page s'affichait
nue, sans un seul de ses gestes. `curl` ne l'avait pas vu et ne pouvait pas — il ne demande
que ce qu'on lui nomme.

Le jeton passe désormais aussi par un cookie, posé à l'ouverture de la page.
`SameSite=Strict` est ce qui le rend sûr : un navigateur ne l'attache jamais à une requête
partie d'un autre site, donc la page tierce qui atteint le port n'en profite pas.

**Ce qui a été vérifié en ouvrant Chromium**, et non affirmé : l'hébreu s'affiche en `rtl`
calculé et le grec polytonique se rend sans fonte à installer ; la page ne fait AUCUNE
requête hors de son origine ; le presse-papier porte les deux formes à la fois, guillemets
et insécables compris. Aucune de ces quatre cases ne pouvait se cocher autrement.

**Et une question que ça pose au dépôt.** Cette vérification s'est faite avec un navigateur
installé sur la machine de développement, hors du dépôt : elle ne se rejoue pas, et
l'intégration continue ne la voit pas. Adopter un pilote de navigateur serait la première
dépendance lourde d'un projet qui n'en a qu'une — c'est un arbitrage, il est ouvert, et il
appartient à INF-1 autant qu'ici.

## Ce que la passe adverse a trouvé, le 19 septembre 2026

Quatre défauts, et les deux premiers ne se voient qu'en SE SERVANT de l'écran — pas en le
relisant.

**L'écran pouvait lister une citation qu'il refusait ensuite de copier.** Le rendu lisait
la citation à travers l'index de repli, alors qu'une recherche par tag ou par collection ne
le touche pas. Index périmé : la citation s'affiche, et « Copier » répond « pas indexée ».
Rendre une citation n'a aucune raison de dépendre de l'index de RECHERCHE — deux choses
différentes que le chemin d'accès avait liées sans qu'on le décide.

**Deux bases ouvertes en même temps se cassaient l'une l'autre.** Un cookie ignore le
port : la seconde écrasait le cookie de la première, et y revenir donnait un 403. Or le
verrou autorise expressément deux bases distinctes — il n'interdit que deux services sur la
MÊME base. Une thèse et un cours côte à côte, c'est-à-dire l'usage ordinaire. Le nom du
cookie porte désormais le port ; ça ne le rend pas moins partagé, rien ne le peut en HTTP,
mais ça l'empêche d'être écrasé.

**La phrase du compte parlait de la dernière page à qui regardait la liste entière.**
L'écran empile les pages : vingt-six lignes affichées, et « celles-ci vont de la 21e à la
26e » écrit dessous. L'invariant 7 ne se joue pas seulement sur le total — il se joue sur
l'accord entre ce qu'on montre et ce qu'on en dit.

**Et une garde renforcée**, sans défaut atteignable aujourd'hui : la vérification du
dossier public comparait un préfixe sans séparateur.


## Un service local est un service

Ce point n'est pas une précaution d'usage, et c'est la raison pour laquelle il a sa propre
zone de cases.

Un service qui écoute sur la boucle locale est joignable par **tout ce qui tourne sur la
machine** — et, ce qui surprend toujours, par n'importe quelle page web ouverte dans le
navigateur : rien n'empêche un site quelconque d'envoyer une requête à `127.0.0.1`. Sur une
machine de campus, partagée ou administrée par d'autres, ce n'est pas une hypothèse
d'école.

Trois mesures, à décider ensemble et non à la pièce : n'écouter que sur la boucle locale et
jamais sur `0.0.0.0` ; exiger un jeton tiré au démarrage, que seule l'adresse ouverte par
la commande porte ; et refuser toute requête dont l'origine n'est pas la nôtre. Les trois
sont bon marché et se posent une fois. Aucune ne se rattrape après coup, parce que ce qu'on
protège ici, c'est vingt ans de lectures.

Voir `docs/2026-09-19-coque-web-locale.md`.

## Ce que ce chantier ne fait pas

**L'import reste en ligne de commande pour l'instant**, et c'est un arbitrage qui reste
ouvert plus haut. Il s'annonce avant d'écrire, il touche à des mots dont il faut savoir de
qui ils sont, et sa sortie textuelle est déjà ce qu'il faut lire. Le porter à l'écran
demande de reproduire cette prudence, et ça ne se fait pas en passant.

**Ni MEM ni le mobile.** L'étudiant et la révision sont l'autre moitié du produit ; ils
demandent FSRS, des cartes et un ordonnancement qui n'existent pas. Les cadrer ici aurait
été cadrer deux chantiers sous un seul nom.

**Pas de synchronisation.** Une seule machine, un seul fichier. Le jour où le mobile
arrivera, ce sera le vrai sujet, et il ne se règle pas dans une coque.

## Le verrou, repris le 19 septembre 2026

Il distinguait un processus vivant d'un processus mort par son pid, et c'était déjà la
bonne question — mais il en manquait une, celle qui compte après une coupure de courant :
**le processus qui a posé ce verrou a-t-il seulement survécu à l'extinction ?**

Le cas se produit tout seul, sans que personne s'y prenne mal. Une coupure laisse le
fichier de verrou en place ; au redémarrage, les pid repartent bas ; le numéro écrit dedans
appartient alors à un processus du système, bien vivant. Vérifié avec le pid 1 : la base
devient inouvrable **pour toujours**, et le refus nomme `init` en renvoyant l'utilisateur
vers un port où personne n'écoute.

Un verrou antérieur au démarrage de la machine ne tient donc personne, quoi qu'en dise son
pid. **Le prix est assumé et écrit dans le code** : une horloge qui recule de plus que
l'uptime — une correction brutale, pas une dérive — ferait reprendre un verrou vivant. On
échange un refus définitif contre une reprise indue et rarissime, dans ce sens-là et pas
dans l'autre.

Deux corrections de moindre portée dans la foulée. Le refus **nomme le fichier à effacer** :
sans lui, un refus qu'on juge injustifié n'a aucune issue, personne ne devinant qu'un
fichier tient la base ni lequel. Et la reprise d'un verrou abandonné tolère qu'il ait déjà
disparu — deux services démarrant ensemble reprennent le même verrou mort, et le second
échouait sur une erreur brute au lieu de reprendre sa boucle.

**Ce qui reste ouvert, et qui est un arbitrage, pas un défaut.** Seule la coque prend le
verrou. Aucune commande du noyau ne le consulte : `citer`, `importer --ecrire`, `corriger`,
`supprimer`, `classer`, `indexer`, `oublier --ecrire`, `sauvegarder --depuis` écrivent dans
la base pendant que la coque est ouverte. Le module s'appelle « un seul écrivain » et
n'exclut en fait qu'une seconde coque. Ou bien la promesse est trop large, ou bien le
mécanisme est trop étroit — et trancher engage l'usage réel, puisque garder la coque
ouverte en important depuis un terminal est exactement ce qu'on fait. Chaque processus étant
du noyau, les invariants tiennent dans chacun ; ce qui n'est pas sérialisé, ce sont les
gestes qui lisent puis écrivent à deux temps.

**Une fenêtre connue, laissée telle quelle.** Entre la création du fichier de verrou et
l'écriture de son contenu, un second service le lirait vide et le prendrait pour abandonné.
Elle dure quelques microsecondes, dans le même tour de boucle ; la refermer demanderait de
faire tenir un verrou illisible pendant un délai, c'est-à-dire d'introduire une heuristique
de temps plus difficile à tenir que le risque qu'elle retire.

## La couture était testable, et à moitié testée

La passe suivante est allée voir ce que la couche entre l'écran et le noyau permettait
vraiment. Elle n'a rien trouvé de cassé — et le résultat est ailleurs.

**Trois routes sur six n'étaient touchées par aucun essai** : `/api/concepts`,
`/api/collections`, `/api/styles`. Ce sont précisément celles que l'écran demande à chaque
ouverture. Les essais de service couvraient le transport et deux routes ; ceux de vue
couvraient les phrases. Entre les deux, deux cents lignes qui décident ce que l'écran a le
droit de demander, et rien.

**La case disait vrai, et c'est ce qui l'a protégée.** « La couture est une surface d'appel
testable sans navigateur » : c'est exact, `traiter` est une fonction de requête à réponse.
Testable et testé ne sont pas le même mot, et une case qui énonce une propriété de la
CONCEPTION se lit comme une propriété vérifiée du code. Troisième fois cette semaine, après
la sauvegarde — éprouvée de part en part en mémoire, jamais sur le disque — et le compteur
de synchronisation, dont l'essai prouvait le client et pas l'outil.

**Ce qui est fixé maintenant**, et qui ne l'était que par la lecture :

Le compte affiché à côté d'un tag est celui que le clic dessus rend, thésaurus compris —
cinq pour le parent, trois pour l'enfant. Un nombre qui ne serait pas celui de la liste
qu'il ouvre ferait douter de la liste, pas du nombre. L'invariant 7 vit autant dans cette
concordance que dans le total d'une page.

La pagination ne saute ni ne répète aucune citation : éprouvé à trois tailles de page sur
vingt résultats, en comparant l'ensemble parcouru à l'ensemble complet. **Une page qui
saute une ligne est la sous-correspondance parfaite** — rien ne manque à l'écran, le total
est juste, et une citation n'est jamais atteignable. C'était l'hypothèse de départ de la
passe, et elle était fausse : la page borne les PASSAGES et rend une ligne par passage, si
bien que le pas de l'écran et celui du noyau comptent la même chose. La chose était déjà
juste, elle n'était pas tenue.

Une liste bornée le dit, une entière ne le dit pas. Un refus est nommé. Une recherche vide
est un résultat et non une erreur. Une référence à ce qui n'existe pas s'annonce, au lieu
de rendre une liste vide qu'on prendrait pour un fait.

**Mesuré, et laissé tel quel.** Les facettes comptent en construisant les objets pour en
prendre la longueur : trois cents tags et trois mille citations donnent 42 ms, trois grosses
collections 70 ms. C'est du N+1 franc, qui se remplacerait par un `count` groupé, mais rien
ne le réclame à l'échelle d'une thèse — et une mesure vaut mieux qu'une inquiétude.

## Saisir, et ce que brancher un formulaire a découvert

L'écran savait chercher, lire, copier et réviser. Il ne savait pas **entrer** une citation
— c'est-à-dire la seule chose par laquelle on commence. Le geste existait, en ligne de
commande, sous la forme
`npm run citer -- --systeme stephanus --composantes "514 a" --page 273 --texte "…"`.

**Le formulaire se branche sur la lecture d'adresse des commandes, il n'en refait pas
une.** `adresseDemandee` prend un « comment s'appelle ce champ ? » et non une ligne de
commande : un objet JSON s'y présente aussi bien qu'`argv`. Ce n'était pas prévu pour ça ;
c'est ce que gagne une fonction qui ne connaît pas son appelant. Les deux premières copies
de cette règle avaient divergé le jour de leur écriture, et la troisième n'existe pas.

**Et le branchement a trouvé un défaut vieux comme les commandes.**
`citer --composantes "514 a" --libelle "Rép. 514a"`, sans `--systeme`, écrivait la citation
**sans adresse du tout** et sortait sur zéro. La famille qu'on poursuit depuis une semaine
— une entrée incomplète qui ne produit pas une erreur mais un silence —, et ici elle coûte
l'invariant 6 : sans clé de tri, « mes citations du livre VII dans l'ordre » oublie la
citation, et rien ne dira jamais laquelle il manque. Sur un terminal, on tape la ligne
entière ou pas du tout. **Sur un formulaire, remplir les rangs et oublier le menu déroulant
est la faute qu'on fera le plus**, et c'est en dessinant le formulaire qu'on la voit.
Refusée maintenant, en nommant l'option absente, pour les deux commandes et pour l'écran.

**Trois refus qui étaient des `Error` nues sont nommés.** La règle est écrite en tête de la
couture — « les refus que le noyau nomme deviennent des réponses lisibles ; ce qui n'est
pas nommé remonte » —, et elle se retourne : ce que le noyau ne nomme pas devient une pile
d'appels dès qu'un écran l'appelle. Un texte vide, la faute la plus ordinaire de toutes,
serait sorti en 500.

**L'écran ne répond pas « enregistré ».** `recu` relit la citation depuis la base et la
montre, **clé de tri comprise**. C'est la seule chose qui distingue une adresse qui
s'ordonnera comme on l'espère d'une adresse qui s'ordonnera après tous les rangs
numériques — « 1-7 » écrit en une seule composante —, et le libellé est impeccable dans les
deux cas. La lecture est partagée avec la commande plutôt que refaite : elle l'était déjà
deux fois dans ce fichier avant qu'on s'en aperçoive.

**Ce que l'écran ne fait pas, et le refuse.** Aller chercher une source chez Zotero. Les
sources qu'il propose sont celles du cache local, déjà rapatriées ; rapatrier demande le
réseau. « L'écran s'ouvre et fonctionne sans aucun accès au réseau » est une case cochée de
cette fiche, et un champ de commodité ne la décoche pas.

**Trois copies d'`appeler` pour trois écrans, et elles avaient déjà divergé.** `app.js`
posait l'en-tête de jeton vide que `reviser.js` avait justement appris à ne plus poser — le
défaut trouvé au navigateur la veille, réparé dans une copie sur deux. Le troisième écran
l'aurait recopié. `appel.js` n'existe que pour ça.

## Trois défauts de mon propre code, trouvés au navigateur

Aucun ne se voit en lisant ; les trois se voient en conduisant.

**Les rangs restaient d'une citation à la suivante.** J'avais gardé tout le formulaire sauf
le texte, en me disant qu'on saisit plusieurs citations du même livre à la suite. C'est
vrai de la source, du système et de la langue. C'est faux de l'adresse : la citation
suivante héritait de l'adresse de la précédente, et deux passages se disaient tous les deux
« Il. I, 1–7 » sans un mot. La règle est maintenant explicite — **ce qui pince la citation à
un endroit du texte s'efface, ce qui la rattache à une source reste** — et l'écran la dit,
parce qu'un champ rempli est sous les yeux et hors du regard.

**Le lien « la chercher » ne retrouvait rien.** Il coupait la clé de repli aux quarante
premiers caractères, donc au milieu d'un mot, donc sur un mot qui n'est dans aucun index.
Un lien qui ment sur la seule chose qu'il vérifie est pire que pas de lien. Six mots
entiers.

**Deux clics pressés écrivaient deux citations**, identiques et indiscernables, sans que
rien ne le dise. Le bouton se ferme le temps de l'appel.


## Deux défauts de plus, et un constat qu'on ne tranche pas

Une passe de relecture le 20 septembre, conduite au navigateur.

**Le reçu montrait l'hébreu à l'envers.** L'écran de recherche et les cartes prennent le
sens d'écriture du noyau ; le reçu, écrit le matin même, ne posait que `lang`. C'est
l'endroit où ça compte le plus : le reçu existe pour qu'on VÉRIFIE ce qui vient d'être
écrit, et il le montrait de travers. Le défaut du dessous était plus grave et vit dans
TYP-1 : `hbo`, l'hébreu de ce projet, manquait à la liste des écritures droite-à-gauche.

**Le reçu de la citation précédente restait à l'écran pendant l'appel suivant.** Le texte,
lui, est déjà effacé du formulaire : on lit le reçu d'une citation en croyant lire celui
d'une autre, au seul endroit de l'écran qui serve à vérifier. Il s'en va maintenant dès la
soumission, comme l'alerte.

**Et un constat laissé ouvert : les trois écrans mangent les sauts de ligne de `text_raw`.**
Une citation en vers s'affiche en prose. Ce n'est pas une faute de cet écran — les trois
font pareil depuis le début —, et ce n'est pas corrigeable d'une ligne de CSS sans trancher
ce qu'un saut de ligne SIGNIFIE : un vers quand la citation vient d'un poème, une ligne
imprimée quand elle vient d'une océrisation. La décision appartient à REN-1, qui perd les
mêmes sauts dans le presse-papier et dans le docx ; la case ici suivra la sienne.


## Océriser sans éditeur, et la coupure qui menaçait la provenance

Le dernier geste qui demandait autre chose que cette fenêtre. En ligne de commande, il
passe par `$VISUAL` : on y coupe le passage, on y corrige ce que la machine a mal lu, on
enregistre en quittant. À l'écran, le texte proposé est dans la page, à côté de l'image, et
**la correction qu'on y fait EST la relecture** — la même phrase qu'OCR-1 a écrite, sans
l'éditeur.

**Le geste se coupe en deux, et c'est là qu'était le risque.** Une requête HTTP n'attend pas
qu'un humain ait lu : le premier appel envoie l'image et rend ce que la machine en a tiré,
le second envoie le passage retenu. Entre les deux, il aurait été naturel que l'écran
renvoie le nom du moteur avec le texte. C'est exactement ce qu'il ne fait pas.

Sans l'image — et l'image ne se garde pas, c'est la décision du 19 septembre —, **le nom du
moteur est le seul recours qui reste** pour retrouver un jour ce qu'un moteur fautif a
produit. En faire une donnée que l'écran fournit, c'est accepter qu'une faute d'écran écrive
une provenance fausse sans que rien ne le dise. La lecture est donc RETENUE par le noyau, le
second appel ne la désigne que par un jeton, et un essai le prouve en faisant mentir l'écran
sur le moteur : ce qu'il raconte n'est pas lu.

**L'image ne survit pas à la lecture, côté service.** L'atelier s'ouvre et se referme dans
l'appel — vérifié en conduisant, zéro atelier restant sur le disque. Elle reste sous les yeux
parce que c'est le NAVIGATEUR qui l'affiche, depuis le fichier choisi. C'est plus tenu que la
ligne de commande, où la page vit jusqu'à la fermeture de l'éditeur : ici, celui qui regarde
la page est celui qui la détient.

**« Écrire exige de choisir » vaut à l'écran, mais pas pour la même raison.** Le terminal
refuse un texte non touché parce qu'il ne peut pas départager deux causes : « je n'ai rien
coupé » et « mon éditeur ne s'est pas ouvert ». Un écran départage seul — le texte est là,
aucun éditeur ne peut manquer de s'ouvrir. Le refus n'a donc plus à être un refus : il
devient une demande de le DIRE, et la case « la page EST le passage » est ce geste, qui est
le `--tout` de la commande.

**L'exécutant se donne au lancement, comme la base.** C'est un programme qu'on invoque : le
désigner depuis une page servie reviendrait à laisser cette page lancer ce qu'elle veut. Un
fichier de travers arrête la commande au démarrage plutôt que de se découvrir devant une
image, dans une salle de lecture qu'on va quitter. Et un exécutant distant demande la case
de consentement, montrée AVANT la page : « une page part de la machine » se dit au moment où
l'on peut encore ne pas le faire.

**Conduit de bout en bout dans un vrai Chromium**, avec un vrai moteur sur le disque et un
vrai PNG. Le moteur d'essai rend la TAILLE de l'image qu'il a reçue, pour qu'aucun essai ne
puisse passer sur une image jamais transmise — c'est la même précaution que les exécutants
réels de `tests/ocr/`, qui sont de vrais programmes et non des doublures.

**Et la divergence du matin se reformait l'après-midi.** `appel.js` a été écrit ce matin
parce que trois écrans avaient trois copies de l'appel, dont deux avaient déjà divergé sur
l'en-tête de jeton. Le quatrième écran s'en était refait une quatrième, pour les octets d'une
image — qui n'envoyait pas l'en-tête du tout et ne marchait que par le cookie. Trouvée en
relisant, avant d'être poussée. Ce n'est pas une leçon nouvelle ; c'est la même, et elle
montre à quelle vitesse une copie se reforme quand le besoin diffère d'un détail.


## Trois arbitrages rendus le 20 septembre

**« Un seul écrivain » ne vise qu'une seconde COQUE.** L'invariant dit « un seul écrivain,
qui est le NOYAU » : une commande EST le noyau, et l'interdire reviendrait à lire l'invariant
contre lui-même. Vérifié avant de décider — une commande écrit pendant que la coque tient la
base, et la coque voit l'écriture aussitôt, sans rien relancer. Et ce sont justement
`indexer`, `importer` et `sauvegarder` qu'on veut lancer sans fermer l'écran : le refus aurait
coûté exactement les commandes qu'on lance le plus.

Ce que ça oblige en revanche : SQLite sérialise les écrivains et rend SQLITE_BUSY tout de
suite. `busy_timeout` à cinq secondes — plus qu'il n'en faut à toute transaction de ce dépôt,
et assez court pour qu'un vrai blocage se voie.

**L'import se fera depuis l'écran, à terme.** Décidé en principe et pas encore écrit : IMP-1
n'existe pas et porte trente-deux cases ouvertes. Ce que la décision engage, c'est la forme —
déposer un EPUB sur l'écran ressemble à l'océrisation qu'on vient d'écrire (des octets postés,
une provenance à garder, un texte proposé qu'on relit), et non à une commande qu'on regarde
tourner. Ce qu'il faudra en plus : une progression, une reprise, et un écran qui montre ce qui
a été sauté — parce qu'un import qui passe une annotation en silence est le pire des imports.

**Les sauts de ligne s'affichent.** Décidé dans REN-1 ; les quatre écrans le portent. Ce n'est
pas une mise en forme refaite en CSS — celle-là vient du noyau et n'a rien à faire ici : c'est
le refus d'en défaire une. Le navigateur collapse par défaut, et une citation en vers
s'affichait en prose sur les quatre écrans.


## Une phrase corrigée à un endroit sur deux, le 22 septembre

Deux suites de la porte des éditions, trouvées en refaisant une passe dessus.

`editions()` existait en double : une dans `saisie.ts` pour l'écran, une dans le module
écrit la veille. Même table, même tri, l'une strictement contenue dans l'autre. Ce n'est
pas une divergence — c'en est une en attente, et le dépôt en a réparé six en une semaine.
La couture lit le module, et n'envoie au formulaire que les deux champs qu'il lit : une
réponse qui porte plus que ce qu'on lui demande finit par être lue pour autre chose.

Et la phrase de la liste vide était devenue fausse. « sans source — aucune n'est
rapatriée » ne nomme qu'une des deux issues depuis qu'on peut NOMMER une édition. Elle
vivait en deux exemplaires, un par écran ; corriger celui de la saisie laissait
l'océrisation mentir. C'est mot pour mot ce que `vue.js` existe pour empêcher — son
en-tête le dit : « les réécrire ici en ferait deux exemplaires, la faute qu'on a réparée
six fois cette semaine ». Elle y est descendue, et un essai la tient sans navigateur.


## Le refus fait type, le 22 septembre

Sondage des sept routes qui écrivent, une à une, avec un corps fautif. Six ont répondu ce
qu'il fallait. `/api/versionner`, recevant une langue mal écrite, n'a pas répondu du
tout : elle est SORTIE du service, avec sa pile. Une requête morte, et un écran muet.

**La cause est ma propre faute, deux fois dans la même journée.** Chaque route énumérait
les erreurs qu'elle sait rendre lisibles. J'ai ajouté le refus du locator étiqueté, puis
celui de la langue, à la liste de `/api/citer` — et pas à celle de sa voisine. C'est
exactement « une règle appliquée à une route sur deux n'est pas une règle », que cette
fiche et trois autres répètent depuis une semaine. Le point intéressant n'est donc pas la
faute, c'est que la FORME la rendait inévitable : une liste par appelant ne peut pas être
juste longtemps, et son défaut ne se voit qu'en tombant sur le cas.

**Un type ne vieillit pas.** Les quatre-vingt-une erreurs nommées du noyau et des outils
descendent de `Refusable`, et les cinq énumérations de la couture sont devenues une
question — est-ce un refus ? Ce qui n'en descend pas garde son sens et remonte avec sa
pile : c'est la distinction que les listes essayaient d'exprimer et qu'elles exprimaient
mal. Le même remède vaudra pour les commandes, qui énumèrent encore.

**Et l'essai porte sur la propriété, pas sur les cas.** Douze corps fautifs sur les quatre
routes qui écrivent, chacun devant rendre un 400 lisible. Il tombe le jour où une route
réénumère — ce qui est la seule chose qu'on veut savoir.

**Deux suites, trouvées dans le même sondage.** Le refus d'une langue manquante vivait en
double, et la copie de la couture disait « --langue manque » à qui est devant un
navigateur et n'a pas de ligne de commande sous les yeux. Elle a disparu au profit de
celle du noyau. Et un essai trop large a été resserré plutôt que gardé : il interdisait
toute option dans un message, ce qui condamnait « npm run editions -- --nommer », qui est
le seul remède tant que l'écran ne sait pas nommer une édition. Il n'interdit plus qu'un
message qui S'OUVRE sur une option.


## L'écran piloté pour de bon, le 22 septembre

Les cinq champs ajoutés la veille aux deux écrans n'avaient **jamais été exécutés**. Aucun
des 980 essais ne charge une page : une faute d'identifiant, un nom de champ envoyé de
travers, un menu qu'on garnit d'une liste vide seraient tous restés invisibles. La coque a
donc été lancée sur une vraie base et pilotée dans un navigateur.

**Le câblage tient**, et il fallait le savoir plutôt que l'espérer : les cinq champs
répondent, les rôles viennent du noyau, l'enregistrement passe, et le reçu montre le rôle,
l'œuvre avec sa forme à trier, et l'auteur. Ce que le formulaire promet de garder d'une
citation à l'autre — la source, la langue, l'œuvre, l'auteur — il le garde ; ce qu'il
promet d'effacer, il l'efface ; et un refus n'efface rien, ce qui est la bonne réponse et
n'était écrit nulle part.

**Un défaut, et d'une espèce qui ne se voit pas autrement.** L'alerte d'une adresse
incomplète disait « --systeme manque » à quelqu'un qui regarde un formulaire dont le champ
s'appelle « système ». Le message est PARTAGÉ par les deux portes : écrit pour le terminal,
il est lu à l'écran tel quel. C'est exactement le défaut corrigé le matin même pour
« --langue manque », et il en restait un — celui-là au milieu d'une phrase, là où l'essai
ne regardait que le début.

**Ce que ça dit de l'arbitrage laissé ouvert.** « Adopter un navigateur pour éprouver un
écran » attendait un argument ; le voici. Trois choses ne se voyaient pas sans : qu'un
champ ajouté existe et soit lu, que le formulaire tienne ses promesses d'effacement, et
qu'un message écrit pour le terminal soit lisible à l'écran. Le prix reste le même — une
dépendance de développement et un navigateur dans l'intégration continue —, et la décision
reste à prendre. Le pilotage de ce jour a été fait HORS du dépôt, dans un dossier
temporaire, précisément pour ne pas trancher en passant.
