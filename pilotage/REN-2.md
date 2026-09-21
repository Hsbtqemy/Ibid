---
chantier: REN-2
statut: interrompu
---

# REN-2 — l'index des passages cités

**Arrêté sur** — le palier venu de la hiérarchie du thésaurus, commit `99d36e8`,
21 septembre : `--niveaux thesaurus,…` déplie « Mythes grecs › Mythes platoniciens ›
Mythe de l'Atlantide » en autant d'étages. Ne reste que l'arbitrage sur ce qu'un usage
doit savoir de sa place dans le document, explicitement mis en attente le 21 septembre —
« on va voir cela ».

## Reste

### Arbitrages
- [ ] Trancher si un usage porte sa place dans le document, ou si elle se recalcule à chaque export
- [ ] Trancher ce qui fait entrée d'index quand un passage n'a pas de locus : rien, ou une entrée nommée autrement
- [ ] Trancher si l'index sort AUSSI en annexe avec les rangs — l'arbitrage a perdu son objet, voir le contexte

### L'index depuis la base
- [x] Une commande rend l'index des passages cités par une collection
- [x] L'ordre est celui du TEXTE, par la clé de tri du locus, et non celui de la saisie
- [x] L'index est groupé par ŒUVRE, et non par édition : deux tirages ne scindent pas une œuvre
- [x] Un passage cité plusieurs fois porte toutes ses occurrences, et leurs rangs
- [x] Ce qui n'a pas de clé de tri est rendu à part, et ne se glisse pas dans la liste ordonnée
- [x] Un passage sans locus se reconnaît à son texte, puisqu'aucun locus ne le nomme
- [x] Le rendu dit que ses nombres ne sont pas des pages
- [x] Une collection qui ne cite rien le dit

### L'index dans le document : notre ordre, ses pages
- [x] Chaque citation porte un signet, dont l'index donne la page
- [x] Le signet survit aux DEUX sorties du paragraphe, appel de note avant ou après la ponctuation
- [x] L'identifiant d'un signet est dérivé de son nom : deux documents rendus dans le même processus ont les mêmes octets
- [x] L'ordre de l'index est celui des clés de tri, et non l'ordre alphabétique de ce qui s'affiche
- [x] Les œuvres suivent leur titre de TRI : « La République » se range sous R
- [x] Un passage cité trois fois porte ses trois renvois, séparés par une virgule
- [x] Une tabulation sépare le libellé de sa première page — une virgule ne convient pas, un locus en contient déjà
- [x] L'index nomme `IndexHeading`, `Index1`, `Index2`, au lieu de poser gras et retrait
- [x] Tout style que le document NOMME, l'archive le DÉFINIT — un `w:pStyle` orphelin est ignoré sans un mot
- [x] Aucune `styles.xml` quand aucun paragraphe ne nomme de style : on n'impose rien à qui n'a rien demandé
- [x] L'annexe commence sur une page
- [x] Chaque `PAGEREF` désigne un signet que le document POSE — vérifié de bout en bout, par la commande
- [x] Les propriétés du paragraphe sortent dans l'ordre du schéma, `w:bidi` avant `w:ind`
- [x] Les renvois `PAGEREF` donnent les bonnes pages — vérifié DANS Word, sur un document de plusieurs pages
- [x] Les pages restent justes après repagination, sans intervention
- [x] Deux occurrences sur la même page ne s'écrivent pas « 12, 12 » — vérifié DANS Word
- [x] Comparer avec le seul renvoi précédent suffit, puisque les pages d'une entrée sont croissantes
- [x] La virgule est dans le champ : une page taie n'y laisse pas « 12, » suivi de rien
- [x] Quand les pages DIFFÈRENT, le champ est transparent : la ligne s'écrit comme avant — vérifié DANS Word

