# L'écart au cadrage — cinq jours après

*20 septembre 2026. Ce que le cadrage du 15 prévoyait, ce qui existe, et ce qui les sépare.*

Ce document n'est ni un bilan ni une feuille de route : c'est une **mesure de l'écart**.
Le cadrage du 15 septembre a produit huit fiches et une ambition en deux phrases ; cinq
jours plus tard, il y a quatorze fiches et un produit qui tourne sur une base réelle. Ce
qui a bougé en dit plus que ce qui a été fait.

## Les chiffres, d'abord

| | 15 septembre | 20 septembre |
|---|---|---|
| Chantiers | 8 | 14 |
| Cases de `Reste` | 340 lignes de fiches, 0 fermée | **305 fermées, 89 ouvertes** |
| Arbitrages | ~37 posés, 0 tranché | **37 tranchés, 14 ouverts** |
| Code | 0 | 12 600 lignes de `noyau`/`coques`/`outils` |
| Essais | 0 | **759**, 0 échec, trois plateformes |
| Migrations | 0 | 20 |
| Interfaces | aucune prévue | 4 écrans |
| Commandes | aucune | 20 |

Cinq journées de travail : 2, 6, 88, 119 et 28 commits. Le corps d'essais pèse presque
autant que le code — 11 800 lignes contre 12 600.

## Le premier écart, et c'est le plus gros : une prémisse fausse

ZOT-2 s'ouvrait sur une phrase écrite comme un constat :

> « C'est le gisement. Tout utilisateur de Zotero a déjà une base de citations qui
> s'ignore, dispersée dans ses PDF sous forme de passages surlignés. »

Le 18 septembre, une bibliothèque Zotero réelle de 5 954 items a été lue par l'API locale.
**Zéro annotation.** 450 notes, dont deux contenant une citation en bloc. 2 981 captures
HTML pour 141 PDF — on n'annote pas une capture web.

La phrase était une hypothèse. Elle ne l'était pas donnée pour.

Trois conséquences, toutes encore en vigueur :

1. **MOD-3 est passé en attente** — il existait pour rapprocher des passages venus de
   l'import, et il n'y avait rien à rapprocher. Le chantier reste juste ; il n'a plus
   d'objet. Quatre arbitrages ouverts dorment là.
2. **Le premier usage utile a changé de chemin.** Le cadrage supposait que les citations
   arriveraient par import. Ce qui manquait d'abord était une **saisie** — et c'est ce qui
   a été construit.
3. **IMP-1 est né de ce trou**, le 19 septembre, et il ne vise pas les PDF de Zotero mais
   les **liseuses**. Là où le cadrage voyait la porte d'entrée, il n'y avait personne ; la
   vraie porte est ailleurs, et elle n'était pas cadrée.

## Le second écart : le cadrage ne couvrait que la moitié de son ambition

`CLAUDE.md` dit depuis le **premier commit** :

> « Deux publics, deux verbes sur le même objet : *mémoriser* une citation et *citer* une
> citation. »

Les huit fiches du même jour — MOD-1, MOD-2, TYP-1, ZOT-1, ZOT-2, ZOT-3, RCH-1, REN-1 —
ne couvrent **que citer**. Aucune ne porte la mémorisation. Ni interface, ni océrisation,
ni outillage non plus.

Ce n'est pas un oubli de rédaction : c'est un cadrage qui a décrit son ambition puis
planifié la moitié. Le déséquilibre s'est réglé le 19 septembre, quand cinq chantiers sont
apparus d'un coup — MEM-1, IHM-1, OCR-1, IMP-1, INF-1. Quatre sur cinq sont du produit.

**Le second verbe existe aujourd'hui** : FSRS-6 porté et éprouvé contre les valeurs
publiées de son implémentation de référence, cinq modes de cartes, un écran de révision
qui écrit. Il est plus jeune que le premier de quatre jours, et c'est visible : deux de ses
cases ouvertes demandent une séance réelle sur une base réelle.

## Où en sont les deux verbes, concrètement

**Citer** tient de bout en bout : une source rapatriée de Zotero, une citation saisie à
l'écran ou océrisée depuis une photo, retrouvée par ses mots sans accents, rendue avec sa
référence par un style CSL, collée dans Word ou exportée en docx avec la référence en note
de bas de page. Les quatre écrans couvrent le geste courant ; plus rien n'exige la console.

**Mémoriser** tient aussi : poser des cartes par lot ou par geste, cinq modes, l'ordonnance
FSRS, un écran qui sert, retourne et note. Ce qui manque n'est pas une pièce mais une
épreuve : combien de cartes dues, en combien de temps, sur une base qu'on n'a pas fabriquée.

## Ce qui est tenu par la machine, et ce qui repose sur la discipline

