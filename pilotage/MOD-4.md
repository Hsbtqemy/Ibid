---
chantier: MOD-4
statut: à venir
---

# MOD-4 — la porte d'entrée d'une version

**Point de départ** — constat du 21 septembre, en montant une base d'épreuve pour l'index
de REN-2 : **aucune commande ne sait ajouter une version à un passage existant**. `saisir`
crée toujours un passage neuf. L'invariant 2 fait pourtant pendre les versions du passage,
et le jeu d'essai en pose trois sur la caverne — en SQL, à la main.

## Reste

### Arbitrages
- [ ] Trancher comment on DÉSIGNE le passage d'accueil : son identifiant, son locus, ou une recherche qui doit ne rendre qu'un résultat
- [ ] Trancher si une version entrante peut porter une adresse, et ce qu'il advient quand elle contredit celle du passage
- [ ] Trancher si la même porte sert à poser la première traduction et à en poser une seconde dans la même langue

### La porte
- [ ] Une traduction s'ajoute à un passage déjà saisi, sans passer par le SQL
- [ ] La page de la traduction est la SIENNE, et ne touche pas à celle de l'original — invariant 3
- [ ] Un passage d'accueil introuvable ou ambigu se dit, et n'entre rien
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

**Pourquoi c'est MOD et pas REN.** Ajouter une traduction à un passage déjà saisi est le
geste central de l'invariant 2, et il touche `text_version`, l'édition, la page et
l'autorité. REN-2 n'en a besoin que pour une épreuve ; le besoin réel est celui du
philologue qui entre l'original grec, puis sa traduction, puis celle d'une autre édition.
