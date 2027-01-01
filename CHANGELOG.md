# Journal des changements

Ce que chaque version apporte, en français et pour un lecteur qui n'a pas suivi les
commits. Les décisions et leurs raisons vivent dans `pilotage/` ; ici on dit **ce qui a
changé pour qui s'en sert**.

Le numéro suit [semver](https://semver.org/lang/fr/), avec la réserve que `0.x` autorise :
tant que la version majeure est zéro, une version mineure peut casser ce qui précède. Une
migration de schéma n'est jamais un changement cassant en soi — les migrations
s'appliquent toutes seules, dans l'ordre, et une base ancienne se rattrape sans geste.

## Non publié

- **Relire Zotero met à jour ce qui est déjà là.** Un titre, un auteur ou un surlignage corrigé dans
  Zotero n'entrait que s'il y avait aussi une annotation neuve : sans elle, l'écran n'offrait pas
  d'écrire. Le bouton « Mettre à jour depuis Zotero » est maintenant toujours là.
- « Relire un .docx… » reconnaît aussi les **livres nommés à la main**, dans un document qu'Ibid a exporté.
- Copier une citation cochée « à vérifier » ne dit plus qu'elle vient d'une océrisation.
- Dans un chantier, le titre d'un livre ne s'écrit plus deux fois, et l'export ne conseille plus de
  commande à taper.

## 1.1.2 — 29 décembre 2026

- **Le menu des bases**, en haut à gauche, parle de noms et non plus de chemins : on choisit parmi ses
  bases, on en crée une en donnant juste un nom, et dans l'appli « Ouvrir une base… » passe par la
  fenêtre du système. Le chemin complet reste sur l'écran « Réglages ».
- L'écran **« Base » s'appelle « Réglages »** : sauvegarde, recherche, Zotero et apparence y restent, à la
  même place. Une roue dentée l'ouvre dans le bandeau, et il ne se confond plus avec le
  bouton « base ».
- **Plus rien ne sort de son volet.** Le menu de « Copier pour citer », coupé à droite quand un style de
  Zotero avait un nom long, tient dans la fiche. De même pour les filtres, « en regard », « Modifier »,
  « Ajouter », les chantiers et les tags : une longue liste rétrécit, une adresse sans espace se coupe.

## 1.1.1 — 29 décembre 2026

- Dans la Bibliothèque, le menu **Affichage** (les colonnes) ne passe plus sous le volet de gauche :
  il reste entier à toutes les largeurs de fenêtre, et défile quand la fenêtre est basse.

## 1.1.0 — 29 décembre 2026

### L'appli se met à jour

- **« Vérifier les mises à jour… »**, dans le menu Ibid sur Mac et le menu Aide ailleurs. Ibid
  télécharge la nouvelle version, se remplace et se rouvre ; sous Linux, elle ouvre le paquet
  à installer.
- Elle vérifie aussi au lancement, une fois par jour au plus, et l'annonce par un bandeau en
  haut de la fenêtre. « Plus tard » le ferme jusqu'à un prochain lancement. Rien ne s'installe sans un oui, et
  « Vérifier au lancement » se décoche dans le même menu.

### Retrouver ce qui n'est pas renseigné

- Dans le volet de la Bibliothèque, **Auteurs** s'ouvre sur « Sans auteur », et **Œuvres** sur
  « Sans œuvre ni livre », avec leur compte. « Non classées » reste ce qui n'est dans aucun dossier.
- Parmi les tags, **« sans tag »** montre les citations du lieu qui n'en portent aucun.
- Ces entrées ne paraissent que s'il y a quelque chose dedans.
- La liste **Auteurs** donne aussi les auteurs des livres de Zotero. Le même nom, chez Zotero et
  dans Ibid, fait une seule entrée ; corrigé dans Zotero, il change ici à la relecture.

### Choisir ce qu'on importe, corriger ce qui est entré

- **Tout import se choisit** — Apple Books, Kindle, Kobo, Zotero : on décoche un livre entier,
  ou quelques-uns de ses surlignages, avant d'écrire. Ce qu'on laisse n'entre pas, et sera
  proposé de nouveau à l'import suivant.
- **L'auteur que donne la liseuse devient celui du livre.** Il restait collé au titre — « La
  République (Platon) » —, et la Bibliothèque montrait des livres sans auteur. Refaire un
  import complète les livres déjà entrés, sans toucher aux citations.
- Avant d'écrire, « corriger » change le titre et l'auteur d'un livre qui va entrer.
- **Plusieurs citations cochées se corrigent ensemble** dans la Bibliothèque : auteur, éditeur,
  lieu, date, langue, ou le livre lui-même. L'écran dit combien de citations sont touchées :
  le titre et l'auteur sont au livre, donc à toutes les siennes.
- **« Modifier »** corrige aussi le titre et l'auteur du livre, et peut en changer. Un livre de
  Zotero se corrige toujours dans Zotero.

### Tout modifier dans une citation

- **« Modifier »** corrige le **repère dans l'œuvre** (« Rép. 514a »), en ajoute un ou le
  retire, et change le **traducteur** d'une traduction déjà enregistrée.
- **Relire Zotero n'écrase plus une page ou une langue corrigée dans Ibid.** « Modifier »
  montre ce que Zotero donne, et un bouton y revient.
- **Une citation Kindle peut porter une page à côté de son emplacement.** La page est alors
  celle que la référence cite ; l'emplacement reste dans la fiche, garde sa place dans l'ordre
  du livre, et se corrige aussi. Refaire un import ne touche ni à l'un ni à l'autre.
- **La page que donne le fichier Kindle entre avec l'emplacement**, au lieu d'être ignorée.
  Refaire l'import la donne aussi aux citations déjà là qui n'en ont pas ; une page corrigée
  ou retirée dans Ibid ne change plus.
- Dans un chantier, un emplacement Kindle s'affichait comme une page (« p. 4102 ») : il se dit
  « empl. 4102 ».

### « Travaux » s'appelle « Chantiers »

- L'écran **Travaux** devient **Chantiers**, partout où le mot se lit : la barre, la
  Bibliothèque, la saisie, Réviser et les messages. On crée un « nouveau chantier », qui
  porte des « sous-chantiers ». Rien ne change dans la base ni dans ce qui y est rangé.

### Ibid sans terminal

- **Une appli à installer**, pour Mac (puce Apple), Windows et Linux. Elle n'est pas
  signée : Mac et Windows demandent une confirmation au premier lancement. Le README dit
  laquelle.
- **Apprendre** : les cartes de révision se créent à l'écran, depuis la fiche d'une citation,
  le reçu de la saisie ou plusieurs citations cochées. Pour un texte à trous, on clique les
  mots à masquer. Une carte posée par erreur se met de côté, et se reprend.
- **La saisie rapide** : dans l'appli, on copie un passage dans n'importe quel logiciel, on
  presse Ctrl+Maj+Y (Cmd+Maj+Y sur Mac), et une petite fenêtre s'ouvre avec le texte et le
  livre de la dernière saisie. Ibid ne lit ce qui est copié qu'à ce moment-là.
- Dans la saisie ordinaire, Ctrl ou Cmd + Entrée enregistre et continue.
- L'écran ne conseille plus de commandes : il nomme l'écran où faire le geste.
- **Apple Books** : quand le Mac en protège les notes, l'écran nomme l'appli à autoriser et un
  bouton ouvre le réglage.

### Un seul bouton pour ajouter

- **« + Ajouter »** remplace « + Nouvelle citation » et réunit trois façons de faire entrer des
  citations : **Écrire**, **Scanner** et **Importer**. Les onglets Importer et Océriser
  disparaissent ; leurs anciennes adresses ouvrent le bon mode.
- **Scanner** a maintenant tout le formulaire de la saisie : recherche du livre, éditeur et
  date, tags, dossiers, travail, note et aperçu.
- Décocher « à vérifier » devant la page dit qu'on l'a relue.
- **Importer** tient en trois lignes. Un fichier Kindle, Kobo ou le carnet de l'appli Kindle se
  choisit au même endroit : Ibid le reconnaît.
- Au téléphone, le « + » ouvre un menu : Écrire, Scanner, Importer.
- Rappuyer sur « + Ajouter » dans Ajouter ne vide plus le formulaire en cours.
- **Au doigt**, sur iPad comme sur téléphone : boutons de 44 px, et des champs assez grands pour
  que Safari n'agrandisse plus la page à chaque saisie.
- Les formulaires sont plus serrés, et les titres plus marqués : même taille et même filet sur
  tous les écrans.
- Au téléphone, la barre du bas a des **icônes**, avec leur nom en petit dessous, et deux champs
  courts partagent une rangée.
- Au téléphone, la barre d'enregistrement tient sur une ligne, et l'annonce d'un import dans la
  largeur de l'écran.
- La page scannée se voit entière, et sur iPad elle reste en vue pendant qu'on corrige le texte.
- Après « Enregistrer », l'écran montre la citation enregistrée.

### Sur iPad et sur téléphone

- **Bibliothèque** : au téléphone, la barre d'onglets revient en bas ; elle était montée sous le
  bandeau. Le volet des dossiers se ferme en touchant à côté.
- Sur iPad et sur ordinateur, la liste défile seule : la recherche, les filtres et les noms des
  colonnes restent en place.
- Les menus ouverts au bas de l'écran s'affichent en entier.
- Dans Ajouter et Modifier, les titres sont écrits dans leur cadre, et non plus sur sa bordure.
- « Où ça se trouve » s'appelle **« Référence »**, « Classer » « Classement », et les autres titres
  sont raccourcis : « Répartition des citations », « Contenu du fichier », « Repère dans l'œuvre ».
- **Des textes plus courts** dans Travaux, Réviser, Base et Tags. Base ne demande plus de taper
  une commande.

### Italique, gras et surlignage

- Quatre boutons au-dessus du texte, dans Ajouter et dans Modifier : italique, gras,
  « je souligne » et surlignage. Ctrl+I et Ctrl+B marchent aussi.
- **L'italique et le gras sortent** à la copie, en Word et en LaTeX.
- **« Je souligne »** met en italique des mots que vous soulignez vous-même, et la référence
  l'ajoute : « p. 46, je souligne ». Avec un style, la mention suit sa langue.
- **Le surlignage ne sort jamais** d'Ibid : c'est un repère pour vous.
- Coller depuis Word garde l'italique et le gras, et laisse les polices, les tailles et les
  couleurs.
- Le texte enregistré reste nu : la recherche ne change pas. Si un texte est corrigé et que
  l'italique ne tombe plus sur ses mots, il n'est plus montré, et Modifier dit quoi refaire.
- **Zotero** : l'italique et le gras posés dans son lecteur arrivent comme tels. Ils
  s'affichaient en balises, `<i>Cratyle</i>`. Pour les citations déjà importées, relancer
  un import complet suffit.
- La mise en forme se voit partout où une citation s'affiche, dans la section Ibid de Zotero
  aussi (sans le surlignage), et se pose aussi dans « + autre version » et dans Scanner.
- En ligne de commande : `npm run mettre-en-forme`.

### Le greffon Zotero, après un essai dans Zotero 10

- Dans la section « Ibid », la page se lit sous sa citation, et non plus à sa gauche.
- Le titre « Bibliothèques de groupe » ou plusieurs bibliothèques sélectionnés à la fois se
  refusent, avec la marche à suivre. Le premier faisait lire sa propre bibliothèque sans
  prévenir.

### L'océrisation a ses moteurs

- Le mode **Scanner** peut lire une page une fois RapidOCR et Tesseract installés :
  `--executant outils/ocr/moteurs/ibid-ocr.json` au lancement, et le guide est dans
  `outils/ocr/moteurs/LISEZMOI.md`.
- Le moteur se choisit d'après la langue : RapidOCR pour le français, l'anglais,
  l'allemand et la plupart des langues à alphabet latin ; Tesseract pour celles dont
  RapidOCR perd des lettres, comme le russe, l'arabe, le turc ou le grec.
- L'allemand gothique se demande avec l'étiquette `de-Latf`.
- Deux colonnes, ou les deux pages d'un livre ouvert, se lisent l'une après l'autre.
- La page et le texte lu restent côte à côte à l'écran, même pour une photo en hauteur. Si
  le navigateur ne sait pas afficher la photo, l'écran le dit.
- Les photos couchées sont redressées, et les photos HEIC d'un iPhone sont acceptées.

### Une sauvegarde ancienne se restaure

- Une sauvegarde faite avec la 1.0.0 se relit, livres de Zotero compris : elle était refusée.
- Un chapitre rangé sous une thèse créée après lui ne fait plus échouer la restauration.

### Saisir un livre courant

- **Livre, auteur et page suffisent.** Le traducteur se montre en
  cochant « traduction » ; l'œuvre et l'endroit du texte sont repliés sous
  « autre repère que la page ». Un auteur sans œuvre était refusé : il
  s'attache maintenant au livre.
- Les libellés de la saisie tiennent en un ou deux mots.
- **Le nom et le prénom de l'auteur se donnent à part**, et un livre peut avoir plusieurs
  auteurs. La copie porte le nom seul, les listes se rangent à « Proust, Marcel ».
- **Éditeur, lieu et date** d'un livre nommé à la main, et au besoin collection, volume,
  édition et ISBN. Tout est facultatif. Ils sortent dans la copie, et avec un style dans la
  note, le champ Word et la bibliographie, où ces livres manquaient. Ils se corrigent dans
  l'écran Modifier, pour toutes les citations du livre, ou par `npm run editions -- --decrire`.
- « Copier pour citer » sans style écrit l'auteur devant le titre : « (Proust, À la
  recherche du temps perdu, p. 12) ».

