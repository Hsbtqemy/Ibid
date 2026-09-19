---
chantier: TYP-1
statut: interrompu
---

# TYP-1 — normalisation à l'entrée

**Arrêté sur** — règle de pliage, collation, calcul des clés, et une relecture qui a fermé
trois sous-correspondances silencieuses, commit `4f9ec20` ; puis la césure, qui rendait
introuvable par ses propres mots toute citation tirée d'un PDF ; puis la comparaison des
étiquettes de langue, réunie en un seul endroit, commit `0823816`, 19 septembre. Ne reste
que l'arbitrage sur le repli optionnel des accents grecs.

## Reste

### Ce que la passe adverse a ajouté
- [x] L'étiquette de langue se compare à un seul endroit, et non à six

### Arbitrages
- [x] Trancher si la clé de recherche est une colonne stockée ou un index calculé
- [ ] Trancher si le repli des accents grecs est systématique ou optionnel à la requête

### Unicode
- [x] Un mot grec saisi en caractères combinants et le même en précomposés produisent la même clé de recherche
- [x] Sigma médian et sigma final se replient sur la même clé
- [x] Une requête sans accents remonte la forme polytonique correspondante
- [x] Une requête sur « oeuvre » remonte « œuvre », et l'inverse
- [x] Une requête en hébreu non ponctué remonte la forme ponctuée
- [x] Les cinq finales hébraïques se replient sur leur forme médiane
- [x] La clé porte le numéro de la règle qui l'a produite, et un changement de règle rend les lignes périmées repérables

### Fidélité
- [x] `text_raw` est identique octet pour octet avant enregistrement et après relecture
- [x] Une chaîne contenant U+202F traverse l'enregistrement et la relecture sans substitution
- [x] Aucune règle typographique ne s'applique à l'entrée

### Tri
- [x] Un tri alphabétique place « å » après « z » en suédois, là où la clé de pliage les rapproche
- [x] Aucun code ne se sert de la clé de pliage pour ordonner, ni de la clé de collation pour rapprocher

### Césure
- [x] Un mot coupé en fin de ligne est recollé et l'opération est enregistrée comme réversible
- [x] « porte-parole » coupé après son trait d'union conserve son trait d'union
- [x] Une liste de résultats amputée par des clés périmées s'annonce comme incomplète

## Contexte

Trois couches à ne jamais confondre : `text_raw` fidèle à la source et jamais modifié,
une clé normalisée pour la recherche, et le rendu qui applique les règles au moment de
sortir — jamais au moment d'entrer.

Le risque silencieux est la recherche en grec polytonique : sans normalisation NFC
systématique, le même mot encodé de deux façons produit deux clés et la recherche
échoue sans rien signaler. L'utilisateur croit alors que le mot n'est pas dans sa base.
C'est le pire type de défaut, et c'est pour ça que ce chantier passe avant tout import.

## Décisions du cadrage

**Colonne ordinaire, écrite par l'application.** Trois raisons convergentes. Le pliage du
grec ne peut pas être délégué au tokenizer : `remove_diacritics=2` retire bien esprits,
accents et iota souscrits, mais le sigma final n'est pas un diacritique — c'est une lettre,
et cette fiche exige que ς et σ se replient ensemble. Une colonne *générée* appelant une
fonction maison rendrait le schéma illisible par tout outil qui ne l'a pas enregistrée, et
ferait échouer le rechargement demandé par MOD-1. Et la règle, une fois à nous, devient un
objet du domaine : versionnée, testée, identique partout.

**La règle porte un numéro de version.** Sans lui, améliorer le pliage oblige à réindexer
en aveugle, faute de savoir quelles lignes sont périmées.

**La règle ne s'hérite d'aucune bibliothèque standard.** JavaScript n'a pas d'équivalent de
`casefold` : `"ς".toLowerCase()` reste `"ς"`. Ce qui semblait une perte au moment de
choisir le runtime est la confirmation que la règle devait s'écrire — dans n'importe quel
langage.

**Le pliage peut sur-rapprocher, jamais sous-rapprocher.** Une correspondance en trop se
voit et s'écarte ; une correspondance manquante se cache, et l'utilisateur croit que le mot
n'est pas dans sa base. C'est le pire défaut possible, et c'est le critère qui arbitre
chaque cas douteux.

**Limite assumée.** Décomposition en compatibilité, retrait des marques combinantes et
pliage de casse donnent d'un coup le grec polytonique, les ligatures d'OCR et — bénéfice
inattendu — l'hébreu ponctué cherché par une requête non ponctuée, puisque les niqqud sont
des marques combinantes. *(« œuvre » ↔ « oeuvre » figurait ici : c'était faux, voir la
mesure ci-dessous.)* Mais c'est agressif : le turc y perd la
distinction du i pointé, et les langues où le rond en chef est une lettre à part entière y
voient « å » et « a » se rejoindre. Sans conséquence pour le grec, le latin, le français et
l'hébreu, et toujours du côté du bruit plutôt que du silence.

**Deux clés, jamais confondues.** Le pliage rapproche, la collation ordonne. Le tri
respecte l'orthographe — « å » après « z » en suédois, « ñ » après « n » en espagnol — et
passe par une collation localisée, que `Intl.Collator` fournit en standard. Si un seul
artefact servait aux deux, la limite ci-dessus serait indéfendable ; séparés, elle est
bornée.