Les sept invariants ne sont pas gardés de la même façon, et c'est utile à savoir.

| | Tenu par |
|---|---|
| 1 · `text_raw` intouchable | essais d'identité octet pour octet, et le rendu ne le touche pas |
| 2 · une citation pend d'un passage | le schéma, dès la première migration |
| 3 · la page appartient à la version | le schéma, et un essai de l'écran |
| 4 · Zotero fait foi | ZOT-1 livré : cache daté, jamais réécrit vers lui |
| 5 · aucune suppression en cascade | essais ZOT-2 : un item disparu laisse ses citations |
| 6 · un locus porte une clé de tri | un CHECK du schéma, et un refus ajouté le 20 |
| 7 · exhaustif et approchant ne se mélangent pas | **rien encore** — rien d'approchant n'existe |

L'invariant 7 est le seul qui ne soit éprouvé par rien, et pour une raison saine : aucune
recherche approchante n'a été écrite. La case d'IHM-1 le dit et garde l'avenir.

## Deux choix techniques qui ont tenu, et qu'il faut savoir pour la suite

**La recherche est un balayage, pas un index inversé.** `LIKE` sur la clé de repli, mesuré
au banc : 4 ms sur 10 000 citations, 43 ms sur 100 000, et le seuil de 100 ms tient jusque
vers deux cent mille. FTS5 n'est pas nécessaire — ce qui est une bonne nouvelle, parce que
rien ne garantit que le socle d'un greffon Zotero l'expose. La case reste ouverte pour cette
vérification-là, pas pour la performance.

**Le noyau est en TypeScript, un seul écrivain, SQLite.** La décision du 16 septembre a
tenu cinq jours sans être rouverte, et elle a payé deux fois : la coque web n'a coûté aucune
chaîne de compilation, et l'océrisation, seul traitement qui gagnait à un autre langage,
sort du processus par un contrat de fichiers.

## Les enchaînements — ce qui débloque quoi

Quatre chantiers sont à une ou deux cases de la clôture, et **trois de ces cases ne se
ferment que sur la machine de l'auteur** : un collage vérifié dans Word (REN-1), une séance
réelle (MEM-1), un relevé de liseuse (IMP-1). Ce n'est pas un blocage administratif, c'est
la structure du projet : un outil de lecture savante se juge sur des données qu'on n'a pas
fabriquées.

L'ordre qui se déduit des dépendances, et non des envies :

1. **La passe de QA du cheminement** libère l'organisation visuelle — on redessine mieux un
   chemin qu'on a parcouru — et alimente REN-1 (Word, LibreOffice) et MEM-1 (la séance).
2. **Le relevé d'une liseuse réelle** libère les cinq arbitrages d'IMP-1, dont l'identité
   d'un surlignage Kindle. Sans lui, écrire l'import serait deviner.
3. **IMP-1 écrit** rend son objet à MOD-3, en attente depuis le 18 : des passages sans locus
   à rapprocher.
4. **L'organisation visuelle** conditionne l'empaquetage, différé le 20 pour cette raison
   exacte : un paquet ne fige pas une distribution, il fige une forme.

ZOT-3 (huit cases, différé) attend toujours ce qu'il attendait : que ZOT-2 soit éprouvé sur des
annotations réelles, qui n'existent pas encore.

## Le projet par rapport à son ambition

L'ambition de départ tient en une phrase : **une base de citations pour les humanités, où
l'unité première est la citation et non le document.** Ce qui la distinguait était nommé —
ni Zotero, qui gère les sources, ni Readwise, qui gère des surlignages sans appareil
critique.

Cinq jours plus tard, la distinction n'est plus une intention : elle est dans le schéma. Une
citation pend d'un passage, le passage est un lieu textuel indépendant de toute édition, les
versions pendent du passage et la page appartient à la version. C'est exactement ce que ni
Zotero ni Readwise ne savent dire, et c'est écrit dans vingt migrations plutôt que dans un
manifeste.

**Ce qui manque à l'ambition n'est pas une fonction, c'est un utilisateur.** Le produit sait
faire les deux verbes ; il ne les a pas encore faits pour quelqu'un qui ne l'a pas écrit. Les
trois cases qui demandent la machine de l'auteur en sont le premier pas, et le paquet — qui
demanderait un lecteur de plus — est différé jusque-là pour de bonnes raisons.

Le risque du projet n'est donc plus technique. Il est que le corpus n'arrive jamais : sans
citations venues d'ailleurs, l'outil reste une belle machine à saisir. C'est pour ça
qu'IMP-1 pèse plus lourd que sa place dans le cadrage ne le laissait croire — et c'est
l'écart le plus utile que ces cinq jours ont produit.