### Les paliers de l'index
- [x] Les niveaux s'empilent dans l'ordre demandé, et s'inversent sur les mêmes données
- [x] Le FEUILLET reste le passage, nommé par son locus : un index dont la feuille est un thème ne dit plus où
- [x] Un passage à deux thèmes paraît sous les deux, et le total compte les passages DISTINCTS
- [x] Un palier vide se dit — « (sans auteur) » — et trie en dernier
- [x] Un niveau qui n'existe pas est refusé, et nomme ceux qui existent
- [x] Les paliers se rangent par COLLATION : par `<`, l'ordre dépendait de l'apostrophe frappée
- [x] La clé de locus reste lexicographique : elle est fabriquée pour ça
- [x] Le docx nomme un style par profondeur, et ne définit que les niveaux qu'il emploie
- [x] Le feuillet est le seul style sans `keepNext` : le reste collerait l'index en un bloc
- [x] Un palier peut venir de la hiérarchie du thésaurus : `--niveaux thesaurus`
- [x] Un tag libre y rend un seul palier — l'axe déplie ce qu'il a au-dessus, jamais moins
- [x] La chaîne va de la racine à la feuille, et `ancetres` tient enfin l'ordre qu'il promettait
- [x] Un thème reçoit sa forme à trier, à la création comme au renommage
- [x] Une forme à trier DÉLIBÉRÉE survit à un renommage ; celle qui suivait le libellé continue de le suivre
- [x] Une œuvre, un auteur et leurs formes à trier se reprennent après coup, sans ouvrir le SQL
- [x] Détacher un auteur ne supprime pas la personne — l'invariant 5, entre nos propres tables

### La porte d'entrée des occurrences
- [x] Une cote de forme opaque entre par la porte normale, sans clé de tri — c'était impossible
- [x] Une œuvre et son auteur entrent par la commande : `work` et `work_creator` n'avaient aucune porte
- [x] Une option inconnue est refusée, au lieu d'emporter en silence ce qu'elle portait
- [x] Un titre à article initial le dit à la saisie, plutôt que de se ranger sous son article
- [x] Le document indexé peut venir des USAGES d'une collection, et non d'une recherche
- [x] Un usage sans texte à rendre se dit, au lieu de raccourcir le document en silence
- [x] Une même citation peut paraître deux fois dans le document rendu, et l'index le montre

### Ce que l'index ne doit pas faire
- [x] Aucune migration : l'index LIT, il n'ajoute rien au schéma
- [ ] Un passage fusionné ne laisse pas deux entrées dans l'index — dépend de MOD-3
- [x] Un index sur une collection supprimée ne perd pas ses usages, qui survivent orphelins
- [x] Et ils restent LISIBLES : une survie qu'aucune commande ne montre est une survie nominale

## Contexte

**Pourquoi ce chantier existe, et pourquoi il n'est pas de la dérive.** Il est né d'une
question posée le 21 septembre, après deux jours passés sur REN-1 à écrire des choses que
Zotero fait déjà : « on n'est pas en train de refaire Zotero ? ». La mesure disait oui en
partie — trois des cinq choses construites étaient sur son terrain. Puis la question
suivante a retourné le tableau : un tableau d'occurrences de citations, en philosophie, où
l'on cite plusieurs fois les mêmes passages, avec en annexe les pages du document où
chacun sert.

C'est l'appareil que Zotero ne peut pas produire, et pas par manque de soin : **son unité
est la source**. Il ne saura jamais qu'on cite trois fois le même endroit de la
*République*, ni dans quel ordre textuel ces endroits se suivent. Notre unité est la
citation, et un passage est un lieu textuel.

**Le champ et la relecture de REN-1 cessent d'être de la conformité.** Le champ marque
l'occurrence dans le document ; la relecture permet l'index d'un chapitre qu'on n'a pas
écrit avec l'outil. Ce sont les rails de ce chantier. La bibliographie, elle, reste ce
qu'on n'aurait pas dû faire.

**La page est le seul point dur.** Un `.docx` ne stocke aucune pagination — les pages
n'existent qu'après mise en page, et c'est le traitement de texte qui les calcule. D'où
deux voies, qui ne sont pas au même niveau de certitude.

La première est acquise : l'index depuis la base, dans l'ordre du texte, avec les rangs
des usages. Exact, vérifiable ici, et utile pour travailler — mais les rangs ne sont pas
des pages, et le rendu le dit en clair.

