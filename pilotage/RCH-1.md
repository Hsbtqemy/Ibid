---
chantier: RCH-1
statut: clos
---

# RCH-1 — recherche et filtrage

**Arrêté sur** — la passe adverse sur la recherche, commit `6393c6d`, 19 septembre. Clos
le 21 septembre par une DÉCISION et non par du code : le mobile sortant de la v1, la case
« FTS5 dans les trois cibles OU l'index maison décidé et son coût accepté » se referme par
sa seconde branche, déjà mesurée le 19 — 43 ms sur cent mille citations, le seuil de 100 ms
tenu jusqu'à environ deux cent mille sans index inversé. La case attendait une réponse,
pas un travail.

## Reste

### Arbitrages
- [x] Trancher si la recherche sémantique entre dans le périmètre du noyau

### Recherche
- [x] Une requête sans accents remonte les formes accentuées
- [x] Les quatre axes se combinent dans une même requête
- [x] Une requête sur une base de 10 000 citations répond en moins de 100 ms
- [x] Une requête restreinte à une langue ignore les autres versions du même passage
- [x] Une expression entre guillemets cherche la locution exacte
- [x] FTS5 est disponible dans les trois cibles, ou l'index inversé maison est décidé et son coût accepté

### Ce que la passe adverse a ajouté
- [x] Un texte qui se replie sur rien est refusé, au lieu d'élargir la liste en silence
- [x] Une borne qui n'est pas un nombre ne ressort pas en message de moteur de base
- [x] La pagination avance : la suite annoncée n'est pas la page qu'on vient de lire

### Ce que la pose a ajouté
- [x] Une recherche qui désigne un tag supprimé le dit, au lieu de rendre une liste plus courte
- [x] Une recherche sans aucun critère est refusée, et non exécutée sur toute la base
- [x] Le total est exact quand la page est bornée, et la troncature s'annonce

### Recherches sauvegardées
- [x] Une recherche sauvegardée rejouée intègre les citations ajoutées depuis
- [x] Une recherche sauvegardée survit au renommage d'un tag qu'elle utilise
- [x] Une recherche sauvegardée est un prédicat structuré qui référence des identifiants, jamais du texte

## Contexte

Le seuil de 100 ms n'est pas cosmétique : c'est le seuil au-delà duquel une recherche
cesse d'être un geste et devient une attente, et l'usage bascule vers le parcours de
listes. La recherche est la fonction que l'utilisateur exercera le plus souvent.

Attention au piège multilingue : une requête en français ne doit pas remonter deux fois
le même passage sous prétexte qu'il existe en grec et en traduction. L'unité de résultat
est le passage, pas la version.

## Ce que la pose a tranché, le 19 septembre 2026

**Deux étages, et c'est la clé de tout.** Certains axes qualifient le PASSAGE — les
concepts, les collections ; d'autres qualifient une VERSION — le texte, la langue,
l'édition. Les seconds doivent être satisfaits par UNE MÊME version, et c'est le piège
multilingue que le cadrage nommait. Les évaluer séparément — « ce passage a une version
française » ET « ce passage a une version qui porte ces mots » — ferait répondre « en
français » à un passage dont seul l'original grec porte les mots cherchés. Aucune erreur
ne se produirait ; la réponse serait simplement fausse.

**À l'intérieur d'un axe, OU ; entre les axes, ET.** Cocher deux cases d'une même liste
élargit, ajouter un axe restreint. C'est le comportement des facettes partout, et le seul
qui ne surprenne pas.

**Le total est exact même quand la page ne l'est pas.** On ne peut pas rendre cent mille
lignes — la mesure ci-dessous le dit —, mais on peut toujours dire combien il y en a. Ce
que l'invariant 7 interdit, ce n'est pas de borner l'affichage : c'est de montrer
cinquante lignes en laissant croire qu'il n'y en a que cinquante.

