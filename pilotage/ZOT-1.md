---
chantier: ZOT-1
statut: livré
---

# ZOT-1 — client de lecture Zotero

**Clos le 19 septembre 2026** sur l'invariant 4 éprouvé plutôt que relu, commit `3ea61c8`.
Les vingt-neuf items du `Reste` sont faits ; ce qui vient ensuite — la synchronisation
incrémentale employée par défaut, un second compte Zotero — sera un chantier à soi, pas la
reprise de celui-ci.

**`livré` le 20 septembre**, et par la condition que cette fiche s'était donnée à
elle-même. Elle disait : « `clos` et non `livré` : le dernier commit vit sur `dev`, et
`livré` parle d'intégration — l'écran le démentirait à juste titre. Il le deviendra quand
`dev` rejoindra `main`. » `dev` a rejoint `main` ; `3ea61c8` y vit ; la fiche tient sa
parole.

C'est aussi ce qui répond à une question restée ouverte — `main` reçoit-il chaque
séance ? Non, et c'est cette fiche qui l'avait déjà dit : si `main` suivait `dev` pas à
pas, `livré` ne se distinguerait plus de `clos`, et le démenti de l'écran ne démentirait
plus rien. `main` bouge quand quelque chose mérite d'être appelé livré.

Avant la clôture :
Avant lui, le compteur de synchronisation, écrit pour la première fois, commit `d371221`. Avant lui : transport, détection, temporisation et lots posés et
éprouvés contre un Zotero d'essai, puis une relecture qui a fermé cinq fuites et une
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
- [x] Le compteur de version est écrit, et seulement après que ce qui a été lu est enregistré
- [x] La lecture intégrale reste le défaut : la vitesse se demande, la détection des disparitions ne s'éteint pas toute seule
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
- [x] Le refus d'`oublier` dit les deux raisons qui retiennent une citation — un usage, une dérivée — au lieu de prêter la première à toutes
- [x] Une règle d'affichage corrigée se propage depuis le cache, sans rouvrir Zotero
- [x] Le cache porte la forme CSL-JSON d'une notice, telle que Zotero la produit
- [x] Une citation nomme sa source et compose sa référence CSL sans que Zotero soit ouvert
- [x] Un import entier ne fait que des GET, et c'est le serveur d'essai qui le dit
- [x] Un rapatriement écrit le cache, l'œuvre et l'édition ensemble, ou rien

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

## Le compteur que personne n'écrivait, le 19 septembre 2026

`zotero_sync_state` existe depuis le premier jour de ce chantier. Le client sait s'en
servir depuis aussi longtemps : `?since=`, le 304, le compteur qui recule et qu'on
abandonne, le drapeau `integral` page par page. **Et personne ne l'écrivait jamais.**
`importer` appelait `client.items()` sans argument ; chaque exécution relisait donc la
bibliothèque entière, et la table restait vide — `oublier` comptait et effaçait des lignes
qui n'existaient pas.

**La case était pourtant cochée**, et c'est le point à retenir. « Une seconde exécution
consécutive n'importe aucun item et reçoit un 304 » : l'essai qui la prouve passe la
version à la main, `c.items(premiere[0].version)`. Vrai du client, faux de l'outil. C'est
la troisième fois cette semaine qu'une case cochée par un raisonnement d'un autre niveau se
révèle plus dangereuse qu'une case ouverte — et celle-ci était la plus difficile à voir,
puisque l'essai est juste : c'est la phrase qui promettait davantage que lui.

**L'ordre d'écriture est tout.** Le compteur se note APRÈS que ce qui a été lu est en base,
et seulement en écriture. Noter la version avant enregistre une lecture qu'on n'a pas
faite : l'exécution suivante repart de ce point et ne redemande jamais ce qui n'a jamais été
importé. Une sous-correspondance sans date de péremption, que rien ne signale et que seule
une relecture intégrale rattrape. Dans l'autre sens l'échec est bénin — on relit ce qui
était déjà là, l'import étant idempotent. On paie du temps, jamais des citations. Une
annonce sans `--ecrire` ne note donc rien, et l'essai le tient.

