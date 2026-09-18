---
chantier: ZOT-1
statut: interrompu
---

# ZOT-1 — client de lecture Zotero

**Arrêté sur** — transport, détection, temporisation et lots posés et éprouvés contre un
Zotero d'essai, puis une relecture qui a fermé cinq fuites et une
commande de reconnaissance, commit `2f9ccce`. L'épreuve contre un Zotero réel a eu lieu
depuis, et elle a rapporté ce qu'aucun essai n'aurait donné : les deux API n'appellent
pas la bibliothèque personnelle par le même nom.

## Reste

### Arbitrages
- [x] Trancher entre une bibliothèque cliente tierce et un client maison
- [x] Trancher la stratégie d'authentification web : OAuth ou clé saisie par l'utilisateur

### Transport
- [x] Le client détecte l'API locale sur le port 23119 et l'utilise quand elle répond
- [x] Zotero fermé, le client bascule sur l'API web sans intervention de l'utilisateur
- [x] Une clé d'API absente produit un message qui nomme la manœuvre à faire, pas une trace d'exception
- [x] L'API locale désactivée dans les préférences renvoie un 403 qui est traité comme une absence, pas comme une panne
- [x] La clé d'API ne se trouve dans aucun fichier de la base

### Synchronisation
- [x] Une seconde exécution consécutive n'importe aucun item et reçoit un 304
- [x] Les versions issues de l'API locale et de l'API web sont stockées dans des partitions distinctes
- [x] Un 429 déclenche une temporisation et la synchronisation reprend où elle s'était arrêtée
- [x] Le client ne dépasse jamais quatre requêtes concurrentes
- [x] Une bibliothèque de 5 000 items se synchronise par lots sans charger la totalité en mémoire
- [x] Un compteur de version qui recule fait relire la bibliothèque, au lieu de rendre le vide
- [x] Une commande de reconnaissance lit la bibliothèque et rend compte, sans écrire nulle part
- [x] Le client est éprouvé contre un Zotero réel, et les noms de champs sont confirmés
- [x] Un lot demandé au-delà du plafond de l'API n'ampute pas la bibliothèque
- [x] Une bibliothèque qui change pendant la lecture fait recommencer, et la reprise est visible
- [x] Un service muet sur le port local ne suspend pas la synchronisation
- [x] Un identifiant de bibliothèque irrecevable est refusé avant toute requête
- [x] Un refus de l'API locale n'est pas confondu avec son absence, et nomme sa cause
- [x] L'identifiant part tel quel à l'API locale, qui le vérifie — rien ne le remplace en chemin
- [x] Une bibliothèque entrée sous un mauvais nom se retire sans qu'aucune citation disparaisse
- [x] Une règle d'affichage corrigée se propage depuis le cache, sans rouvrir Zotero
- [x] Le cache porte la forme CSL-JSON d'une notice, telle que Zotero la produit

## Contexte

Un seul client, deux URL de base. L'API locale sur `localhost:23119/api/` sert les mêmes
endpoints que `api.zotero.org`, depuis la base SQLite locale : hors ligne, sans quota,
plus rapide. Elle n'existe que sur le client desktop — les apps iOS et Android ne
l'exposent pas, et n'en ont pas besoin puisque leurs données transitent par zotero.org.

La synchronisation incrémentale est déjà résolue par l'API : `?since=` avec la version
de bibliothèque renvoyée par `Last-Modified-Version`. Rien à inventer.

Le piège de version : en Zotero 10+, les versions locales n'ont aucun rapport avec
celles de l'API web. Mélanger les deux compteurs produit une resynchronisation complète
ou, pire, des items silencieusement sautés.

## Décisions du cadrage

**Client maison.** L'arbitrage était formulé autour de `pyzotero` ; le choix d'un noyau
portable le dissout, puisqu'il n'y a pas d'équivalent canonique dans ce runtime. Mais la
réponse aurait été la même : les exigences de cette fiche — partition des compteurs,
plafond de quatre requêtes concurrentes, lots sans tout charger en mémoire, 403 traité
comme une absence — sont des politiques qu'un wrapper fait contourner plutôt qu'appliquer.
C'est peu de code, et chaque ligne y correspond à une case ci-dessus.

**Clé saisie, rangée dans le trousseau du système.** OAuth demande un enregistrement
d'application et une redirection, donc un écouteur local, pour un outil sans composant
hébergé. La clé est simple et se demande au moment où elle sert.

**Elle n'entre jamais dans la base.** Ce n'est pas de l'hygiène : la sauvegarde de ce
produit est une copie du fichier, c'est l'une des raisons du choix de SQLite, et ça ne
tient que si rien de secret n'y entre. Le fichier de base doit rester copiable sans danger.
Pour un usage en ligne de commande, une variable d'environnement ou un fichier à part en
0600.

**Vocabulaire.** Les compteurs de version de cette fiche n'ont rien à voir avec les
`text_version` du modèle. Ils portent le préfixe de leur système —
`zotero_library_version`, `zotero_item_version` — et le mot `version` seul est proscrit
comme nom de colonne. C'est le piège du mélange de compteurs, signalé plus haut, traité au
niveau où il se produit : celui des noms.

## Ce qui est éprouvé, et contre quoi

