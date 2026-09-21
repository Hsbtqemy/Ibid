---
chantier: MOD-4
statut: interrompu
---

# MOD-4 — les portes d'entrée qui manquaient

**Arrêté sur** — la seconde porte, `npm run adresser`, commit `f84dd56`, 21 septembre :
le même passage porte l'adresse d'un autre système — le psaume 51 de l'hébreu est le 50 de
la Vulgate —, et `--preferee` déplace celle que les rendus affichent. Il ne manque plus
qu'une édition nommée en texte libre pour que le jeu d'essai puisse passer par les portes
au lieu du SQL, et elle est une case d'IMP-1.

## Reste

### Arbitrages
- [x] Comment on DÉSIGNE le passage d'accueil : par `designer`, comme quatre commandes le font déjà
- [x] La même porte sert la première traduction et une seconde dans la même langue : deux traducteurs diffèrent
- [x] Une version entrante ne porte pas d'adresse : l'adresse est du PASSAGE, et `adresser` est sa porte
- [ ] Trancher si changer la BASE d'un passage est un geste à offrir, et ce qu'il advient de `derived_from_id`

### La passe adverse du 21 septembre
- [x] Une édition inconnue et une autorité inventée sont NOMMÉES, et ne laissent plus parler SQLite
- [x] Une option que le MODE ne lit pas est refusée — un nom connu ne suffit pas
- [x] Deux modes exclusifs donnés ensemble se refusent, au lieu que l'un soit ignoré
- [x] Une personne reste visible quand sa dernière œuvre a disparu — ce qu'`oublier` produit
- [x] Deux signets d'un même document n'ont jamais le même identifiant, mesuré sur 20 000

### La porte des versions
- [x] Une traduction s'ajoute à un passage déjà saisi, sans passer par le SQL
- [x] La page de la traduction est la SIENNE, et ne touche pas à celle de l'original — invariant 3
- [x] Un passage d'accueil introuvable ou ambigu se dit, et n'entre rien
- [x] La version ajoutée est tirée de celle qu'on a désignée : `derived_from_id` est enfin écrite
- [x] `is_base` ne bouge pas, et la commande dit qu'elle ne sait pas changer de base
- [x] Une version sans langue est refusée : sans elle, la facette de langue est infaisable
- [x] La clé de pliage naît avec le texte : une version qu'aucun mot ne retrouve paraîtrait perdue
- [ ] Le jeu d'essai passe par ces portes, au lieu d'écrire dans `text_version` et `locus` — attend l'édition en texte libre d'IMP-1

### La porte des adresses
- [x] Une adresse d'un autre système s'ajoute à un passage déjà saisi
- [x] Une seconde adresse dans le MÊME système est refusée, en nommant celle qui occupe la place
- [x] `--preferee` déplace la préférence, dans une transaction, et dit laquelle a cédé
- [x] L'index suit la préférée : l'adresse sous laquelle une citation paraît se décide là
- [x] Les mêmes règles de rangs que la saisie, par les mêmes mots

## Contexte

**Comment le trou s'est vu.** Il fallait, pour éprouver l'index de REN-2, un document où
le même passage soit cité plusieurs fois. En base cela existe — `passage_use` est l'acte
de citer, et une collection en contient plusieurs. Dans un document rendu, non : `rendre`
produisait le résultat d'une recherche, et un passage n'y paraissait qu'une fois par
version. La seule façon d'obtenir deux occurrences était donc de donner deux versions au
même passage — et il n'y a pas de commande pour ça.

**Ce que la suite a réglé, et ce qu'elle laisse.** `rendre --collection` (commit
`b0e9117`) rend les usages d'un travail, donc un passage autant de fois qu'il est cité :
l'épreuve de REN-2 n'a plus besoin de deux versions. Le trou de MOD-4 reste entier pour
autant — il ne portait pas sur l'index, mais sur le geste du philologue qui entre
l'original puis sa traduction. Les essais de `collections.ts` posent encore leur seconde
version par un `INSERT` à la main, dans un `versionner` écrit exprès pour ça.

**Ce que ça dit de la méthode, plus que du schéma.** Le jeu d'essai pose ses trois
versions en SQL direct. C'est légitime pour une fixture : elle doit pouvoir écrire des cas
que le produit ne sait pas encore produire. Mais elle a masqué deux choses le même jour.
La forme opaque d'un locus était intenable par la porte d'entrée — la saisie encodait un
intervalle pour tous les systèmes, là où le CHECK de `locus` exige `sort_start IS NULL` —
et personne ne l'avait vu parce que la fixture posait le papyrus à la main. Celle-là est
corrigée. Celle-ci ne l'est pas.