### Le volet gauche de la Bibliothèque

- Un seul arbre, comme dans Zotero : la base et ses dossiers, « Non classées », « À vérifier »,
  puis Travaux, Auteurs, Œuvres et Recherches enregistrées. Chaque ligne a son icône, chaque
  branche se replie, et le pli se retient. Une rubrique vide ne s'affiche pas.
- Les tags sont au pied du volet : ceux que portent les citations de la liste, avec un champ
  pour les filtrer. Un clic resserre la liste du lieu, un deuxième tag la resserre encore. Les
  tags choisis se lisent au-dessus de la table, avec leur croix.
- Le lieu choisi est à plat, dans le bleu du bandeau. Les auteurs s'y lisent « Proust, Marcel ».
- L'icône au bout de « Toute la base » ouvre une fenêtre pour créer un dossier. Le crayon du dossier choisi ouvre la même,
  pour le renommer, le déplacer ou le supprimer.
- Le nom de la base est centré dans son cadre, sur tous les écrans.

### La Bibliothèque est un tableau

- Une colonne par info : auteur, titre, citation, page, éditeur, lieu, date, tags, et, dans
  « Affichage », traducteur, collection, paru dans, livre, langues et date d'ajout. Pour un
  livre de Zotero, elles se lisent dans sa notice. L'auteur s'écrit « Proust, Marcel ».