**Une recherche qui désigne ce qui n'existe plus le dit.** Un tag supprimé, une collection
close : le prédicat continue de s'exécuter et rend une liste plus courte, sans que rien ne
le signale. C'est l'invariant 7 pris par l'autre bout — la liste n'est pas incomplète par
accident d'index, elle répond à une question amputée. Vérifié à l'exécution et non à
l'enregistrement : un contrôle posé à l'écriture ne verrait pas la suppression qui vient
après.

**Pas de table de liaison entre une recherche et les tags qu'elle utilise.** Elle
permettrait de refuser la suppression d'un tag qu'une recherche référence. Mais MOD-2 a
tranché l'inverse pour les affectations, et une recherche sauvegardée n'a pas à être plus
contraignante qu'une citation.

**Une recherche sans aucun critère est refusée**, à l'exécution comme à l'enregistrement.
Rendre la base entière sous couleur de sélection est le même mensonge qu'une liste
tronquée donnée pour entière.

## Mesure du 19 septembre 2026 — et ce qu'elle change

Sur des citations d'environ 300 signes, base sur disque, médiane de sept tirs :

| | requête sélective | un mot présent partout |
|---|---|---|
| 10 000 citations · 3 Mio | **4 ms** | 50 ms |
| 100 000 citations · 29 Mio | **43 ms** | 1 100 ms |

Le seuil de 100 ms est donc tenu par un simple balayage de la clé de repli, **sans index
inversé**, jusqu'à environ deux cent mille citations. FTS5 n'est pas nécessaire
aujourd'hui, et la construction n'en dépend plus : la case ci-dessus reste ouverte parce
que deux cibles sur trois n'ont pas été vérifiées, non parce qu'elle bloque quelque chose.

Et la colonne de droite dit ce qu'aucun index ne réglerait : le temps d'un mot présent
partout est celui de la FABRICATION des cent mille lignes, pas celui de la recherche. Le
remède n'est pas un index, c'est une page bornée — d'où la forme du module.

Ce qui fait la recherche d'expression exacte, au passage, c'est que la clé de repli est
cherchée telle quelle : une locution est une sous-chaîne, et elle ne coûte rien de plus
que le mot seul. Un index inversé, lui, l'aurait rendue plus chère, pas moins.

## La passe adverse du 19 septembre

Quatre défauts, dont un de la famille qu'on redoute le plus ici : **un critère qui
s'évapore**.

La règle de repli retire les tirets, les marques et les espaces. « — » se replie donc sur
rien, le critère de texte disparaissait, les autres axes restaient — et chercher « — » en
français rendait toutes les citations françaises. Plus long que demandé, et plausible.
Seul, le même texte sortait en erreur de syntaxe SQL.

Il n'y a pas de bonne réponse à cette question. Rendre tout est faux ; rendre rien l'est
aussi, puisqu'une citation dont le texte est « — » a bien une clé vide. Il y a un refus
qui dit pourquoi, et il vit dans le prédicat — donc la recherche et l'enregistrement le
partagent, sans quoi on pouvait enregistrer une question qui élargirait la liste à chaque
rejeu.

Les trois autres sont d'affichage et de bornes, et c'est le même thème : `--page abc`
descendait jusqu'à SQLite, la pagination proposait de repartir de là où elle venait de
commencer, et une page au-delà de la fin affichait un total sans lignes — l'écran qui ment
alors que la requête disait vrai.

## Décisions du cadrage

**La recherche sémantique sort du noyau**, et la raison est d'usage avant d'être de
packaging. Un chercheur qui demande « toutes mes citations sur la mimèsis » a besoin de
savoir que la réponse est exhaustive ; la recherche sémantique échoue en produisant du
plausible, silencieusement, et on ne peut pas vérifier ce qu'elle n'a pas remonté. Pire
pour une base qui doit rester stable sur la durée d'une thèse : changer de modèle change
les résultats sans que rien ne bouge dans les données. Et le besoin qu'elle prétend couvrir
— interroger par les idées — est ce que MOD-2 construit avec le thésaurus et le `claim`.