## Mesure du 16 septembre 2026

Le tokenizer ne peut pas tenir ce chantier, et ce n'est plus un raisonnement : c'est
mesuré. Sur SQLite 3.51.2, avec `unicode61 remove_diacritics 2`, une table FTS5 chargée
puis interrogée donne —

| ce qui est stocké | replié sur la requête nue |
|---|---|
| latin précomposé (`élève`) | oui |
| latin décomposé (`e` + accent) | oui |
| grec polytonique (`ἀλήθεια`), précomposé **ou** décomposé | **non** |
| iota souscrit (`ᾳ`) | **non** |
| sigma final (`κόσμος`) | **non** |
| hébreu ponctué | **non** |

L'argument du cadrage était trop prudent : il portait sur le sigma final, au motif qu'il
est une lettre et non un diacritique. En réalité le grec passe entièrement à travers —
accents, esprits et iota souscrit compris —, et l'hébreu ponctué aussi. Le repli latin
fonctionne, ce qui rend le défaut d'autant plus traître : la recherche marche sur le
français, donc rien ne signale qu'elle ne marche pas sur le grec.

C'est exactement le mode d'échec que ce chantier existe pour éliminer, et il serait arrivé
tout seul en faisant confiance au tokenizer.

La clé calculée par nos soins — décomposition en compatibilité, retrait des marques
combinantes, pliage de casse, sigma final — traite les six lignes. L'hébreu ponctué
retrouvé par une requête non ponctuée en est un bénéfice, les niqqud étant des marques
combinantes.

## Ce que la mesure a corrigé, et ce qu'elle a ajouté

**« œ » ne se décompose pas.** Ni « æ ». Unicode les tient pour des lettres et non pour des
ligatures de compatibilité — seules les ligatures de présentation, « ﬁ » et ses sœurs, se
défont toutes seules. La case « oeuvre remonte œuvre » ne tombait donc pas avec la
normalisation, contrairement à ce que cette fiche affirmait : il lui fallait une entrée
explicite dans la règle. L'affirmation avait été écrite de mémoire, puis relue, puis
confirmée — sans jamais être exécutée.

**Cinq entrées que personne n'avait listées : les finales hébraïques.** כ ם ן ף ץ sont au
mot hébreu ce que le sigma final est au mot grec — une lettre qui change de forme en fin de
mot, qu'aucune normalisation ne touche. Sans elles, une requête en hébreu rate un mot sur
deux. Elles se déduisaient pourtant du raisonnement déjà tenu sur le sigma.

**Le turc et le suédois passent du silence au bruit.** Replier le i sans point et le rond
en chef leur fait perdre une distinction de lettres ; ne pas les replier ferait manquer des
résultats. Entre sur-rapprocher et sous-rapprocher, la règle du chantier tranche, et ces
deux cas sont donc du bruit assumé plutôt que des trous.

## La collation ne descend pas dans la base

SQLite ne sait pas appeler ICU, et le runtime n'expose pas l'enregistrement d'une collation
personnalisée. L'ordre alphabétique se fait donc dans le noyau, après lecture, ou
approximativement par les colonnes `sort_*`. L'ordre d'un locus, lui, n'en dépend pas :
c'est exactement pourquoi sa clé de tri est une chaîne dont l'ordre binaire est le bon.

Ça ne retire rien à l'argument qui avait fait pencher le choix de runtime — ICU vivrait
dans l'application quel que soit le langage — mais il fallait savoir où il vit.

## La clé dérivée a quitté la version

Elle est maintenant dans une table à elle. La raison n'est pas l'esthétique : sur la
version, chaque recalcul aurait touché `updated_at`, et une simple amélioration de la règle
aurait marqué toute la base comme modifiée, forçant la resynchronisation de textes qui
n'ont pas bougé d'un octet. Une donnée dérivée se recalcule, ne se synchronise pas, et sa
perte ne perd rien.

## Relecture du 18 septembre 2026

Trois façons de rendre moins que ce qui existe sans le dire — dans le chantier dont c'est
précisément la raison d'être. Aucune ne levait d'erreur.

**Corriger un texte laissait sa clé sur l'ancienne version.** Le compte des périmées
restait à zéro, et le mot nouveau devenait introuvable. C'était le pire des trois, parce
qu'il se déclenche sur le geste le plus banal qui soit : rectifier une coquille dans une
citation qu'on vient de coller. Un déclencheur efface la clé dès que le texte change.

**Les jokers de LIKE vivaient dans la requête.** « % » rendait la base entière, « a_b »
attrapait « axb ». Échappés — et une requête vide rend maintenant le vide, puisqu'elle ne
veut rien dire plutôt que de vouloir dire « tout ».

**Chercher contre un index en retard servait un résultat partiel.** C'est refusé, avec le
remède nommé dans le message d'erreur.

Une leçon d'outillage, payée sur une sonde mal appelée : une migration déjà jouée n'est pas
rejouée, donc retoucher son fichier ne change rien à une base existante. C'est sans
conséquence tant qu'aucune base n'existe — ce qui justifie les retouches à `001` pendant le
cadrage — et ça cesse de l'être au premier utilisateur. Noté dans l'applicateur, où on le
lira.