Tout le Reste ci-dessus est vérifié contre un **Zotero d'essai** : un serveur qui sert les
mêmes formes que l'API réelle — en-tête de version de bibliothèque, pagination, 304, 429
avec `Retry-After` — et qui note ce qu'on lui a demandé. C'est ce qui permet de vérifier
qu'un 403 fait basculer au lieu d'échouer, qu'une seconde exécution ne coûte qu'un
aller-retour, et que la reprise après temporisation repart de l'offset atteint plutôt que
du début.

Ce n'est pas la même chose qu'un Zotero véritable, et la fiche ne prétend pas le
contraire. Deux choses restent à confirmer sur le terrain : que le socle répond bien comme
le stub le suppose, et que les noms de champs sont ceux du schéma publié — ZOT-2 le
signalait déjà, ils n'avaient pas été confirmés au cadrage.

C'est le point précis où une bibliothèque réelle vaut mieux que n'importe quel
raisonnement de plus.

## Relecture du 18 septembre 2026

Cinq façons d'importer moins que la bibliothèque, aucune ne levant d'erreur.

**La plus grosse tenait en une ligne de trop.** S'arrêter à la première page « plus courte
que demandée » est faux, puisque l'API sert au plus cent items quoi qu'on demande :
demander des lots de cinq cents rendait cent items et faisait conclure que la bibliothèque
finissait là. Mesuré : 450 items côté Zotero, 100 importés.

**L'accident que le `## Contexte` nommait déjà.** Si la bibliothèque bouge pendant la
pagination, les offsets ne désignent plus les mêmes items et la suite saute des entrées.
L'API le dit par son en-tête de version — il suffisait de la croire.

**Et deux défauts que le test unitaire du limiteur ne pouvait pas voir**, parce qu'il
testait le limiteur et non son usage : la sonde de détection ne passait pas par lui, et
rien ne mutualisait une détection en cours. Dix parcours simultanés faisaient dix sondes.
Un essai de bout en bout, où le serveur compte lui-même les requêtes en vol, l'a montré en
une assertion.

Leçon reprise de MOD-1 sous une autre forme : le test qui vérifie un mécanisme ne vérifie
pas qu'on s'en sert. Il faut mesurer à l'endroit où la propriété compte — ici côté serveur,
pas côté client.

## Une remarque sur les serveurs d'essai

Arrêter un serveur de test attend la fin des connexions ouvertes, et celle d'un serveur
volontairement muet ne finit jamais. Sans coupure franche, c'est la suite de tests qui pend
— ce qui s'est produit, et qui coûte plus de temps à diagnostiquer qu'un échec franc.

## La main passe

`npm run reconnaitre -- --bibliotheque <id>` lit la bibliothèque et rend compte. Elle
n'écrit ni dans Zotero ni dans une base, donc elle ne peut rien abîmer, et c'est le seul
geste qui reste à faire ici pour que la suite devienne décidable.

Ce qu'elle dira et qu'aucun raisonnement ne peut remplacer : la part d'annotations portant
un libellé de page — c'est elle qui décide si le rattachement de ZOT-2 tient —, la part
portant un commentaire, les couleurs réellement employées, la proportion de PDF face aux
EPUB, et surtout le compte des annotations de forme inattendue, qui doit être à zéro et qui
infirmera le mapping s'il ne l'est pas.

Tant que ce chiffre n'a pas été lu sur une bibliothèque véritable, ZOT-2 et MOD-3 se
cadreraient dans le vide.

## Éprouvé sur le terrain, le 18 septembre 2026

Une bibliothèque réelle de 5961 items, lue par l'API locale, six annotations posées à la
main dans quatre formes différentes.

Contre **Zotero 10.0.3 64 bits sous Windows**, Node 24.13 — ce que cette fiche supposait
sur l'API locale et sur l'indépendance des compteurs depuis Zotero 10 est donc vérifié, et
non plus repris de confiance. Ce qui en sort :

**Les noms de champs sont ceux que le cadrage supposait.** `annotationType`,
`annotationText`, `annotationComment`, `annotationColor`, `annotationPageLabel`,
`parentItem` : tous présents, tous nommés comme prévu. La dernière supposition non
vérifiée du dépôt tombe, et « de forme inattendue : 0 » veut enfin dire quelque chose,
puisque le dénominateur n'est plus nul.

**Deux champs que le cadrage ne connaissait pas**, portés par les six :
`annotationPosition`, qui contient la page et les coordonnées dans la page — c'est de lui
que dépendrait la lecture de la référence en marge — et `annotationSortIndex`, qui est la
clé de tri des annotations dans le document, donnée par Zotero.

**Et un compteur de version qui recule** : 8030 à la première lecture, 24 après une mise à
jour majeure de Zotero, qui migre la base locale et redémarre son compteur.

La cause a changé la réponse. Tant qu'on n'avait que le symptôme, lever une erreur
paraissait juste — un compteur qui recule est anormal. Sachant que c'est une mise à jour,
ce n'est plus une anomalie mais un événement de la vie de tout utilisateur, et l'erreur
obligeait chacun à une manœuvre après chaque mise à jour. Le client abandonne donc le
curseur et relit : l'import étant idempotent, la seule dépense est du temps, là où
s'arrêter coûterait des citations. Commit `aa6585a`.