- Un clic sur l'en-tête range la liste, un second renverse. Les pages suivent leur livre, et
  les cases vides viennent toujours à la fin.
- Les colonnes et le tri choisis se retiennent d'une séance à l'autre, sur chaque appareil.
- « Trier » quitte le menu « Affichage » : la colonne « page » donne l'ordre du texte, et
  « ajoutée le » l'ajout récent. En ligne de commande : `chercher --trier date --sens desc`.
- **Plus de place pour la liste** : la recherche tient à côté du compte. Chercher, filtres,
  affichage et gestes sur un dossier sont des icônes, qui disent leur nom au survol.
- Un filtre agit dès qu'on le choisit, et vider la recherche rend la liste entière.

### Le livre et la page d'abord

- **Bibliothèque** : la page s'affiche pour chaque citation. La liste ne montrait que les repères du type « Rép. 514a », et restait vide pour un roman.
- **L'ordre du texte** suit les pages, livre par livre ; un repère passe devant quand une
  citation en a un.
- **La page d'une œuvre** groupe ses citations par édition, dans l'ordre des pages.
- **Filtres** : un filtre « livre » ; les repères sont repliés sous « autre repère que
  la page ».
- L'édition revient sous la page quand l'œuvre est citée dans deux livres.
- Tri, traductions, texte entier et colonnes sont réunis dans un menu « Affichage ».
- La fiche et l'écran Modifier s'ouvrent sur le livre et la page.

### Un mode sombre

- Les écrans suivent le réglage clair ou sombre de l'ordinateur. L'écran **Base**, sous
  « Apparence », permet d'imposer l'un ou l'autre ; le choix est retenu par le navigateur.

### Les écrans, après une passe complète au navigateur

- **Fenêtre étroite** : les dossiers de la Bibliothèque restent accessibles sous 1100 px ;
  le bouton « Dossiers » les ouvre.
- **Téléphone** : ouvrir une citation amène la fiche sous les yeux, la fermer ramène à sa
  ligne ; « agir sur la sélection » mène au panneau du lot ; le menu des bases tient dans
  l'écran ; un travail peut se créer.
- **La page d'une œuvre montre toutes ses citations** : ouverte depuis une liste de plus de
  30 citations, elle sautait les 30 premières tout en annonçant le bon total.
- **Un tag ajouté depuis la fiche** paraît aussitôt dans la liste, et les filtres ne
  répètent plus leurs options après un geste.
- **Un dossier dont tout est dans les sous-dossiers** ne se dit plus vide quand on décoche
  « avec les sous-dossiers » : la case reste là, et l'écran propose de la recocher.
- Créer un dossier qui existe déjà au même endroit l'ouvre, et le dit.
- Chercher « psyche » propose « ψυχη » : la graphie grecque essaie aussi les voyelles
  longues.
- Importer un fichier qui ne vient pas d'une liseuse est refusé en clair, au lieu
  d'annoncer zéro surlignage.
- Un refus de la saisie sur l'adresse montre le champ en cause.
- Les menus se ferment avec Échap ou d'un clic à côté.
- Les rôles, les autorités et les profils portent leur nom français ; les textes trop pâles
  sont plus lisibles.
- Océriser : deux textes trop petits sont agrandis.
- **Au doigt**, les boutons et les champs du téléphone font 44 px de haut, et la page ne
  s'agrandit plus à chaque saisie dans Safari ; à la souris, plus aucune petite cible
  isolée sous 24 px.
- **Au lecteur d'écran**, la Bibliothèque a un titre, et les cartes de Travaux comme
  l'arbre des tags s'annoncent pour ce qu'ils sont.

### Une thèse porte ses chapitres

- Un travail peut en contenir d'autres : « Thèse › Chapitre I, Chapitre II ». Dans
  Travaux, « + Sous-travail » crée un chapitre, « ranger sous » déplace un travail, et
  les chapitres s'ordonnent par « monter » et « descendre ».
- Deux thèses peuvent avoir chacune leur « Chapitre I ». Un nom porté deux fois se tape
  par son chemin, « Thèse › Chapitre I » ; tapé seul, il est refusé avec la liste des
  chemins plutôt que deviné.
- L'export d'une thèse peut prendre ses chapitres à la suite (case « avec ses
  sous-travaux ») : d'abord ses propres citations, puis chaque chapitre dans l'ordre.
- Une thèse qui porte des chapitres ne se supprime pas tant qu'ils sont là.
- En ligne de commande : `ranger --dans "Thèse › Chapitre I"`, `--sous`, `--deplacer`.

### Quand la Bibliothèque n'a rien à montrer

- Une base vide le dit et propose ses trois entrées : importer de Zotero, d'une liseuse,
  saisir une citation. Un dossier vide propose d'y saisir une citation, ou de le
  supprimer ; une recherche sans résultat propose de chercher dans toute la base ou sans
  les filtres, au lieu de « Aucune citation. ».
- Chercher « apeikason » dans une base qui contient du grec propose « απεικασον », si
  cette graphie trouve quelque chose : la recherche ignore les accents mais ne
  translittère pas.
- L'index en retard s'annonce par un bloc « Cette liste est incomplète » avec un bouton
  « Indexer maintenant », au lieu de renvoyer à `npm run indexer`.

### L'abréviation d'une œuvre sert enfin

- L'abréviation posée sur la page d'une œuvre (« Rép. ») s'écrit devant le lieu : dans la
  liste de la Bibliothèque, la fiche, le reçu de la saisie, le doublon probable, et la
  référence copiée sans style (« Les Belles Lettres 1932, Rép. 514 a, p. 273 »).
- Elle ne s'ajoute pas à un lieu qui la porte déjà : « Rép. 514a » tapé en entier reste tel
  quel. Le lieu enregistré ne change pas.
- L'index des passages cités garde le lieu nu : il range déjà sous l'œuvre.

### Importer refait d'après la maquette

- **Cinq cartes de source** : Zotero, Apple Books, liseuse Kindle ou Kobo, carnet de
  l'appli Kindle, et « À la main ». Choisir un fichier suffit à lancer l'annonce.
- **Relire Zotero depuis l'écran** : « Voir ce qui entrerait » annonce les annotations de
  la bibliothèque de la base, puis « Faire entrer » les écrit — le geste de
  `npm run importer`, lecture complète. La carte dit quand la bibliothèque a été lue pour
  la dernière fois. Zotero fermé se dit en toutes lettres (« Zotero ne répond pas »), avec
  « Réessayer » ; rien n'est écrit et tout reste lisible.