**La source est demandée au client, jamais déduite.** Les compteurs de l'API locale et de
l'API web n'ont aucun rapport depuis Zotero 10 : repasser l'un à l'autre fait sauter des
items en silence. La migration 002 le disait déjà ; il fallait que le code le fasse.

## Ce que la vitesse coûtait, et pourquoi elle n'est pas le défaut

Le premier jet prenait l'incrémental par défaut : c'est ce que la case promet, et c'est ce
qui rend la seconde exécution gratuite. **Trois essais voisins sont tombés d'un coup**, tous
sur la détection des disparitions.

Ils avaient raison. Une lecture incrémentale ne rapporte que ce qui a changé, donc elle ne
peut RIEN conclure sur ce qui a disparu — l'import le disait déjà, très bien, dans son
rapport. Mais prendre l'incrémental par défaut revenait à éteindre cette détection pour
tout le monde, au profit d'une vitesse que personne n'avait demandée. **Un import qui ne
regarde plus ce qui manque ne le dit qu'à qui lit le rapport en entier.**

D'où le défaut inverse : la lecture intégrale, et `--rapide` pour demander l'autre. Et d'où
la migration 016 : `integral_at` date la dernière lecture complète, pour qu'un import rapide
puisse dire « la dernière lecture complète remonte à douze jours » plutôt que de laisser la
phrase s'user jusqu'à ce qu'on ne la voie plus. Une perte qui se chiffre est une perte qu'on
décide ; une perte qui se répète à l'identique est une perte qu'on subit.

C'est un arbitrage, pas une vérité : si la vitesse devient le vrai besoin — une
bibliothèque de plusieurs milliers d'items relue à chaque annotation — le défaut se
renverse en une ligne, et la date est là pour rendre le renversement tenable.

## L'invariant 4 était relu, pas éprouvé

La passe cherchait si le cache pouvait être promu en source de vérité quelque part. **Il ne
peut pas** : `csl` le lit pour composer une référence, ce qui est exactement ce pour quoi
l'invariant le garde, et rien n'écrit dedans depuis la base. Ce module fait ce qu'il dit.

Ce qui manquait était l'épreuve. L'invariant énonce deux choses parfaitement vérifiables, et
ni l'une ni l'autre ne l'était.

**Que la base parle sans Zotero.** « Sans lui, une citation orpheline n'aurait plus de source
à afficher, et la base serait muette chaque fois que Zotero est fermé hors ligne. » C'est
désormais un essai : une citation nomme sa source, et sa référence CSL se compose depuis le
seul cache — auteur, titre, année, page — sans client et sans réseau. Sans quoi **citer
serait un geste qui dépend d'un logiciel ouvert**, ce qui n'est pas ce qu'on construit. Et
quand la forme CSL manque, la référence minimale le dit : appauvrie, elle ne se distingue
pas d'une complète à la lecture.

**Que rien ne remonte vers Zotero.** La case était cochée sur la foi d'une lecture du code —
le client ne spécifie aucune méthode HTTP, donc tout part en GET. Elle l'est maintenant sur
la foi de ce qu'un serveur d'essai a réellement vu passer pendant un import entier. C'est cet
essai-là qui tombera le jour où quelqu'un ajoutera un `POST` pour une bonne raison — écrire
un tag en retour, par exemple — sans voir qu'il touche à l'invariant 4.

## Trois écritures qui ne valaient rien séparément

Le rapatriement posait le cache, l'œuvre et l'édition hors de toute transaction. Une coupure
entre les deux dernières laissait **une œuvre que rien ne désigne** : sans édition pour la
retrouver, elle est invisible à `oublier`, qui passe par les éditions, et indiscernable d'une
œuvre saisie à la main. Les trois tiennent maintenant ensemble ou pas du tout.

**Et ce que les essais ne prouvent pas est écrit dans l'essai lui-même.** Celui du refus —
un item sans clé — tombe avant la première écriture : il passerait donc aussi sans la
transaction. Ce que la transaction protège demande que le processus meure au milieu, et aucun
essai de ce dépôt n'y atteint ; la garantie est structurelle et se vérifie à la lecture. Le
dire vaut mieux qu'une case qui affirmerait qu'on a posé la question. C'est la leçon de la
semaine, appliquée cette fois à un essai que je venais d'écrire.
