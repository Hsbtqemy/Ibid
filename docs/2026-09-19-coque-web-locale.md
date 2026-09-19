# La première coque — décision de forme

*19 septembre 2026. Prise au cadrage d'IHM-1, avant la première ligne d'interface.*

## La décision

La première coque est une **page servie sur la boucle locale** par le processus qui tient
la base. Pas de greffon Zotero, pas d'Electron, pas de terminal enrichi — pas encore, et
aucun des trois n'est fermé. Pas de cadre d'interface, pas de chaîne de compilation.

## Pourquoi ce n'est pas un choix d'esthétique

Trois contraintes de ce projet convergent vers cette forme, et aucune n'est une préférence.

**Le noyau tourne déjà dans ce runtime.** C'est Node qui exécute le noyau, `node:sqlite`
qui tient le fichier, et le retrait de types de Node qui dispense de compiler. Une coque
web locale hérite de tout ça sans rien porter. Le greffon Zotero, lui, vit dans Gecko :
ni `node:sqlite`, ni `node:test`, ni retrait de types, et FTS5 toujours inconnu — il
demande une chaîne de compilation et un adaptateur de stockage, c'est-à-dire un second
chemin de code là où le projet en veut un seul.

**Ce qu'on affiche est typographiquement difficile.** Grec polytonique, hébreu ponctué,
bidi, isolants directionnels, retraits de bloc, guillemets qui disparaissent au-delà d'un
seuil. Un moteur de rendu de navigateur fait tout cela depuis vingt ans et personne d'autre
ne le fait aussi bien. Un terminal le fait mal, et c'est exactement le contenu du produit.

**Le presse-papier doit porter deux représentations à la fois.** REN-1 l'exige : du HTML
pour que Word garde les italiques et les insécables, du texte brut pour le reste.
L'interface presse-papier d'un navigateur le fait nativement et demande un contexte
sécurisé — `127.0.0.1` en est un. Une coque de terminal ne le fait pas du tout.

## Ce que ça ne résout pas

**Le mobile.** On ne fait pas tourner un service local sur un téléphone, et la note de
runtime le disait déjà. Cette coque est la première, pas la réponse à tout.

**Le greffon.** Il reste souhaitable — c'est là que sont les sources, et c'est le meilleur
onboarding du produit. Il est simplement reporté derrière l'éprouvé, comme ZOT-3 l'est
derrière la lecture.

## La couture, et pourquoi elle est du côté de la coque

L'écran n'ouvre pas la base : il parle au processus qui la tient, et ce processus appelle
les fonctions du noyau. Deux règles en découlent, et elles ne se négocient pas.

**Le noyau reste le seul écrivain.** SQLite sait gérer deux écrivains ; nos invariants,
non. Ils vivent dans le noyau et pas dans le fichier — une seconde page qui ouvrirait la
base écrirait des lignes valides au regard du schéma et fausses au regard du domaine, sans
qu'aucune erreur ne se produise. Le service refuse donc de démarrer deux fois sur la même
base, et le port sert de verrou.

**Le service HTTP vit dans `coques/`, jamais dans `noyau/`.** `noyau/` n'importe rien de
`coques/` — c'est la règle du dépôt —, et la conséquence utile est que le noyau ne
connaîtra jamais `node:http`. C'est aussi ce qui le garde chargeable dans un greffon, où
ce module n'existe pas.

**L'écran ne porte aucune décision.** Ce qui est exhaustif, comment un locator s'annonce,
où vont les insécables, quel texte est le texte de base : tout cela se décide dans le
noyau et se teste sans navigateur. La coque affiche. C'est une règle d'architecture et de
testabilité à la fois — ce qui ne vit qu'à l'écran n'est couvert par rien.

## Un service local est un service

C'est le point qu'on oublie, et il vaut d'être écrit avant d'écrire du code.

Un service qui écoute sur `127.0.0.1` est joignable par tout ce qui tourne sur la machine.
Et — ce qui surprend toujours — par n'importe quelle page ouverte dans le navigateur de
l'utilisateur : rien n'empêche un site quelconque d'envoyer une requête à une adresse
locale. Sur une machine de campus, partagée ou administrée par d'autres, ce n'est pas une
hypothèse d'école.

Trois mesures, décidées ensemble parce qu'aucune ne suffit seule :

1. **N'écouter que sur la boucle locale.** Jamais `0.0.0.0`, qui exposerait la base à tout
   le réseau local — donc, sur un campus, à des milliers de machines.
2. **Un jeton tiré au démarrage**, porté par l'adresse que la commande ouvre. Une page
   tierce peut atteindre le port ; elle ne peut pas deviner le jeton. C'est le mécanisme
   de Jupyter, et il est éprouvé.
3. **Refuser toute requête dont l'origine n'est pas la nôtre.** Le jeton protège du
   devinement, l'origine protège de la requête qu'un navigateur envoie tout seul.

Rien de tout cela ne se rattrape après coup, et ce qu'on protège est le fichier qui porte
vingt ans de lectures.

## Ce qui ferait revenir sur la décision

Que le presse-papier riche s'avère inutilisable depuis un contexte local — ce qui rendrait
l'argument décisif caduc et remettrait Electron en tête.

Que le greffon devienne la priorité produit avant que la lecture soit éprouvée. Ce serait
une décision de produit, pas de technique, et elle se prendrait en connaissance du prix :
une seconde chaîne de compilation et un second chemin de stockage.

Rien d'autre. En particulier, ni l'ajout d'Electron plus tard — il emballe la même page —,
ni l'arrivée du mobile, qui ne se règle dans aucune coque.
