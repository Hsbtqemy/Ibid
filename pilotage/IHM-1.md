---
chantier: IHM-1
statut: à venir
---

# IHM-1 — la première coque

**Point de départ** — cadré le 19 septembre 2026, après MOD-2, RCH-1 et l'essentiel de
REN-1. Rien n'est écrit. Une coque web locale, servie sur la boucle locale, pour le verbe
du chercheur : chercher, lire, citer.

## Reste

### Arbitrages
- [x] Trancher quelle coque vient en premier
- [x] Trancher quel geste le premier écran sert
- [ ] Trancher si la coque sait importer, ou si l'import reste en ligne de commande
- [ ] Trancher ce qui se passe quand la base est ailleurs que dans le dossier courant

### La couture
- [ ] Le noyau reste le seul écrivain : aucune requête SQL ne part de l'écran
- [ ] La couture est une surface d'appel testable sans navigateur
- [ ] Une seconde instance sur la même base est refusée, et le dit
- [ ] L'écran ne porte aucune décision : tout ce qui se décide se décide dans le noyau

### L'écran
- [ ] Chercher par les mots, par tag, par collection et par langue, dans le même écran
- [ ] Un résultat se lit avec sa source, son adresse et sa page
- [ ] Une citation se copie, prête à coller dans Word, avec sa référence
- [ ] Une version en hébreu s'affiche dans le bon sens, et se colle dans le bon sens
- [ ] Le grec polytonique et l'hébreu ponctué s'affichent sans fonte à installer
- [ ] L'écran s'ouvre et fonctionne sans aucun accès au réseau

### Ce que la coque n'a pas le droit de faire
- [ ] Une liste bornée montre son total, toujours, et dit qu'elle est bornée
- [ ] L'avertissement d'index périmé est visible à l'écran, pas seulement en console
- [ ] Ce qui est approchant s'annonce comme tel et ne se mêle jamais à une liste exhaustive
- [ ] Aucune mise en forme typographique n'est refaite en CSS : le rendu vient du noyau

### Un service local est un service
- [ ] Le service n'écoute que sur la boucle locale
- [ ] Une page web quelconque ne peut pas parler au service
- [ ] Le service ne démarre pas sans que l'utilisateur l'ait lancé, et s'arrête avec lui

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
