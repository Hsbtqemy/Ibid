---
chantier: MOD-4
statut: interrompu
---

# MOD-4 — la porte d'entrée d'une version

**Arrêté sur** — la porte ouverte, `npm run versionner`, commit `e2c2ba5`,
21 septembre : une traduction s'ajoute au passage d'un original déjà saisi, et les deux
comptent comme deux occurrences du même lieu textuel. Reste à faire passer le jeu d'essai
par cette porte, et à trancher ce qu'une version entrante peut porter d'une adresse.

## Reste

### Arbitrages
- [x] Comment on DÉSIGNE le passage d'accueil : par `designer`, comme quatre commandes le font déjà
- [x] La même porte sert la première traduction et une seconde dans la même langue : deux traducteurs diffèrent
- [ ] Trancher si une version entrante peut porter une adresse, et ce qu'il advient quand elle contredit celle du passage
- [ ] Trancher si changer la BASE d'un passage est un geste à offrir, et ce qu'il advient de `derived_from_id`

### La porte
- [x] Une traduction s'ajoute à un passage déjà saisi, sans passer par le SQL
- [x] La page de la traduction est la SIENNE, et ne touche pas à celle de l'original — invariant 3
- [x] Un passage d'accueil introuvable ou ambigu se dit, et n'entre rien
- [x] La version ajoutée est tirée de celle qu'on a désignée : `derived_from_id` est enfin écrite
- [x] `is_base` ne bouge pas, et la commande dit qu'elle ne sait pas changer de base
- [x] Une version sans langue est refusée : sans elle, la facette de langue est infaisable
- [x] La clé de pliage naît avec le texte : une version qu'aucun mot ne retrouve paraîtrait perdue
- [ ] Le jeu d'essai passe par cette porte pour ses versions multiples, au lieu d'écrire dans `text_version`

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

**Pourquoi c'est MOD et pas REN.** Ajouter une traduction à un passage déjà saisi est le
geste central de l'invariant 2, et il touche `text_version`, l'édition, la page et
l'autorité. REN-2 n'en a besoin que pour une épreuve ; le besoin réel est celui du
philologue qui entre l'original grec, puis sa traduction, puis celle d'une autre édition.