La seconde est l'index dans le document, avec de vraies pages. Elle a d'abord été écrite
avec des champs `XE` et un champ `INDEX`, de mémoire — le statut qu'avait le champ `ADDIN
ZOTERO_ITEM` avant d'être essayé sur une machine réelle. L'essai a eu lieu, et il a
renversé la voie plutôt que de la confirmer : voir plus bas. Elle est maintenant écrite
avec des champs `PAGEREF` sur des signets, et c'est cette forme-là qui attend encore de
tomber sur un document de plusieurs pages.

**Ce que l'index indexe.** Ce que le document PORTE — et c'est de là que venait le trou.
`rendre MOTS` produit le résultat d'une recherche, où un passage ne paraît qu'une fois par
version : un index bâti là-dessus ne pouvait montrer qu'une occurrence par passage, donc
jamais ce pour quoi il existe. `rendre --collection` rend les usages d'un travail, dans
leur ordre, et la même caverne y sort autant de fois qu'elle est citée. Le schéma le
prévoyait depuis MOD-1 — `passage_use` est l'acte de citer, `passage_use_version` dit
quelles versions un usage rend — et la fonction ne fait que lire.

**Le contrôle négatif, et pourquoi il compte.** Le champ `IF` a été essayé deux fois. La
première sur un cas fabriqué, où deux occurrences tombaient sur la même page : « 1, 2 »
contre « 1, 1, 2 », la collecte marche. La seconde sur le chapitre d'épreuve, où les neuf
occurrences tombent toutes sur des pages distinctes — et la ligne s'est écrite exactement
comme avant, `Rép. 514a → 1, 2, 3`.

Ce second essai ne montre rien de neuf, et c'est précisément sa valeur : **il montre que
le champ ne fait rien quand il n'a rien à faire.** Un mécanisme conditionnel qui mange une
page légitime serait bien plus grave qu'une ligne « 12, 12 », et rien dans le premier essai
ne l'aurait dit. Les deux ensemble couvrent le cas ; aucun ne suffit seul.

**Un arbitrage qui a perdu son objet.** « L'index sort-il aussi en annexe de notre main,
avec les rangs, en plus du champ que Word assemble ? » — la question a été écrite quand
Word assemblait l'index lui-même. Il n'y a plus de champ `INDEX` : l'index est de notre
main de bout en bout, et Word ne fournit que les pages. Il ne reste donc rien à doubler.
Ce qui resterait de la question, si on la reposait : le rendu en texte avec les rangs
(`passages --collection`) a-t-il sa place DANS le document, à côté de celui qui porte les
pages ? La réponse penche vers non — les pages sont strictement meilleures que les rangs,
et elles sont maintenant éprouvées —, mais c'est un arbitrage, pas une évidence, et il
reste ouvert.

## Les paliers, et ce que la demande a révélé

La demande, le 21 septembre : « est-ce qu'on pourrait avoir une entrée dans les citations
pour construire l'index ? Pas dans Word mais dans Ibid — niveau 1 auteur, niveau 2 œuvre,
niveau 3 label personnalisé ; ou inverser certains niveaux. »

**Rien à ajouter au schéma.** Les trois axes existent depuis la première migration, et
chacun porte déjà sa forme à trier : `person.sort_name`, `work.sort_title`,
`concept.sort_label`. C'est l'exigence de l'invariant 6, tenue trois fois de plus que pour
le locus. Le « label personnalisé » est un `concept`, dont l'affectation porte sur le
PASSAGE — la migration 008 le justifie exactement ainsi : « Mimèsis qualifie ce que le
passage dit, pas la traduction par laquelle on le lit ».

**Les deux exemples donnés ne sont pas le même objet, et c'est ce qui décide du dessin.**
« Mythe de l'Atlantide » au premier niveau, avec Platon dessous et le Timée et le Critias
sous lui, rassemble PLUSIEURS œuvres de plusieurs auteurs : c'est un motif. « Mythe de la
caverne » au troisième niveau nomme UN passage. Même table, deux rôles — et c'est pour ça
que le feuillet ne peut pas être le palier : un index dont la feuille serait « mythe de la
caverne » ne dirait plus OÙ, et dire où est la seule chose qu'un index locorum doit faire.
Les paliers groupent ; le passage reste la feuille, nommé par son locus.

**Deux portes manquaient, et la demande les a mises au jour.** `work` et `work_creator`
n'étaient écrites que par le jeu d'essai : un passage saisi à la main n'avait aucune
œuvre, donc l'index par ouvrage — livré depuis des jours — ne pouvait rien grouper sur des
données réelles. Et l'axe auteur aurait été mort-né : rien n'avait JAMAIS lu
`work_creator`.

Pire : `citer --oeuvre "La République"`, avant que l'option existe, a fait entrer quatre
passages sans œuvre en annonçant que tout allait bien. Une option inconnue était ignorée
sans un mot. C'est le troisième défaut de la journée de la même famille, et celui-ci est
dans la porte d'entrée elle-même.

## Jouer sur les entrées, et ce qui manquait pour ça

La question, une fois les paliers vus dans Word : « on aurait la possibilité de jouer sur
les entrées dans Ibid ? » Elle se joue à trois endroits, et deux n'avaient pas de porte.

Les THÈMES, oui, et depuis MOD-2 : `classer` les crée, les affecte, les retire, les
renomme, les promeut en nœuds de thésaurus. Rien à faire.

La FORME À TRIER, non — et c'est elle qui décide de la place d'une entrée. Aucune porte ne
la donnait à un thème, et le renommage la DÉTRUISAIT : « La Rhétorique » rangée sous R
redevenait rangée sous L au premier renommage, et l'index changeait d'ordre sans un mot.
Le commentaire de `renommer` promettait pourtant « sans toucher à rien d'autre ».

La règle retenue ne perd rien dans les deux sens : une forme délibérée — elle ne diffère
du libellé que si quelqu'un l'a voulue — survit ; une forme qui suivait le libellé continue
de le suivre, sans quoi « Le Banquet » renommé « Phèdre » se rangerait sous B. Et la
commande DIT laquelle s'est appliquée, parce que ni l'une ni l'autre n'est évidente.

Les ŒUVRES et les PERSONNES, non : elles n'avaient aucun home. `work` et `work_creator`
étaient écrites par le jeu d'essai et par l'import, jamais lues avant l'index par auteur.
`npm run oeuvres` les liste et les reprend. Une forme à trier ne se découvre fausse
qu'après l'index, donc après la saisie par définition : sans cette porte, la seule issue
était le SQL.

**Ce que quatre découvertes du même jour dessinent.** La cote opaque, la version sur un
passage existant, l'œuvre et son auteur, la forme à trier : chaque fois, le schéma
prévoyait le cas et aucune commande ne savait le produire. Et chaque fois, ce qui l'avait
caché est le même — le jeu d'essai écrit en SQL direct, donc il éprouve des cas que la
porte d'entrée refuse. C'est écrit dans MOD-4, et ça vaut comme règle : **quand un cas du
schéma n'existe que dans la fixture, vérifier qu'une commande sait le produire.**

**Ce qu'un usage ne sait pas encore.** Où il tombe dans le document. Aujourd'hui l'index
se recalcule à chaque export, depuis l'ordre de création des usages — ce qui suffit pour
un document qu'on écrit, et ne suffit pas pour un document qu'on relit. C'est le premier
arbitrage, et il touche le schéma : le trancher avant d'avoir vu un vrai chapitre indexé
serait décider sans données.

**Mis en attente le 21 septembre, exprès** — « bonne question, on va voir cela ». Il ne
se tranche donc pas d'ici : rien ne doit toucher au schéma des usages tant que la réponse
n'est pas venue. Ce qui la fera venir est un chapitre réel indexé, pas un septième
document d'essai.

**Le thésaurus en paliers, et la seule finesse qu'il demandait.** `thesaurus` est le
premier axe qui rend PLUSIEURS paliers pour une valeur — « Mythes grecs › Mythes
platoniciens › Mythe de l'Atlantide » est un chemin, pas une étiquette. Deux dimensions se
croisent donc : un passage porte plusieurs thèmes (plusieurs chemins), et chaque thème
porte plusieurs étages (une suite). Les confondre donnerait soit un arbre plat, soit un
produit cartésien entre un thème et son propre parent.

`ancetres` promettait « du parent immédiat à la racine » sans qu'aucun `ORDER BY` le
tienne : la récursion de SQLite le rend en pratique, rien ne le garantit. L'essai s'en
défiait — il triait avant de comparer, et c'est le signe qu'une promesse n'est pas
éprouvée. Et l'essai qu'on venait d'écrire pour le nouvel axe ne prouvait rien non plus :
avec un seul ancêtre, la chaîne est de longueur un, donc retirer le renversement ne le
faisait pas tomber. Trois étages, et il tombe.

## L'épreuve du 21 septembre, et ce qu'elle a renversé

La voie proposée la veille était de laisser Word assembler l'index lui-même, par des
champs `XE` et un champ `INDEX`. L'épreuve a eu lieu sur une machine réelle, et le
mécanisme marche : Word reconnaît les entrées, les groupe par œuvre — le deux-points fait
le sous-niveau — et applique ses styles `Index 1` et `Index 2`, qu'il tire de ses propres
défauts. C'est de là que vient l'idée de les nommer nous-mêmes : ce sont les bons styles,
et la question « ce n'est pas mieux que ça applique Index ? » est venue de l'essai.

**Et il trie alphabétiquement sur ce qui s'affiche.** Mesuré :

| | |
|---|---|
| ordre du texte, par `sort_start` | Il. IX, 1 · **Rép. 9a** · Il. X, 1 · Rép. 10a · Rép. 514a |
| ordre de Word, alphabétique | Il. IX, 1 · Il. X, 1 · Rép. 10a · Rép. 514a · **Rép. 9a** |

« Rép. 10a » et « Rép. 514a » avant « Rép. 9a », parce que « 1 » et « 5 » précèdent « 9 »
dans l'alphabet. C'est exactement la faute que l'invariant 6 existe pour empêcher, et un
index locorum dans le désordre n'est pas un index locorum. Word range aussi « La
République » sous L, là où l'usage français ignore l'article initial. **Il ne peut pas
faire autrement** : nos clés de tri ne lui sont pas accessibles.

**D'où le renversement.** Chacun fait ce qu'il sait faire : nous ordonnons, Word compte.
Les pages viennent de champs `PAGEREF` renvoyant à des signets posés sur les citations —
le mécanisme de sa propre table des matières —, et l'ordre vient de nos clés. Les champs
`XE` et `INDEX` sont retirés : garder une voie dont on sait qu'elle produit le mauvais
ordre serait livrer une option fausse.

L'épreuve a aussi signalé des sauts de section avant et après l'index. Ils venaient de
`\c "1"`, et il n'y a plus de champ `INDEX` du tout.

**Ce que l'épreuve apprend au-delà de ce chantier.** Un mécanisme qui « marche » peut
produire exactement le mauvais résultat, et la différence ne se voit pas sur un document
d'essai à une page — les quatre entrées y étaient trop peu nombreuses et trop bien rangées
pour que le désordre apparaisse. Ce sont les clés de tri qui ont montré le défaut, pas la
sortie : on a comparé ce que Word rendait à ce que l'invariant 6 exige, et les deux
divergeaient. **Sans invariant écrit, ce défaut se découvrait à l'impression.**

## Ce que le F9 a établi, et ce qu'il n'a pas pu établir

Second essai le même jour, sur les renvois `PAGEREF` : **ils se résolvent**. Word remplace
les « ? » par des numéros, les styles `Index 1` et `Index 2` s'appliquent, et l'ordre ne
bouge pas — il n'est plus de lui. Un signet manquant se serait vu, Word écrivant « Erreur !
Signet non défini ».

**Mais ce document-là tenait sur une page**, et tous les renvois y valaient « 1 » : un
renvoi juste et un renvoi qui désigne le mauvais signet y sont indiscernables. D'où un
troisième essai, sur quatre pages. Rendu :

| entrée de l'index | page |
|---|---|
| DK 22 B 12 | 2 |
| Il. I, 1–7 | 1 |
| Ps 51, 1 | 1 |
| Rép. 9a | 2 |
| Rép. 514a | 1 |
| P.Oxy. 1234 | 3 |

**C'est juste, et la preuve est dans le désordre.** Les pages lues dans l'ordre de l'index
font 2, 1, 1, 2, 1, 3 — elles ne sont pas triées, parce que l'index suit l'ordre du TEXTE
des œuvres et non celui du chapitre. Remises dans l'ordre du document, par le rang des
signets, elles font 1, 1, 1, 2, 2, 3 : croissantes, comme des pages doivent l'être. Un
signet mal câblé aurait rompu cette monotonie.

C'est aussi la première fois que le partage se voit entièrement : `Rép. 9a` est **avant**
`Rép. 514a` dans l'index — notre clé de tri — alors qu'il est **après** dans le chapitre,
page 2 contre page 1. Aucun des deux ordres n'aurait pu produire l'autre.

## La repagination, et le renvoi qui n'a pas bougé

Quatrième essai : un paragraphe ajouté en tête, Ctrl+A puis F9. Toutes les pages ont
glissé d'un rang — **sauf une**.

| | dans l'ordre du document |
|---|---|
| avant | 1, 1, 1, 2, 2, 3, 3, 3, 4 |
| après | 1, 2, 2, 3, 3, 4, 4, 4, 5 |
| écart | 0, +1, +1, +1, +1, +1, +1, +1, +1 |

Le premier renvoi est resté à 1, et c'est ce qui rend l'essai concluant. La première
citation était en haut de la page 1 : un paragraphe de plus la repousse sans la faire
changer de feuillet, tandis que tout ce qui suivait franchit une limite. **Un décalage
appliqué en bloc l'aurait emportée aussi.** Les numéros viennent donc bien de la mise en
page, un par un, et pas d'un calcul qui aurait eu l'air juste.

Vu dans l'index : `Il. I, 1–7 → 1, 5`, le même passage cité au tout début et à la toute
fin du chapitre. C'est précisément ce qu'un index locorum sert à voir.

## Le « 12, 12 », et l'essai qui l'attend

L'essai du 21 septembre avait aussi montré ce que l'index affichait — `Rép. 514a` suivi de « 1, 1, 1 » — et
c'est un cas ouvert, pas un artefact. Un passage cité huit fois dans un chapitre dense
donnerait « 12, 12, 12, 12, 12, 12, 12, 12 » : la ligne devient illisible. **Et nous ne
pouvons pas le corriger de notre côté**, puisque nous ne connaissons pas les pages — c'est
tout l'objet du partage. Word sait comparer deux champs par un champ `IF` imbriqué ;
l'écrire de mémoire produirait soit un document cassé, soit un numéro faux, et un renvoi de
page faux est ce que l'en-tête de `passages-cites.ts` tient pour pire qu'un renvoi absent.
À essayer avant d'écrire — et l'essai a eu lieu. Un document écrit **hors du dépôt**, où
la même entrée figurait deux fois côte à côte, à l'ancienne et avec le champ, sur trois
occurrences dont deux sur la page 1. Word a rendu « 1, 2 » contre « 1, 1, 2 » : il accepte
un champ dans le texte entre guillemets d'un `IF`, ce qui n'était pas une évidence.

La syntaxe est donc entrée dans le code APRÈS l'essai, et pas avant — même protocole que
pour `ADDIN ZOTERO_ITEM`, qui s'était avéré juste à une convention près :

    IF { PAGEREF suivant } = { PAGEREF precedent } "" ", { PAGEREF suivant \h }"

**Comparer avec le seul précédent suffit, et c'est une conséquence mesurée.** Les renvois
d'une entrée sont dans l'ordre du document, par le rang des signets, donc leurs pages sont
croissantes — l'épreuve de repagination l'a montré, 1, 1, 1, 2, 2, 3, 3, 3, 4 — et deux
pages égales sont forcément voisines. Sans cette mesure, il aurait fallu comparer chaque
renvoi à tous ses prédécesseurs, ou se tromper.

Deux détails qui auraient produit du faux : la virgule est DANS le champ, sinon une page
taie laisserait « 12, » suivi de rien ; et le `\h` ne porte que sur le renvoi qui
s'affiche, un opérande de comparaison n'ayant pas à être un lien.

Et un rappel de méthode, contre soi : l'instrument de mesure employé pour lire le document
produit était faux. `<w:t[^>]*>` attrape aussi `<w:tab/>`, donc la tabulation qu'on venait
d'ajouter paraissait absente. On a corrigé un code qui n'avait rien — avant de s'aviser
que c'était le regard qui mentait.
