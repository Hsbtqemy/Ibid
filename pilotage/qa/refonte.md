---
passe: Les écrans refaits
chantier: IHM-1
duree: 60 min
derniere: 2026-12-16
---

# QA — les écrans de la refonte

La passe des écrans refaits d'après la maquette du 14 décembre
(`docs/2026-12-14-ecrans.md`), PR 19 à 41. `cheminement.md` décrit encore les quatre
onglets d'avant (citer, saisir, océriser, réviser) : celle-ci la complète, écran par
écran, sans la remplacer pour le trajet de la source au texte cité.

**Sur une base d'essai d'abord, puis sur la vraie.** Les gestes qui écrivent (dossiers,
lot, fusion de tags, suppression) se jouent sur une copie. Avant de commencer :
`npm run sauvegarder -- --vers avant-qa.json`, puis ouvrir la copie avec
`npm start -- --base essai.db`.

**Ce qu'elle ne couvre pas** : ce que `IHM-1.md` donne encore pour ouvert — glisser une
citation sur un dossier, Provenance et Livres dans « Parcourir », les vues Sans source,
À réunir et Entrées cette semaine, « Apprendre », le travail en cours, le mode photo dans
la saisie. Une case qui manque pour ceux-là n'est pas un oubli.

Une largeur de fenêtre compte : faire la passe à pleine largeur, puis rejouer la zone
« Téléphone » à 390 px (outils de développement du navigateur, mode appareil).

### Ouvrir et bandeau

- [ ] `npm start` imprime une adresse avec un jeton ; l'ouvrir donne la Bibliothèque sur « Toute la base », avec son total
- [ ] Le bandeau est le même sur tous les écrans : logo, bouton de base, Bibliothèque · Chantiers · Réviser · une roue dentée (« Réglages » au survol), « + Ajouter » à droite
- [ ] L'entrée de l'écran courant est surlignée, et une seule
- [ ] Le logo « ibid. » ramène à la Bibliothèque depuis n'importe quel écran
- [ ] Couper le réseau puis recharger : chaque écran s'ouvre, polices comprises

### Changer de base

- [ ] Le bouton « base … » ouvre la liste : la base ouverte en tête, cochée, sans chemin, puis « Nouvelle base… » et « Ouvrir une base… »
- [ ] « Nouvelle base… » avec un nom crée une base vide et l'ouvre sur place ; la Bibliothèque affiche 0
- [ ] Revenir à la première par la liste des bases récentes : ses citations sont là, sans relancer le service
- [ ] Dans l'appli, « Ouvrir une base… » ouvre la fenêtre du système, et l'annuler ne change rien
- [ ] Dans l'appli, « Montrer le fichier de la base » le montre dans le Finder ou l'Explorateur
- [ ] La croix d'une base récente la retire de la liste sans toucher au fichier
- [ ] Un chemin qui n'existe pas est refusé, et le refus dit pourquoi
- [ ] Échap, puis un clic à côté, ferment ce menu ; de même pour « Affichage » et le menu de copie

### Bibliothèque, barre latérale et dossiers