**Quatre fois le même jour.** La cote de forme opaque, l'œuvre, son auteur, la forme à
trier d'un thème : chaque fois le schéma prévoyait le cas, chaque fois aucune commande ne
savait le produire, et chaque fois le jeu d'essai l'écrivait en SQL direct. La version sur
un passage existant est la cinquième, et la seule encore ouverte.

**La règle qu'on en tire** : une fixture qui contourne la porte d'entrée n'éprouve pas la
porte d'entrée. Quand un cas du schéma n'existe que dans le jeu d'essai, il faut vérifier
qu'une commande sait le produire — sinon le schéma tient un cas que le produit ne peut pas
atteindre, et l'écart ne se voit que le jour où quelqu'un essaie.

## Ce que l'ouverture a appris

**L'arbitrage sur la désignation se répondait tout seul.** `designer` existe et sert déjà
à `classer`, `corriger`, `oceriser` et `supprimer`, avec un refus qui nomme les candidates
quand il y en a plusieurs. Il valait mieux le vérifier que le trancher.

Et il a rapporté plus que prévu : on désigne une VERSION, pas un passage. Donc
`derived_from_id` — sixième colonne trouvée ce jour-là que rien n'avait jamais écrite —
devient une évidence plutôt qu'une supposition : « j'ajoute la traduction DE ce texte-là ».
Un arbitrage bien posé rend parfois une donnée gratuite.

**Un essai mal posé a trouvé un vrai défaut.** L'essai de la porte cherchait « chante
déesse » dans « Chante, déesse, la colère » — et ne trouvait rien. Ce n'était pas la porte :
la clé de pliage gardait la virgule, donc deux mots séparés par une ponctuation ne se
retrouvaient jamais côte à côte. Quatre façons normales de chercher sur cinq étaient
muettes. Réglé en TYP-1, version 5 de la règle.

## Ce que la passe adverse a trouvé, et la forme que ça prend

Six défauts, tous dans ce qui venait d'être écrit, tous trouvés en TAPANT les commandes.
Trois familles, et chacune se répète :

**Ce que la base contrôle, la commande doit le nommer.** `--edition` inconnue et
`--autorite` inventée sortaient en `ERR_SQLITE_ERROR` avec la pile. `saisir` nommait déjà
l'édition ; la porte écrite après l'avait oublié, et personne ne contrôlait l'autorité
alors que le rôle l'était, dans la même commande. Une règle appliquée à un endroit sur
deux n'est pas une règle.

**Un nom d'option connu ne protège que de la faute de frappe.** `--tri` existe, mais ne
vaut que pour `--renommer` ; donné avec `--auteur`, il était accepté et ignoré. C'est le
défaut corrigé le matin dans `citer`, reparu l'après-midi. Les modes déclarent maintenant
ce qu'ils lisent.

**Une phrase qui nomme une cause vieillit avec la règle.** Le refus d'une requête
imprononçable énumérait « tirets, marques, espaces », faux depuis que la ponctuation est
entrée dans la règle le matin même. Et la phrase de remplacement accusait « la
ponctuation », faux d'un tiret cadratin. Celle qui reste nomme l'EFFET — « il n'en reste
rien après le repli » — et un essai vérifie qu'elle n'énumère rien.

**Et une leçon sur les essais eux-mêmes.** Le premier essai écrit pour la personne
invisible ne couvrait pas le cas que son nom annonçait : sa base gardait une œuvre, donc
retirer le correctif ne le faisait pas tomber. C'est le troisième essai de la journée à ne
rien prouver — après celui du thésaurus, écrit avec un seul ancêtre, et celui des
ancêtres, qui triait avant de comparer. **Retirer le code pour voir l'essai tomber est le
seul moyen de savoir qu'il éprouve quelque chose.**

**Le troisième arbitrage s'est tranché en écrivant la seconde porte.** « Une version
entrante peut-elle porter une adresse ? » — non, et la question était mal posée : une
adresse appartient au PASSAGE, pas à la version. C'est l'invariant 2 qui le dit, et la
conséquence est qu'il fallait une porte à part plutôt qu'une option de plus sur
`versionner`. Deux gestes, deux commandes ; aucune ambiguïté sur ce qui pend de quoi.

**Pourquoi c'est MOD et pas REN.** Ajouter une traduction à un passage déjà saisi est le
geste central de l'invariant 2, et il touche `text_version`, l'édition, la page et
l'autorité. REN-2 n'en a besoin que pour une épreuve ; le besoin réel est celui du
philologue qui entre l'original grec, puis sa traduction, puis celle d'une autre édition.