- **L'annonce en table, ouvrage par ouvrage** : surlignages, ce qui entrerait (« 160 · 8
  là »), la langue, la source. Au-dessus, « 471 entreraient · 14 déjà là · 7 écartés » ;
  en pied, le total et « dont 38 avec ma note ».
- **Une langue par livre** : la case de chaque ouvrage l'emporte sur celle du fichier,
  pour les citations qui entrent.
- **« Rattacher »** : quand un ouvrage ressemble à une notice venue de Zotero, la
  suggestion s'affiche sous un filet pointillé ; un clic fait entrer ses citations dans
  cette édition plutôt que dans une nouvelle nommée d'après le titre. Les imports
  suivants du même ouvrage s'en souviennent.
- **« voir les 118 »** déplie les surlignages d'un ouvrage pour vérifier avant d'écrire.
- La barre collée en bas dit ce qu'elle fera : « Faire entrer 471 citations ».
- Un fichier que le recueil refuse (une base Kobo incomplète…) le dit sous un titre, avec
  la suite à donner et « Choisir le fichier… ».

### Réviser refait d'après la maquette

- **L'en-tête dit le compte** : « 12 cartes dues — texte à trous 9, thème → citation 3 »,
  avec une barre de progression qui avance à chaque note.
- **Filtrer par travail** : le menu « travail » ne garde que les cartes des passages que ce
  travail cite (et, pour une carte de thème, son propre usage). À côté du filtre par mode.
- **La carte** : le texte en grand, la référence dessous, et « texte à trous · 3 sur 12 ».
  **Espace** retourne la carte, **1 à 4** la notent ; les boutons le rappellent.
- **Fin de séance** : « Rien n'est dû. Prochaine carte demain matin : Rép. 514a », et
  « Retour à la bibliothèque ».
- La pastille de Réviser, dans la barre d'onglets du téléphone, suit la séance.

### Importer, Réviser et Océriser dans le bandeau commun

- Ces trois écrans gardaient l'ancien bandeau (« citer · saisir · océriser… ») : on n'y
  trouvait ni Travaux, ni Base, ni « + Nouvelle citation ». Ils prennent le bandeau de la
  refonte, comme les autres écrans. Leur contenu ne change pas encore.
- Le compte sous le titre dit « 2 travaux », et non plus « 2 collection(s) ».

### Greffon Zotero : recueillir un groupe

- **« Recueillir mes annotations dans Ibid »** lit la bibliothèque sélectionnée dans
  Zotero : sélectionner un groupe puis recueillir fait entrer ses annotations, rangées
  sous « groups/ID » comme par `npm run importer -- --groupe ID`. L'annonce nomme le
  groupe en tête. Sans groupe sélectionné, c'est ta bibliothèque, comme avant.
- La section Ibid d'un document de groupe montre les citations de ce groupe.

### Travaux : saisir un ouvrage absent

- **« en saisir une citation »**, à côté d'un ouvrage que le document cite et qu'Ibid
  n'a pas, ouvre la saisie avec le travail ET le livre : la notice Zotero est déjà
  choisie quand le document la désignait ; sinon son titre est cherché, à choisir
  soi-même.

### Travaux : le nom et la note

- **Renommer un travail** : un clic sur son nom l'ouvre en champ. Un nom déjà porté par
  un autre travail est refusé, pour ne pas mêler deux chapitres.
- **La note du travail** s'affiche sous son nom et s'écrit au même endroit : ce qu'on y
  défend, ce qui reste à faire. Vidée, elle est retirée.

### Zotero : importer un groupe

- **`npm run importer -- --groupe ID`** importe les annotations d'une bibliothèque de
  groupe, comme `--bibliotheque` le fait pour la bibliothèque personnelle. Ce qui en
  vient se range sous « groups/ID » : un groupe et un compte qui porteraient le même
  numéro ne se mélangent pas. `npm run oublier -- --groupe ID` retire un groupe.
- Le recueil depuis le greffon Zotero ne lit encore que la bibliothèque personnelle.

### Travaux : la relecture gardée

- **La relecture du document reste** d'une visite à l'autre (migration 034) : rouvrir un
  travail montre « Citées » et ce qu'on a tranché, sans relire le document.
- « C'est elle » et « Ce n'est pas elle » sont gardés aussi. Une nouvelle relecture
  repart de zéro, et « oublier cette relecture » efface tout.

### Travaux : la dernière copie

- **« copier pour citer »** sur chaque carte d'un travail : la citation part dans le
  presse-papier avec sa référence, et Ibid note quand (migration 033).
- La carte dit **« copiée le 12 déc. »**, et **« pas encore dans le document »** quand
  une relecture faite depuis ne l'y trouve pas.

### Travaux : relire le document

- **« Relire un .docx… »** dans un travail : Ibid lit les références Zotero du document
  et range ce qui y est déjà cité dans un onglet **« Citées »**. Une citation compte
  comme citée quand le document cite son livre à sa page.
- **« Peut-être citées — à confirmer »** : le document cite le livre, mais à une autre
  page. Ces citations restent à part, hors des comptes, jusqu'à ce qu'on dise « C'est
  elle » ou « Ce n'est pas elle ».
- **« Citées dans le document, absentes d'Ibid »** : les livres que le document cite et
  dont Ibid n'a encore aucune citation.
- Le document lui-même n'est jamais gardé.

### Les bibliothèques de groupe Zotero

- **La recherche de livre à la saisie lit aussi tes groupes Zotero** : leurs notices
  s'affichent avec le nom du groupe, et un groupe qui ne répond pas est nommé sous la
  liste.
- **Une notice de groupe entre comme telle** : Ibid retient maintenant si une notice
  vient de ta bibliothèque personnelle ou d'un groupe (migration 032). Deux notices de
  même clé, l'une à toi, l'autre au groupe, restent deux livres.
- L'import et le recueil des annotations lisent toujours la seule bibliothèque
  personnelle.

### Les tags au clavier

- **L'arbre des tags se parcourt au clavier** : les flèches montent, descendent,
  ouvrent et ferment les nœuds ; Entrée choisit un tag.
- **Ranger un tag sans souris** : Ctrl+X (⌘X sur Mac) prend un tag, dans l'arbre ou parmi
  les tags libres, et Ctrl+V le pose sous le nœud choisi. « Ranger à la racine » le
  pose en haut de l'arbre, et Échap annule.

### L'écran Travaux

- **Un écran pour chaque travail** (« Travaux » dans le bandeau et dans la barre du
  téléphone) : un chapitre, un article, un exposé, et les citations qu'on compte y
  mettre, en cartes.
- **L'ordre des cartes est celui du document** : on les glisse par leur poignée, ou on
  les monte et descend au clavier. L'export suit cet ordre (migration 031).
- **Écarter une citation** la garde dans le travail sans la mettre dans le document ;
  l'onglet « Écartées » la reprend.
- **Ce que la citation établit** s'écrit directement sur la carte.
- **Exporter** le travail en Word .docx ou en LaTeX, avec le style et le profil
  choisis ; l'écran prévient avant si des citations n'ont pas de source.
- « + Nouvelle citation, ici » ouvre la saisie avec le travail déjà rempli.