- [ ] « Toute la base » et « Non classées » portent chacune un compte, et la somme se vérifie à la main sur une petite base
- [ ] L'icône au bout de « Toute la base » ouvre une fenêtre ; créer un dossier, puis un sous-dossier dedans : chacun porte son compte
- [ ] Le crayon du dossier choisi ouvre la même fenêtre : renommer, déplacer, supprimer ; Échap et un clic à côté la ferment sans rien écrire
- [ ] Le volet gauche est un seul arbre : une icône par ligne, chaque chevron replie sa branche, et le pli tient après un rechargement
- [ ] Le lieu choisi est en bleu, à plat, sans ombre ; « base … » est centré dans son cadre
- [ ] Recréer un dossier au même étage ouvre celui qui existe, et le dit ; à deux étages différents, il y en a bien deux
- [ ] Ranger une citation dans un sous-dossier depuis sa fiche : le compte du sous-dossier ET celui du parent montent de 1
- [ ] Décocher « avec les sous-dossiers » sur le parent : la citation du sous-dossier disparaît de la liste, le compte suit
- [ ] Un parent dont toutes les citations sont dans ses sous-dossiers, case décochée : la case reste visible, l'écran propose de la recocher, et ne propose pas de supprimer le dossier
- [ ] Fenêtre entre 900 et 1100 px : le bouton « Dossiers » ouvre la barre latérale
- [ ] Supprimer un dossier non vide : l'annonce dit combien de citations perdent ce rangement ; après, les citations sont toujours dans « Toute la base »
- [ ] Un dossier qui porte un sous-dossier ne se supprime pas d'un geste
- [ ] « Auteurs » (« Proust, Marcel ») et « Œuvres » listent avec un compte ; un clic sur une œuvre ouvre sa page
- [ ] « Sans auteur », en tête d'« Auteurs », et « Sans œuvre ni livre », en tête d'« Œuvres », ouvrent les citations où la case est vide, et disparaissent quand il n'y en a plus
- [ ] « Auteurs » liste aussi les auteurs des livres de Zotero, une seule fois par nom, et un clic rend leurs citations
- [ ] « sans tag », en tête des tags, ne garde que les citations du lieu qui n'en ont aucun
- [ ] Au pied du volet, les tags sont ceux des citations de la liste ; un clic resserre la liste, un deuxième tag la resserre encore, la croix au-dessus de la table l'enlève
- [ ] « filtrer les tags » réduit les tags affichés ; le crayon à côté mène à la page des tags
- [ ] « Chantiers » liste les chantiers avec leur compte ; un clic filtre la liste sur ce chantier
- [ ] « À vérifier », en tête du volet, montre les lectures non relues ET les citations marquées à la main

### Bibliothèque, liste