**La porte est étiquetée, pas murée.** Le sémantique a une vraie valeur en découverte —
« qu'est-ce que j'ai gardé qui ressemble à ça ? » —, là où l'exhaustivité n'est pas
promise. Hors noyau, jamais par défaut, jamais présenté comme exhaustif, et jamais mélangé
à une liste de résultats : c'est l'invariant 7.

**Les vecteurs, s'ils existent un jour, vivent hors du fichier de base.** Ils pèsent lourd,
ils périment au changement de modèle, et ils n'ont rien à faire dans le fichier que
l'utilisateur copie pour sauvegarder vingt ans de lectures. Fichier annexe, supprimable et
reconstructible.

**Les recherches sauvegardées sont des prédicats structurés.** L'exigence de survie au
renommage paraît anodine et interdit de stocker la requête sous forme de chaîne : le
prédicat référence des identifiants, comme les affectations de MOD-2.

**FTS5 est à vérifier avant d'être supposé.** Rien ne garantit que le socle sur lequel
tourne un greffon Zotero expose FTS5, et l'inférence tentante — le lecteur PDF de Zotero
indexe le plein texte — penche probablement du mauvais côté. Le test est de dix minutes :
créer une table virtuelle FTS5 depuis un greffon d'essai. En cas d'absence, la clé de
pliage étant une colonne à nous, la tokenisation nous appartient déjà et un index inversé
maison reste possible : il faut savoir qu'on y perd les positions, la recherche de
locution, la mise à jour incrémentale et le classement. Plan B assumé, pas équivalent.

## Mesure du 16 septembre 2026

FTS5 est présent dans le SQLite qu'embarque Node — vérifié en créant une table virtuelle,
en l'alimentant et en retrouvant une locution grecque. Une cible sur trois.

Restent le socle sur lequel tourne un greffon Zotero, et les runtimes mobiles. La case
ci-dessus ne se coche pas avant les trois.

## Deuxième cible, le 20 septembre 2026

La page « Zotero 10 for Developers » répond pour le socle du greffon, et elle donne raison
à la prudence ci-dessus plutôt qu'à l'inférence. Zotero 10 a réécrit sa recherche plein
texte **sur FTS5** — donc FTS5 tourne bien dans leur SQLite. Mais l'API offerte aux
greffons est `Zotero.DB.loadExtension()`, présentée comme chargeant « une extension SQLite
fournie, par exemple FTS5 » : FTS5 n'est pas compilé dans le moteur, c'est une extension
que Zotero embarque et qu'un greffon charge à l'exécution. Disponible, donc, mais par un
appel propre à Zotero et à partir de la version 10 seulement. L'inférence du cadrage — le
lecteur PDF indexe le plein texte, donc FTS5 est là — arrivait à la bonne conclusion par
un raisonnement faux, ce qui est la pire façon d'avoir raison.

Deux cibles sur trois. Restent les runtimes mobiles, et la case ne se coche pas avant.

Deux autres points de cette page touchent ce chantier.

Les recherches de Zotero 10 acceptent des **groupes de conditions** imbriqués, avec un
`resultLevel` qui dit ce que la recherche rend — item, pièce jointe, note, annotation — et,
à l'intérieur d'un groupe, le niveau auquel les conditions du groupe s'apparient. C'est
notre question posée sur leur modèle : une condition qui porte sur une version
sélectionne-t-elle la version, ou le passage dont elle pend ? L'invariant 2 rend la
question inévitable — une citation pend d'un passage, les versions pendent du passage — et
le prédicat structuré décrit plus haut n'y répond pas encore. Leur réponse est de le faire
dire par la requête plutôt que de le fixer dans le schéma.

Et plusieurs de leurs tables ont reçu une **colonne miroir normalisée** (`nameNormalized`
sur les tags) pour la recherche insensible aux accents. C'est l'arbitrage de TYP-1 —
colonne stockée plutôt qu'index calculé — tranché de leur côté dans le même sens. Le point
qui compte : ils disposent de FTS5, ils l'emploient pour le plein texte, et ils ne s'en
servent pas pour le repli des accents. Ce que la mesure du 16 septembre disait du
tokenizer, leur architecture le dit aussi.