### L'écran Base et sauvegarde

- **Un écran pour la base** (« Base » dans le bandeau, « Plus » sur téléphone) : où
  est le fichier, quand il a été sauvegardé pour la dernière fois, et
  **Sauvegarder maintenant**, vers un dossier « sauvegardes » à côté de la base ou un
  autre qu'on choisit.
- **Restaurer une sauvegarde** se fait toujours dans une base neuve, jamais par-dessus
  celle qu'on a ouverte ; la base restaurée s'ouvre ensuite.
- **Le numéro de bibliothèque Zotero** se donne ici (migration 030). Une base neuve peut
  donc chercher une notice à la saisie sans variable d'environnement.
- On y voit aussi l'état de l'index (avec « Recalculer l'index »), le moteur de lecture
  des pages, les styles CSL et les profils typographiques.

### La recherche de notice Zotero à la saisie

- **Le champ « livre » de la saisie cherche** : on tape un titre, un auteur ou une
  année, et la liste propose les livres déjà dans Ibid, les notices de ta bibliothèque
  Zotero, puis « le nommer à la main ». La notice choisie entre dans Ibid avec la
  citation, pas avant.
- **Zotero fermé ne bloque rien** : la liste le dit, et les deux autres choix restent.
  L'écran s'ouvre et enregistre toujours sans réseau.
- **Un livre nommé à la main** devient un livre sans notice ; il pourra se relier plus
  tard à sa notice.
- La bibliothèque cherchée est celle d'où viennent tes livres déjà importés, ou celle
  que désigne la variable `IBID_ZOTERO_BIBLIOTHEQUE`.

### La barre d'onglets sur téléphone

- **Sur un écran de 640 px ou moins**, la navigation du haut cède la place à une barre
  en bas : Bibliothèque, un rond « + » pour une nouvelle citation, Réviser avec le
  nombre de cartes dues, et « Plus », qui ouvre Importer, Océriser et Tags. Elle est là
  sur chaque écran, et l'onglet de la page où l'on est ressort.

### La page d'une œuvre

- **Une œuvre se lit dans l'ordre du texte** : choisie sous Parcourir › Œuvres, elle
  montre ses citations groupées par livre, sous une frise où chaque citation est un trait
  et chaque livre une bande. Cliquer un livre de la frise ouvre son groupe. Les citations
  sans adresse forment un groupe à part.
- **Le découpage en livres** se pose dans le panneau « Cette œuvre » (« Livre VII, de
  514 a à 541 b »). L'abréviation et les autres noms s'y écrivent aussi (migration 029).
  Le panneau montre aussi les livres d'où viennent les citations et les travaux où elles
  sont citées.
- **« en regard »** dans les outils de la table passe chaque ligne en deux colonnes,
  original et traduction ; une traduction qui manque se dit.

### La page des tags

- **« ranger et fusionner les tags… »**, sous Parcourir › Tags, ouvre une page qui
  montre le thésaurus en arbre et les tags libres en pastilles, chacun avec son nombre de
  citations.
- **Les paires qui se ressemblent** (« éducation » et « education », « caverne » et
  « allégorie de la caverne ») s'affichent à part, avec « fusionner » et « ce sont deux
  tags ». Une paire écartée ne revient pas (migration 028).
- **Fusionner ne perd rien** : les citations, les sous-tags, la couleur Zotero et les
  recherches sauvegardées passent sur le tag gardé.
- **Ranger** : glisser un tag libre dans l'arbre, ou choisir où il est rangé. Un nœud peut
  aussi redevenir libre. Aucune citation ne bouge.
- **Retirer un tag** de toutes ses citations s'annonce avant de se faire.

### Modifier une citation

- **« Modifier… »** dans la fiche ouvre un écran où chaque version a sa section : le
  texte, la langue, le rôle, « à vérifier » et « garder la typographie telle quelle ».
  Corriger une version ne touche pas aux autres.
- **Ce que Zotero avait donné** : quand le texte corrigé diffère de l'annotation
  importée (ou du surlignage de liseuse), la différence s'affiche mot à mot, avec
  « revenir à ce texte ».
- **Les cartes de révision** dont le masque deviendrait faux sont annoncées avant la
  correction.
- **La page de chaque livre**, les tags, les dossiers et la note se modifient sur le même
  écran. La barre du bas dit ce qui va changer (« 3 changements : le texte grec ancien,
  un tag, ma note »), et tout s'enregistre ensemble ou pas du tout.
- **La Bibliothèque retient le lieu où l'on était** pendant la session : on y revient en
  quittant l'écran de modification.

### Agir sur plusieurs citations à la fois

- **Des cases dans la Bibliothèque** : une par ligne, une en tête pour les lignes
  affichées, et Maj-clic pour cocher une plage. « cocher les 160 » prend toute la liste,
  même ce qui n'est pas encore affiché.
- **Le panneau « N citations cochées »** remplace la fiche : les tags et les dossiers de
  la sélection avec leur part (« 2 sur 4 »), pour en retirer ou en ajouter ; ranger dans
  un travail ; marquer « à vérifier » ; copier pour citer, dans l'ordre du texte, une
  citation par paragraphe.
- **Tout ou rien** : chaque geste s'applique à toutes les citations cochées ou à aucune.
- **Supprimer les N…** annonce d'abord ce qui partirait. Si une seule des citations est
  employée dans un travail, rien n'est supprimé.
- **Corrigé** : une marque « à vérifier » posée à la main n'était pas vue par toutes les
  vérifications ; et sous 900 px de large, la liste ne passe plus sous la fiche.

### Ce que la saisie propose, sans jamais l'appliquer

- **Un texte collé d'un PDF** : un bandeau sous le texte signale les mots coupés en fin de
  ligne, les retours à la ligne au milieu d'une phrase, les espaces en double et les
  ligatures (ﬁ, ﬂ). « Réparer » les corrige avant l'enregistrement ; « laisser tel quel »
  garde le texte. Des vers ne sont jamais proposés à la jonction.
- **La langue** : « reconnue : grec ancien, polytonique », avec « l'appliquer ».
- **Le doublon probable** : quand une citation qui commence pareil est déjà dans la base,
  elle s'affiche à part, sous un filet pointillé, avec « c'est la même » et « c'est une
  autre ». C'est une ressemblance, pas un résultat de recherche.

### La saisie refaite

L'écran « Nouvelle citation » prend toute la largeur. Le texte d'abord, dans une zone qui
grandit avec lui, avec un compteur de lignes et de mots et « Joindre les lignes ». En
dessous, on peut ajouter la traduction tout de suite, avec son livre et sa page.

- **Où ça se trouve** : le livre, la page, l'œuvre, l'auteur, l'endroit du texte.
- **Classer** : tags et dossiers en pastilles (le dossier d'où l'on vient est prérempli),
  le travail où la ranger et ce qu'on en fait, une note.
- **Copiée pour citer, elle donnera** : l'aperçu se met à jour pendant qu'on tape, et
  n'écrit rien.
- **Enregistrer et continuer** garde le livre, l'œuvre, les tags et les dossiers pour la
  citation suivante.
- **À vérifier** se pose maintenant à la main, à la saisie ou depuis la fiche de la
  Bibliothèque, et pas seulement sur une page océrisée non relue (migration 027).

Tout entre en une fois : si une partie est refusée, rien n'est écrit.

### La Bibliothèque

La page d'accueil devient la Bibliothèque. À gauche, une barre latérale : Toute la base,
Non classées, les dossiers, Parcourir (auteurs, œuvres, tags), les Travaux et les Vues
(À vérifier, les recherches sauvegardées). Au centre, ce que contient le lieu choisi, dans
une table : le lieu dans l'œuvre, le texte avec sa traduction dessous, les langues, les
tags. La ligne de compte dit si la liste est entière (« 37 citations — toutes, dans
l'ordre du texte »), et « Montrer les 7 dernières » dit combien il en reste.

- **Trier** : dans l'ordre du texte (œuvre par œuvre, puis l'adresse) ou par ajout récent.
- **Texte entier** : par défaut, l'original est coupé à deux lignes et la traduction à
  une ; la bascule montre tout. La coupe n'est que visuelle.
- **Traductions** sous l'original, masquées, ou seules. **Colonnes** au choix.
- **La fiche**, à droite, d'un clic sur une ligne : chaque version avec son livre et sa
  page, « en regard » pour mettre l'original et la traduction côte à côte, les dossiers,
  les tags, les travaux où elle est citée, la note. « Copier pour citer » copie
  l'original, la traduction ou les deux.

Ces réglages tiennent le temps de la session. Les gestes qui étaient sous chaque citation
(ranger, classer, ajouter une version, retirer un usage) sont maintenant dans la fiche.

### Changer de base depuis le bandeau

Chaque écran porte en haut à droite le nom de la base ouverte. Le menu liste les bases
récentes, ouvre une autre base par son chemin, ou en crée une neuve. Le service change de
base **sur place** : même adresse, et le verrou passe d'une base à l'autre. Une base déjà
ouverte ailleurs est refusée, avec l'adresse de l'autre fenêtre. Ouvrir un chemin mal tapé
ne crée rien. La liste des bases récentes est gardée hors des bases, dans
`~/.config/ibid/bases-recentes.json` (`%APPDATA%\ibid` sous Windows).

Au passage, un fichier qui n'est pas une base SQLite se refuse désormais en une phrase,
au terminal comme à l'écran, au lieu de sortir sur une pile d'appels.

### Les dossiers

Un troisième contenant, à côté de la base et des travaux : le **dossier**, un corpus qui
range des citations comme une bibliothèque range des livres. Une citation peut être dans
plusieurs dossiers, et les dossiers s'emboîtent (« Platon › République › Livre VII »).
Supprimer un dossier ne supprime aucune citation.

- **À l'écran**, au-dessus de la recherche : l'arbre des dossiers avec leurs comptes,
  « Toute la base » et « Non classées ». Un clic sur un dossier liste ce qu'il contient, sous-dossiers
  compris tant que la case « avec les sous-dossiers » est cochée. On y crée, renomme,
  déplace et supprime un dossier (en deux temps : l'annonce, puis la confirmation). Sous
  chaque citation, ses dossiers en pastilles, et le geste pour l'y ranger ou l'en sortir.
- **Au terminal** : `npm run dossiers` (`--liste`, `--creer`, `--ranger`, `--sortir`,
  `--renommer`, `--deplacer`, `--supprimer`, `--citations`).
- **Dans le schéma** : migration 026, tables `folder` et `folder_passage`. La sauvegarde
  les emporte, et remet désormais chaque dossier, et chaque nœud du thésaurus, après son
  parent : un dossier déplacé sous un dossier plus jeune faisait échouer la restauration.

## 1.0.0 — 14 décembre 2026

Première version stable : `main` reçoit tout ce que `dev` a accumulé depuis la 0.1.0. Avant
de la poser, l'auteur l'a éprouvée sur son Mac — 1115 essais au vert, puis Zotero, le
greffon, Apple Books et le carnet de l'appli Kindle avec ses propres fichiers. La CI passe
sous Ubuntu et Windows.

**Ce qui n'a pas encore été éprouvé en vrai** : l'import d'un EPUB, le grec et l'hébreu de
bout en bout, la corbeille de Zotero, et une liseuse branchée au lieu d'un fichier copié.
Le greffon demande une bibliothèque Zotero liée à un compte zotero.org.

**Les surlignages de l'appli Kindle et d'Apple Books.** `npm run recueillir -- --carnet`
lit le carnet de notes que l'appli Kindle exporte par courriel (HTML ou CSV), et le range
avec ceux de la liseuse Kindle, sans doublon quand les deux disent la même chose.
`npm run recueillir -- --apple-books` lit les surlignages d'Apple Books sur le Mac, sans
rien y écrire. Les deux existent aussi à l'écran, page « importer ». Mêmes garanties que
pour Kindle et Kobo : annonce d'abord, rien de doublé, une citation supprimée ici ne
revient pas. Éprouvés sur les fichiers de l'auteur avant la 1.0.0.

**Un greffon Zotero.** `npm run greffon` assemble un `.xpi` pour Zotero 8 et suivants. Il
fait entrer les annotations de la bibliothèque dans Ibid depuis le menu Outils — annonce
d'abord, écriture ensuite —, et montre sous chaque document les citations qu'Ibid en
tient. Il lit Zotero de l'intérieur : ni l'API locale à activer, ni clé à créer. Une base
déjà remplie par `npm run importer` se partage avec lui sans doublon, sous le même numéro
de bibliothèque. Il a tourné dans le Zotero de l'auteur, en suivant la passe
`pilotage/qa/greffon.md`.

**`npm run migrer` crée de nouveau la base.** Depuis le 19 septembre, la première commande
du README sortait sans rien faire ni rien dire d'utile : deux modules s'attendaient l'un
l'autre au chargement. Les autres commandes n'étaient pas touchées — elles migrent
d'elles-mêmes —, ce qui explique que personne ne l'ait vu.

**Un document LaTeX, qui compile.** `npm run rendre -- MOTS --latex citations.tex` écrit
le même document que `--docx` : les citations, leurs notes de bas de page, l'appel avant
la ponctuation quand le profil le veut, la bibliographie et l'index des passages cités,
dont les pages se calculent à la compilation. Il se compile avec LuaLaTeX, deux passes s'il
porte un index. Le grec et l'hébreu passent ; une citation hébraïque garde ses guillemets
français du bon côté, parce que seul le texte cité change de langue.

**Une citation tirée d'un PDF rouvre le PDF à sa page.** Le lien de retour à la source
sélectionnait l'annotation dans la liste de Zotero, et il restait à ouvrir le fichier et à
chercher la page. `npm run voir` donne désormais un lien `zotero://open-pdf/…` qui ouvre le
lecteur sur la bonne page et y désigne le surlignage. La page ouverte est celle du FICHIER,
et non le libellé qu'on cite : dans un livre à liminaires, la page « 3 » est souvent la
onzième. Un EPUB, qui n'a pas de pages, garde le lien de sélection. Les citations déjà
importées gagnent le lien à la prochaine réimportation, `npm run importer -- --ecrire`.

**Un rang à tiret est refusé, et plus seulement « 1-7 ».** « 514-a » — la façon dont on
écrit Rép. 514a sans y penser — entrait et se rangeait après tous les rangs numériques,
10 compris, pendant que le libellé restait juste. Le README affirmait déjà que la commande
le refusait. Le tiret reste permis dans une composante purement textuelle, `a-b`, `p-oxy`.

**Et une désignation vide ne désigne plus rien.** `--edition=` attachait la seule édition
de la base à une version dont on venait de dire qu'elle n'en avait pas ; une collection
vide choisissait la seule qui existe.

**Une collection se désigne pareil aux quatre portes.** `chercher --dans` ne prenait que
le libellé, `reviser --creer --collection` que l'identifiant — et répondait « aucune
collection chapitre I » à qui venait de la créer sous ce nom —, `rendre` et `passages` les
deux, par un idiome recopié dans les deux fichiers. Les quatre prennent désormais le
libellé, l'identifiant ou un fragment, et refusent en nommant les candidates quand le
fragment en désigne deux.

**La porte d'océrisation demande ce que les deux autres demandent.** Elle prenait
l'édition par son identifiant — un ULID, qu'on ne tape pas, en salle de lecture moins
qu'ailleurs — et ne demandait ni l'œuvre, ni son auteur, ni le rôle. C'est pourtant celle
où l'œuvre est le plus évidente : on photographie un ouvrage qu'on a sous les yeux et qui
ne sort pas.

**Et une image qui n'existe pas se dit.** Un chemin mal tapé rendait l'ENOENT de
`node:fs`, avec neuf lignes de pile et le chemin de l'atelier temporaire dedans. Dans un
lot, la page manquante est nommée sur sa page et n'emporte pas les autres.

**Une citation peut enfin dire ce qu'elle est, et de quelle œuvre.** `citer` prend
`--role` : sans lui, toute citation entrait comme l'original de son passage, et entrer
d'abord une traduction est le cas courant, pas l'exception. L'écran, lui, ne demandait ni
l'œuvre ni l'auteur — une citation saisie là ne pouvait donc jamais paraître sous les
niveaux « auteur » et « œuvre » d'un index locorum, et il fallait repasser par le
terminal. Il demande maintenant les cinq champs, et le reçu relit de la base ce qui a été
écrit, forme à trier de l'œuvre comprise.

**Et une saisie refusée ne laisse plus d'œuvre orpheline.** L'œuvre et son auteur
s'écrivent avant la citation ; un refus après coup les laissait en base sans aucun
passage, invisibles jusqu'à ce qu'on liste les œuvres.

**Une langue mal écrite depuis l'écran ne fait plus sortir le service.** Chaque route de
la couture énumérait les erreurs qu'elle sait rendre lisibles, et la liste de
`/api/versionner` ignorait deux refus ajoutés le jour même à celle de `/api/citer` : la
requête mourait au lieu de répondre. Un refus que le noyau nomme est désormais un TYPE,
que tout ce qui le rattrape reconnaît sans avoir à le connaître — une liste vieillit à
chaque erreur ajoutée, un type non.

**La langue est contrôlée comme une étiquette.** N'importe quelle chaîne entrait :
« francais », « Grec ancien », « zzz ». Trois conséquences muettes — la facette se
dédouble et une recherche restreinte à `fr` rend moins que demandé ; le sens d'écriture se
décide là-dessus, donc un hébreu entré « hébreu » se rend de gauche à droite ; la
collation aussi. Seule la FORME est contrôlée, jamais la langue : `hbo`, `xcl`, `akk`,
`sux`, `grc-x-ibycus` passent. Ce qu'ICU ignore rend un avis, une fois par base, jamais un
refus. Et à l'écran, une langue vidée ne devient plus « fr » en silence.

**Les deux écritures d'une option disent enfin la même chose.** `chercher "e" --tag=mimèsis`
rendait quatre citations au lieu d'une : le critère disparaissait, et l'en-tête ne
mentionnait même pas le tag — la liste était donc cohérente avec une question qu'on
n'avait pas posée. `trouver --base=fichier` ouvrait `ibid.db`, en créait un vide au
passage, et annonçait « Aucune citation dans undefined ». `rendre --style=nom` rendait
sans le style. Trois lecteurs faits à la main ne voyaient pas la forme collée ; il n'y en
a plus qu'un de chaque sorte.

**Une option mal tapée n'entre plus dans la requête.** Cinq commandes sur vingt-cinq
refusaient une option inconnue ; les vingt autres en avalaient la VALEUR.
`rendre --stlye chicago "mimèsis"` cherchait « chicago mimèsis » et répondait « rien » —
indiscernable de « votre citation n'y est pas ». Toutes refusent désormais, et le refus
nomme ce que l'option ignorée aurait coûté.

**Un drapeau ne prend pas de valeur.** `--ecrire=oui` passait le contrôle des options puis
n'était vu par personne : la commande annonçait ce qu'elle FERAIT, à qui venait de
demander qu'elle le fasse.

**Le locator se donne nu, et les deux portes le tiennent.** « p. 273 » saisi tel quel
sortait « p. p. 273 » au rendu. La convention existait depuis le 19 septembre, écrite là
où l'on saisit, et aucune porte ne la tenait. Le refus montre le doublon qui serait sorti.

**Une option donnée sans valeur ne prend plus la suivante.** `citer --texte --langue fr`
enregistrait une citation dont le texte était « --langue », en annonçant que tout allait
bien ; `--langue` en dernière position retombait en silence sur le français, donc une
citation grecque entrait en français. Les vingt-deux commandes lisaient chacune leurs
options avec la même ligne, et la ligne avait ce trou. Elles en partagent une seule
désormais, qui refuse — et qui lit la forme `--option=valeur`, à la fois ce que les gens
tapent et l'issue pour une valeur qui commence vraiment par deux tirets.

**Et les trois façons de dire d'où vient une citation s'excluent.** `--source`,
`--edition` et `--sans-source` données ensemble laissaient l'une sans effet. Les refus
tombent avant que la base ne s'ouvre : une ligne de commande qui se contredit ne laisse
plus une base vide derrière elle.

**Une édition que Zotero ne connaît pas se nomme enfin.** Une photocopie de salle de
lecture, un tiré à part, une édition ancienne : le schéma les prévoyait depuis le premier
jour, aucune commande ne savait en produire une, et le refus qu'on lisait disait le
contraire — « les éditions viennent de Zotero ». `npm run editions` les liste et les
nomme ; `citer --edition` et `versionner --edition` les prennent par leur libellé, pas par
un identifiant. Ce qui vient d'une notice reste à Zotero, et le dire est un refus plutôt
qu'un nom qui disparaîtrait au prochain import.

**Ibid se monte sur une machine qui a Node, et le README le dit.** Quatre lignes —
cloner, `npm install`, `npm start` — et une seule dépendance d'exécution, moins d'un
mégaoctet. Pas d'étape de construction, et pas d'installeur signé : ce que ça coûte et
pourquoi on ne le paie pas est écrit là où on se pose la question.

**Plus aucun drapeau expérimental passé à Node.** Vingt-quatre commandes passaient
`--experimental-sqlite`, inutile depuis le plancher annoncé — et pas inoffensif : Node ne
l'ignore pas quand il le retire, il refuse de démarrer. Toutes les commandes seraient
mortes d'un coup, sur un message nommant Node et pas Ibid, chez qui aurait mis Node à
jour. Elles n'en passent plus, un essai l'interdit, et l'intégration continue le vérifie
sur la version plancher.

**Une citation en vers reste en vers.** `text_raw` gardait les sauts de ligne — c'est
l'invariant 1 — et le rendu les perdait tous : un `\n` dans un `<p>` est une espace. Collée
dans Word ou lue à l'écran, une citation d'Homère ou des Psaumes devenait de la prose, sans
que rien ne le dise. Le presse-papier écrit maintenant `<br/>`, le docx `w:br`, et les
quatre écrans les affichent.

**Et l'océrisation cesse d'en mettre.** Une page porte les coupures de la COLONNE, pas
celles du texte : les lignes retenues se joignent désormais en prose. `--vers` les garde,
et l'écran d'océrisation propose la case. Une ligne qui finit par un tiret se joint sans
espace et **garde son tiret** : « porte-\nparole » redevient « porte-parole », ce qui est
juste et irrattrapable autrement, tandis qu'une vraie césure laisse une trace visible dans
le texte qu'on a sous les yeux au moment de le corriger.

**Une commande peut travailler pendant que l'écran est ouvert.** Le verrou ne vise qu'une
seconde coque : une commande EST le noyau, et ce sont justement `indexer`, `importer` et
`sauvegarder` qu'on veut lancer sans fermer l'écran. Une écriture qui en croise une autre
attend cinq secondes au lieu de tomber sur une erreur SQLite brute.

**Une page s'océrise depuis l'écran, sans éditeur de texte.** C'était le dernier geste qui
demandait autre chose que la fenêtre du navigateur : en ligne de commande, `oceriser`
ouvre `$VISUAL` pour qu'on y coupe le passage. Un quatrième écran le fait — la photo d'un
côté, le texte que la machine en a tiré de l'autre, et la correction qu'on y fait EST la
relecture, exactement comme au terminal.

La page ne quitte pas le navigateur qui l'affiche, et le service ne la garde pas : l'atelier
s'ouvre et se referme dans l'appel qui la lit. C'est plus tenu que la ligne de commande, où
la page vit jusqu'à la fermeture de l'éditeur.

**L'exécutant se donne au lancement** — `npm run coque -- --executant tesseract.json` —,
comme la base. Sans lui, les trois autres écrans marchent et celui-là dit ce qui manque.

**Une citation s'entre depuis l'écran.** C'était le dernier geste courant qui demandait
encore un terminal : entrer une citation voulait dire taper
`npm run citer -- --systeme stephanus --composantes "514 a" --page 273 --texte "…"`. Un
troisième écran, **saisir**, le fait — avec la même lecture d'adresse que la commande, pas
une seconde.

Il ne répond pas « enregistré ». Il relit la citation depuis la base et montre ce qui y
est entré, clé de tri comprise, avec les mots par lesquels elle se retrouvera et un lien
qui les cherche pour de bon.

**Une adresse à moitié donnée est désormais refusée**, à l'écran comme en ligne de
commande. `citer --composantes "514 a" --libelle "Rép. 514a"` sans `--systeme` écrivait la
citation SANS ADRESSE et sortait sur zéro : plus de clé de tri, donc « mes citations du
livre VII dans l'ordre » l'oubliait, et rien ne l'avait dit. Le refus nomme maintenant
l'option qui manque.

**Le projet s'appelle ibid.** Il s'appelait Sitacion. *Ibid.*, pour *ibidem*, « au même
endroit » : la note qu'on écrit quand la référence est celle d'avant.

Ce qui change pour qui s'en sert :

| | avant | maintenant |
|---|---|---|
| base par défaut | `sitacion.db` | `ibid.db` |
| clé Zotero | `SITACION_ZOTERO_KEY` | `IBID_ZOTERO_KEY` (l'ancien nom reste accepté) |
| paquet npm | `sitacion` | `ibid` |

**Une base existante se renomme** — `ren sitacion.db ibid.db` sous Windows,
`mv sitacion.db ibid.db` ailleurs — ou se nomme à chaque
commande par `--base sitacion.db`. Tant qu'elle ne l'est pas, les commandes REFUSENT de
s'exécuter plutôt que de créer une base vide à côté : sans ce garde, une recherche
répondrait « rien » sur dix ans de citations, sans erreur et sans perte, avec un outil qui
aurait seulement l'air de mentir.

**L'ancien nom de la clé Zotero reste lu.** Une variable posée dans un `.bashrc` ou dans
les réglages d'un système ne se renomme pas parce qu'un projet a changé de nom.

Le dépôt, lui, s'appelle encore `Sitacion` sur GitHub : le renommer est un geste à faire
là-bas, et GitHub redirige l'ancien nom.

## 0.1.0 — 19 septembre 2026

> L'étiquette `v0.1.0` existe **en local seulement** : l'environnement où ce numéro a été
> posé refuse la poussée d'une étiquette (403 sur `refs/tags`), alors qu'il accepte celle
> d'une branche. Le commit qu'elle désigne est sur `dev`. À pousser depuis une machine
> ordinaire : `git push origin v0.1.0`.

Première version numérotée. Le dépôt existe depuis le 15 septembre ; ces quatre jours ont
posé le modèle, les deux chemins d'entrée, la recherche, le rendu et un premier écran.

**Citer, de bout en bout.** On importe ses annotations Zotero, on cherche par les mots,
par tag, par collection, par langue ou par édition, et on sort une citation avec sa
référence dans le style CSL de son choix — dans le presse-papier, ou dans un `.docx` où la
référence descend en note de bas de page.

**Le modèle.** Une citation pend d'un *passage*, pas d'une édition ; les versions —
original, traductions, translittération — pendent du passage ; la page appartient à la
version. Un locus porte une clé de tri qui ordonne selon l'ordre du texte, quelle que soit
la façon dont il s'écrit.

**Zotero.** API locale quand Zotero est ouvert, API web sinon, sans que personne ait à le
dire. Un cache local, daté, en lecture seule : la base parle même Zotero fermé. Rien n'est
jamais écrit chez lui. Un item supprimé laisse ses citations orphelines et signalées,
jamais détruites.

**Ce qui n'entre jamais dans le texte cité.** Les mots du lecteur — notes, commentaires —
sont conservés à part. C'est la forme du geste qui décide de qui sont les mots, pas la
présence d'un champ.

**Une coque web locale.** Un service sur la boucle locale, un jeton par session, quatre
gardes qui empêchent une page quelconque de lui parler. Chercher, lire, copier.

**Seize commandes.** Tout ce que le noyau fait s'exerce en ligne de commande, et c'est ce
qui a permis d'éprouver le modèle avant qu'aucun écran n'existe.

**462 essais**, un contrôle de types, et trois contrôles à chaque poussée sur deux versions
de Node et deux systèmes.

### Ce qui n'y est pas

La mémorisation — FSRS, cartes, révision — est cadrée et pas écrite. L'import depuis une
liseuse, l'océrisation et la fusion de passages le sont aussi. Rien ne s'installe encore
sur une machine qui n'a pas le dépôt.