- [ ] La ligne de compte dit « N citations » et N est le nombre de lignes une fois tout déplié
- [ ] La recherche tient sur la ligne du compte ; chaque icône dit son nom au survol, et l'entonnoir reste bleu tant qu'un filtre est posé
- [ ] Choisir un filtre change la liste aussitôt ; vider le champ de recherche la rend entière
- [ ] Au-delà d'une page, « Montrer les … suivantes » apparaît ; jamais de défilement sans total
- [ ] Chercher « psyche » propose « ψυχη », et le cliquer trouve ψυχή ; une recherche sans résultat dit qu'il n'y a rien, sans laisser l'ancienne liste
- [ ] « Affichage », traductions : sous l'original (la traduction en petit sous le texte), masquées (elle disparaît), seules (seules les traductions restent)
- [ ] Un clic sur un en-tête (auteur, date…) range la liste, un second la renverse ; le chevron le dit, et les cases vides restent à la fin
- [ ] « Affichage », texte entier : coupé par défaut (deux lignes pour l'original, une pour la traduction), entier une fois activé ; recharger la page garde le choix
- [ ] « Affichage », colonnes : en cocher et en décocher change la table ; colonnes et tri tiennent après avoir fermé et rouvert Ibid
- [ ] « Affichage » ouvert à toutes les largeurs de fenêtre : le menu se lit en entier, rien ne passe sous le volet de gauche
- [ ] Fiche ouverte, flèche de « Copier pour citer », avec les styles de Zotero : le menu et le champ « style » tiennent dans la fiche
- [ ] Une citation en hébreu s'affiche de droite à gauche dans sa cellule, la ligne restant de gauche à droite
- [ ] Des vers saisis sur plusieurs lignes gardent leurs lignes dans la liste
- [ ] « à vérifier » s'affiche en ambre sous le texte concerné
- [ ] Pour un livre de Zotero, auteur, éditeur, lieu et date sont ceux de sa notice
- [ ] La colonne « page » montre la page, ou le repère pour une citation qui en a un ; le livre s'y précise quand l'œuvre est citée dans deux
- [ ] Rangée par « page » : dans un même livre, la page 9 vient avant la page 12
- [ ] Le filtre « livre » ne garde que ce livre, dans l'ordre des pages
- [ ] Une base vide (`npm start -- --base vide.db`) dit « Cette base est vide » avec Importer de Zotero, D'une liseuse et Nouvelle citation ; aucune table vide, aucun réglage d'affichage
- [ ] Chercher « apeikason » dans une base qui contient du grec : « Aucune citation ne contient… » et un bouton « Chercher « απεικασον » » ; le cliquer donne la liste
- [ ] Une recherche sans résultat dans un dossier propose « Chercher dans toute la base » ; avec un filtre posé, « Retirer les filtres »
- [ ] Un dossier vide dit « … est vide » avec « Nouvelle citation ici » ; « Supprimer le dossier » demande un second clic
- [ ] Après une mise à jour de la règle d'index, le bloc ambre « Cette liste est incomplète » apparaît une seule fois ; « Indexer maintenant » le fait disparaître

### Bibliothèque, fiche

- [ ] Cliquer une ligne ouvre la fiche à droite et surligne la ligne en bleu pâle
- [ ] En tête : le lieu en rouge, l'œuvre et l'auteur, « modifier »
- [ ] Chaque version montre SON livre et SA page ; une traduction d'un autre livre montre l'autre livre et l'autre page
- [ ] « en regard » met l'original et la traduction côte à côte ; passer à une autre citation garde la bascule
- [ ] La fiche dit entrée par, dossiers, tags, citée dans ; ajouter un tag depuis la fiche le fait apparaître dans la liste sans recharger
- [ ] « Copier pour citer » puis coller dans Word : le texte typographié et sa référence, guillemets et insécables compris
- [ ] La flèche du bouton propose l'original, la traduction, les deux ; « les deux » colle les deux versions
- [ ] « Ranger dans un chantier » range la citation ; elle apparaît dans « À exploiter » du chantier
- [ ] Cocher « à reprendre au livre » la fait entrer dans la vue « À vérifier »

### Plusieurs citations

- [ ] Cocher une case fait apparaître la barre bleue « 1 cochée sur N » et remplace la fiche par le panneau du lot
- [ ] Maj-clic sur une seconde case coche toute la plage entre les deux
- [ ] La case d'en-tête montre un tiret quand la sélection est partielle, et « cocher les N » coche tout
- [ ] Le panneau donne chaque tag avec sa part (« 1 sur 2 ») ; « retirer » l'enlève des seules citations cochées
- [ ] « ajouter un tag aux N » le pose sur toutes ; la liste le montre aussitôt
- [ ] Ranger le lot dans un dossier, puis dans un chantier : les comptes de la barre latérale suivent
- [ ] « Marquer « à vérifier » » marque toutes les cochées
- [ ] « Copier les N pour citer » colle les citations dans l'ordre du texte, une par paragraphe
- [ ] « Supprimer les N… » annonce d'abord, dit si des usages dans un chantier sont touchés, et n'écrit qu'au second clic

### Ajouter, les trois modes

- [ ] « + Ajouter » ouvre sur Écrire ; Scanner et Importer sont à un clic, et recharger la page garde le mode
- [ ] Un texte commencé dans Écrire est encore là après un passage par Importer
- [ ] Les anciennes adresses `/importer.html` et `/oceriser.html` ouvrent Importer et Scanner
- [ ] Scanner sans moteur : une phrase le dit, avec un lien vers Base, sans commande à taper ni bouton mort
- [ ] Scanner sans langue : la langue est demandée avant le choix de l'image
- [ ] Une page lue s'affiche à gauche, son texte à droite ; la loupe l'agrandit, l'autre icône en change
- [ ] Enregistrer sans rien couper demande « Garder toute la page ? » ; « Annuler » n'enregistre rien
- [ ] D'une page scannée, le livre, la page, les tags et la note entrent avec le texte
- [ ] « À vérifier » laissée cochée : la citation est dans la vue « À vérifier » ; décochée, elle n'y est pas

### Ajouter, écrire

- [ ] La zone de texte grandit avec le texte et garde les retours à la ligne
- [ ] Coller un texte de PDF avec un mot coupé en fin de ligne : un bandeau ambre le signale, avec réparer · voir où · laisser tel quel
- [ ] « réparer » corrige AVANT d'enregistrer ; « laisser tel quel » enregistre le texte exact
- [ ] Coller du grec polytonique : une langue reconnue est proposée, jamais appliquée seule
- [ ] Saisir les premiers mots d'une citation déjà dans la base : un encadré pointillé « approchant » la signale, hors de tout compte
- [ ] Le champ « livre » propose les livres déjà dans Ibid avec leur nombre de citations, puis Zotero, puis « le nommer à la main »
- [ ] Zotero fermé : le groupe Zotero dit qu'il ne répond pas, et la saisie reste possible
- [ ] Choisir une notice Zotero : la citation enregistrée porte ce livre, et la notice n'est rapatriée qu'à l'enregistrement
- [ ] Un livre nommé à la main, un auteur et une page suffisent : l'aperçu donne « (Proust, À la recherche du temps perdu, p. 12) »
- [ ] Nom « Proust », prénom « Marcel » : le reçu dit « Marcel Proust », l'aperçu « Proust »
- [ ] Éditeur « Gallimard », lieu « Paris », date « 1988 » : l'aperçu donne « (Proust, …, Paris, Gallimard, 1988, p. 12) »
- [ ] Choisir un livre déjà dans Ibid remplit son éditeur, son lieu et sa date ; choisir une notice Zotero cache ces champs
- [ ] Dans Modifier, corriger l'éditeur change toutes les citations du livre
- [ ] « Proust, Marcel » tapé dans le nom se répartit entre les deux champs
- [ ] « + auteur » : Deleuze et Guattari sortent « (Deleuze et Guattari, …) »
- [ ] Cocher « traduction » montre le traducteur et passe le rôle à traduction ; décocher fait l'inverse
- [ ] « repère dans l'œuvre » est replié ; rempli puis replié, il dit combien de champs le sont
- [ ] Des rangs sans système sont refusés sur le champ « système », et rien n'est enregistré
- [ ] « Traduction » : la traduction entre avec son livre et sa page, dans la même citation
- [ ] Tags, dossiers, « dans un chantier » avec ce qu'elle établit, et ma note entrent tous avec la citation
- [ ] L'aperçu « pour citer » se met à jour pendant la frappe et suit le profil choisi
- [ ] Quatre icônes au-dessus du texte ; chacune dit son nom au survol, et Ctrl+I, Ctrl+B, Ctrl+Z marchent
- [ ] « Je souligne » : l'aperçu met le mot en italique et finit la référence par « je souligne » ; le surlignage n'y paraît pas
- [ ] Une citation mise en forme se montre pareille dans la liste, la fiche, la page de l'œuvre, Chantiers et Réviser ; une carte à trous ne montre rien au recto
- [ ] Coller depuis Word un passage avec de l'italique, une police et une couleur : seul l'italique reste
- [ ] Copier pour citer et coller dans Word : l'italique et le gras y sont, le surlignage non
- [ ] « Enregistrer et continuer » garde le livre, l'œuvre et les tags, et vide le texte
- [ ] « + Ajouter ici » depuis un chantier préremplit ce chantier
- [ ] Ajouter et Modifier : « Référence » et « Classement » sont écrits en haut de leur cadre, pas sur sa bordure

### Modifier une citation
- [ ] Sur une citation Kindle, ajouter une page : la référence copiée la cite, la fiche montre « p. … · empl. … »
- [ ] Vider cette page : la citation revient à son emplacement
- [ ] Corriger l'emplacement, puis refaire l'import : ni lui ni la page ne bougent
- [ ] Corriger un repère (« 514 a » en « 515 b ») : son écriture suit, et la citation change de place dans l'ordre du texte
- [ ] Ajouter un second repère, choisir celui qu'on affiche, retirer l'autre
- [ ] Changer le traducteur d'une traduction : la Bibliothèque et la référence copiée le montrent
- [ ] Corriger la page d'une citation de Zotero, relire Zotero : la correction reste, et « reprendre celle de Zotero » y revient

- [ ] « modifier » depuis la fiche ouvre une section par version, celle qu'on corrige ouverte
- [ ] Corriger le texte d'une version ne change que cette version ; la Bibliothèque montre la correction
- [ ] Sur une annotation Zotero corrigée : « texte d'origine · Zotero » montre la différence, et « revenir à ce texte » la défait
- [ ] Corriger un texte qu'une carte de révision masque : le bandeau ambre dit que la carte sera à refaire
- [ ] Mettre un mot en gras : « 1 changement : la mise en forme », et la Bibliothèque le montre
- [ ] « garder la typographie telle quelle » : copiée, la version n'est plus retouchée par le profil
- [ ] La barre du bas compte les changements (« 2 changements : le texte grec, un tag ») ; Annuler n'écrit rien
- [ ] « Supprimer cette citation… » annonce d'abord, dit si elle est citée dans un chantier

### Tags

- [ ] « éducation » et « education » apparaissent dans l'encadré pointillé « se ressemblent », avec leurs comptes
- [ ] « fusionner » : les citations de l'un passent à l'autre, le compte est la somme, l'absorbé disparaît
- [ ] « ce sont deux tags » : la paire ne revient plus, même après rechargement
- [ ] Créer un nœud de thésaurus, y glisser un tag libre : il passe dans l'arbre, ses citations ne bougent pas
- [ ] Au clavier : Ctrl+X sur un tag, Ctrl+V sur un nœud le range ; les flèches parcourent l'arbre
- [ ] Le panneau d'un tag : renommer, ranger sous, le rendre libre ; « retirer ce tag des N citations… » ne supprime aucune citation

### Page d'une œuvre

- [ ] Depuis « Toute la base » (plus de 30 citations), ouvrir une œuvre : le nombre de lignes, tous groupes dépliés, est le compte annoncé en tête
- [ ] En tête : l'auteur, le titre, le nombre de citations
- [ ] Les citations se groupent par livre (après « découpée en ») et, dedans, dans l'ordre du texte
- [ ] La frise « Répartition des citations » place un trait par citation, dans l'ordre
- [ ] « Cette œuvre » : l'abréviation et les autres noms s'enregistrent et tiennent au rechargement
- [ ] Ajouter une division (« Livre VII », de 514 a à 541 b) la fait apparaître comme groupe ; la retirer la fait disparaître
- [ ] « Livres » liste les livres de l'œuvre avec leur compte ; « Chantiers » dit où elle est citée

- [ ] Œuvre : poser l'abréviation « Rép. » ; dans la Bibliothèque, une citation au lieu « 514 a » montre « Rép. 514 a », et une au lieu « Rép. 514a » ne le double pas
- [ ] Œuvre : « Copier » une citation de cette œuvre sans style — la référence collée porte « Rép. 514 a »

### Chantiers

- [ ] « + Nouveau chantier » le crée et l'ouvre ; cliquer son nom permet de le renommer, et la note s'écrit dessous
- [ ] « À exploiter » liste les usages avec leur claim ; glisser une carte change l'ordre, et l'ordre tient au rechargement
- [ ] « Écarter » une carte la fait passer dans « Écartées », avec le compte de chaque onglet
- [ ] « Relire un .docx… » avec un chapitre aux champs Zotero : « Citées » apparaît avec ce que le document cite
- [ ] Exporter en .docx un chantier aux livres nommés à la main, puis relire ce fichier : ses citations sont dans « Citées »
- [ ] Les correspondances incertaines vivent à part, en pointillé, « à confirmer » et hors des comptes ; « C'est elle » la range dans Citées
- [ ] « absentes d'Ibid » liste les ouvrages cités sans citation ; « en saisir une citation » ouvre la saisie avec le chantier et le livre
- [ ] Copier une citation depuis sa carte : « copiée le …, pas encore dans le document » s'affiche jusqu'à la relecture suivante
- [ ] Fermer puis relancer le service : la relecture est toujours là, avec son heure
- [ ] Exporter en .docx avec un style Zotero : le fichier s'ouvre dans Word, références en note ; F9 remplit les pages de l'index
- [ ] Exporter en .tex : le fichier se compile avec LuaLaTeX
- [ ] Sur une thèse, « + Sous-chantier » crée « Chapitre I » dessous ; la liste de gauche le montre en retrait, et la Bibliothèque aussi
- [ ] Un second « Chapitre I » sous une autre thèse est accepté ; à la saisie, la liste « chantier » propose « Thèse › Chapitre I » et « Article › Chapitre I »
- [ ] Sur un chapitre, l'ariane « Thèse › » ramène à la thèse ; « ranger sous » le déplace, et ne propose jamais un de ses propres sous-chantiers
- [ ] Sur la thèse, « monter » et « descendre » changent l'ordre des chapitres, à gauche comme dans la liste
- [ ] Exporter la thèse avec « avec ses sous-chantiers » coché : ses citations d'abord, puis celles de chaque chapitre dans l'ordre ; décoché, seulement les siennes

### Réglages

- [ ] L'écran dit le fichier ouvert et la date de la dernière sauvegarde
- [ ] « Sauvegarder maintenant » écrit le fichier, et la date se met à jour
- [ ] « Restaurer une sauvegarde » restaure dans une base NEUVE ; la base ouverte n'est pas touchée
- [ ] La carte Recherche dit l'état de l'index ; « Recalculer l'index » le remet à jour
- [ ] La carte Zotero accepte un numéro de bibliothèque pour une base qui n'a jamais rien importé

### Mode sombre

- [ ] Passer l'ordinateur en sombre : l'écran ouvert suit sans recharger, et aucun écran ne s'affiche en clair avant de basculer
- [ ] Base › Apparence : « clair » et « sombre » l'emportent sur l'ordinateur, sur tous les écrans, et tiennent après fermeture ; « comme le système » rend la main
- [ ] En sombre, le grec, l'hébreu et les vers se lisent sans effort dans la liste, la fiche et la saisie
- [ ] En sombre, un passage surligné se lit sans effort
- [ ] En sombre, la page d'une œuvre (la frise) et une correction affichée dans « Modifier » restent lisibles

### Importer et Réviser

- [ ] Les deux écrans portent le bandeau commun et le compte « … chantiers », jamais « collection »
- [ ] Importer : un fichier Kindle annonce, puis « Faire entrer » écrit ; une seconde fois, tout est « déjà là »
- [ ] Importer : choisir un fichier suffit — la table montre un ouvrage par ligne, et la somme de la colonne « Entreraient » est le compte du haut
- [ ] Importer : changer la langue d'un ouvrage, écrire, puis ouvrir une de ses citations — elle porte cette langue, l'autre ouvrage non
- [ ] Importer : un ouvrage qui ressemble à une notice Zotero montre la suggestion en pointillé ; « Rattacher » change la source ; écrites, ses citations sont dans ce livre de Zotero
- [ ] Importer : « voir les N » déplie les surlignages d'un ouvrage, avec leur page et leur note ; rien n'est écrit
- [ ] Importer, Zotero ouvert : « Relire » annonce, la barre dit « Faire entrer N citations », écrire les fait entrer et la ligne se date
- [ ] Corriger dans Zotero le titre ou l'auteur d'un livre déjà entré, « Relire » puis « Mettre à jour depuis Zotero » : la Bibliothèque montre la correction
- [ ] Mettre un mot en italique dans le lecteur de Zotero, relire : le mot arrive en italique, sans balises
- [ ] Importer, Zotero fermé : « Zotero ne répond pas », avec « Réessayer » ; la Bibliothèque reste lisible
- [ ] Importer : un fichier qui n'est pas une liseuse (une image renommée en .sqlite) donne un titre, « Rien n'a été écrit dans Ibid » et « Choisir le fichier… »
- [ ] Réviser : une carte due se retourne à Espace, et noter la fait passer à la suivante
- [ ] Réviser : l'en-tête dit « N cartes dues — texte à trous …, thème → citation … », et la barre avance à chaque note
- [ ] Réviser : les touches 1 à 4 notent une carte retournée ; dans un menu, Espace ne retourne rien
- [ ] Réviser : choisir un chantier ne garde que ses cartes — le compte baisse, et une citation hors du chantier ne se présente plus
- [ ] Réviser : la séance finie dit « Rien n'est dû » et quand tombe la prochaine carte, avec son adresse ; « Retour à la bibliothèque » y mène
- [ ] Réviser, à 390 px : la pastille de l'onglet Réviser baisse à chaque note

### Téléphone

- [ ] À 390 px, le bandeau ne garde que le logo et la base ; la barre d'onglets est en bas : Bibliothèque · Chantiers · (+) · Réviser · Plus
- [ ] Le « + » central ouvre Ajouter et ses trois modes ; « Plus » ouvre Tags, Réglages
- [ ] Barre du bas : chaque onglet a son icône et son nom dessous, en petit ; la pastille des cartes dues ne couvre ni l'un ni l'autre
- [ ] « + » ouvre un menu Écrire, Scanner, Importer ; un appui ailleurs le ferme
- [ ] Ajouter : écrire un texte sans enregistrer, puis « + » et Scanner, puis « + » et Écrire : le texte est toujours là
- [ ] Ajouter : nom et prénom, éditeur et lieu vont par deux, et aucun texte tapé n'y est coupé trop court
- [ ] D'un écran à l'autre, le titre de l'écran, les titres de cadre et les libellés gardent les mêmes tailles
- [ ] L'onglet de l'écran courant est surligné, Plus compris quand on est sur l'un de ses écrans
- [ ] Bibliothèque : la barre latérale est cachée ; « Dossiers », à droite du titre, l'ouvre
- [ ] Bibliothèque : une liste, pas un tableau — la citation, sa source en une ligne, ses tags ; rien ne défile de côté
- [ ] Une citation de plus de douze lignes est coupée ; « Affichage », « entier » la déplie
- [ ] « Affichage » : choisir le tri et son sens range la liste ; cocher « éditeur » l'ajoute sous la citation
- [ ] Toucher une citation : la fiche prend l'écran ; « Retour à la liste » et le geste « précédent » du téléphone ramènent à la même place
- [ ] « Sélectionner » montre les cases ; toucher deux citations les coche ; « agir sur la sélection » mène au panneau du lot ; « Terminer » décoche tout
- [ ] Le menu des bases tient dans l'écran, sans rien de coupé à droite
- [ ] Chantiers : créer un chantier depuis le téléphone
- [ ] Saisie : tous les champs tiennent dans la largeur, la barre d'enregistrement reste au-dessus de la barre d'onglets, sur une seule ligne
- [ ] Bibliothèque, iPad et ordinateur : l'icône « Liste à lire » remplace le tableau par la liste du téléphone, avec ses cases ; « Tableau » y revient
- [ ] Vue liste, ordinateur : recharger la page garde la vue ; le tri se choisit dans « Affichage » ; « en regard » met la traduction à côté
- [ ] Bibliothèque, iPad : la liste défile, la recherche et les noms des colonnes restent ; de côté, les colonnes suivent leurs noms
- [ ] Bibliothèque, téléphone : le volet « Dossiers » va du bandeau aux onglets, et se ferme en touchant à côté
- [ ] Chantiers, iPad couché : le panneau d'export reste à droite pendant que les cartes défilent
- [ ] Safari, iPhone : barre d'adresse visible, la barre d'onglets reste entière au-dessus d'elle
- [ ] Safari, iPhone et iPad : toucher un champ n'agrandit pas la page ; clavier ouvert, le champ touché reste visible
- [ ] Ajouter, Scanner sur iPad : la page reste en vue pendant que le texte défile ; la loupe l'agrandit dans son cadre
- [ ] Ajouter : après « Enregistrer », le reçu est sous les yeux ; après « et continuer », le texte vide
