---
chantier: MOD-4
statut: interrompu
---

# MOD-4 — les portes d'entrée qui manquaient

**Arrêté sur** — une page à côté de l'emplacement Kindle (demande de Hugo, migration 039), commit
`7a27fd1`, 28 décembre ; la passe de Hugo reste à faire. Avant elle, le repère et le traducteur corrigés depuis « Modifier » (demande de Hugo), commit
`642e97a`, 27 décembre ; la passe de Hugo reste à faire (zone « Modifier une citation » de
`qa/refonte.md`). Avant eux, la porte du traducteur, commit `9583f93`, 22 septembre : `text_version_creator`
était dans le schéma depuis la première migration et rien ne l'écrivait, pas même le jeu
d'essai — le même cas que `work_creator`, trouvé par la vérification de ce qui pend d'une
citation (MOD-1, même jour). Avant elle, le jeu d'essai passé par les portes, commit
`24447d8`, 21 septembre : il
n'écrit plus qu'un champ à la main, `origin`, et pour une raison qui tient. Avant lui, la
composition des transactions, commit `0b87b7e` — seize fonctions ouvraient `BEGIN` à plat,
donc aucune ne pouvait être appelée depuis une autre. Avant elle, la troisième porte,
`npm run editions`, commit `85c2688` : une édition que Zotero ne connaît pas se nomme, et
les deux portes de saisie la prennent par son libellé. Avant elles, `npm run adresser`,
commit `f84dd56` : le même passage porte l'adresse d'un autre système — le psaume 51 de
l'hébreu est le 50 de la Vulgate —, et `--preferee` déplace celle que les rendus affichent.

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
- [x] Une version porte une page à côté du lieu de la liseuse ; la page est ce qu'on cite — `lieux.ts`
- [x] Une traduction s'ajoute à un passage déjà saisi, sans passer par le SQL
- [x] La page de la traduction est la SIENNE, et ne touche pas à celle de l'original — invariant 3
- [x] Un passage d'accueil introuvable ou ambigu se dit, et n'entre rien
- [x] La version ajoutée est tirée de celle qu'on a désignée : `derived_from_id` est enfin écrite
- [x] `is_base` ne bouge pas, et la commande dit qu'elle ne sait pas changer de base
- [x] Une version sans langue est refusée : sans elle, la facette de langue est infaisable
- [x] La clé de pliage naît avec le texte : une version qu'aucun mot ne retrouve paraîtrait perdue
- [x] Une version nomme qui l'a faite, aux deux portes, et le nom sort avec la citation partout où
      la source s'affiche — `text_version_creator` avait une table et aucune porte
- [x] Le mot suit le rôle — traducteur, translittérateur, moderniseur — et un original n'en a
      aucun : son auteur est celui de l'œuvre
- [x] L'écran prend le traducteur, aux deux formulaires qui prennent déjà le rôle — fait sous IHM-1
- [x] Le jeu d'essai passe par ces portes, au lieu d'écrire dans `text_version` et `locus` ;
      il ne pose plus à la main que `origin`, qu'aucune porte ne doit savoir écrire

### La porte des éditions
- [x] Les trois façons de dire d'où vient une citation s'excluent — `--source`, `--edition`,
      `--sans-source` ; et les refus tombent AVANT que la base ne s'ouvre
- [x] Une édition que Zotero ne connaît pas se nomme, sans SQL — le schéma la prévoyait depuis
      la migration 015, aucune commande ne savait en produire une
- [x] Le refus qui DÉMENTAIT le schéma — « les éditions viennent de Zotero » — est repris
- [x] Le même libellé donné deux fois rend la MÊME édition, et ne répartit pas les citations
      d'un livre entre deux lignes
- [x] Le libellé d'une édition rapatriée ne se reprend pas ici : il se recalcule à chaque
      import, et le renommer tiendrait jusqu'au suivant — invariant 4
- [x] Les deux portes prennent l'édition par son LIBELLÉ : un identifiant ne se tape pas
- [x] `citer --edition` existe : une citation qui a une source hors de Zotero n'a pas à se
      dire « sans source »
- [ ] Rapprocher une édition nommée à la main et la notice qui la rapatriera — c'est une
      FUSION, donc MOD-3

### La composition des portes
- [x] Une porte s'appelle depuis une transaction déjà ouverte : point de reprise, et non `BEGIN`
- [x] Le refus d'une porte défait la sienne et laisse l'englobante vivante
- [x] Un point de reprise annulé est RETIRÉ : sans quoi tout ce qui suit se perd à la fermeture

### La porte des adresses
- [x] Une adresse posée se corrige ou se retire, et sa clé de tri suit — `poserLesAdresses`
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
l'original puis sa traduction. Les essais de `collections.ts` posaient alors leur seconde
version par un `INSERT` à la main, dans un `versionner` écrit exprès pour ça ; ils passent
par la vraie porte depuis qu'elle existe.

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
un passage existant fut la cinquième ; l'édition nommée à la main, la sixième et la
dernière — le jeu d'essai n'écrit plus rien que le produit devrait savoir écrire.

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


## Le 21 septembre — les deux choses qui manquaient, et ce qu'elles ont montré

**L'édition en texte libre était le sixième cas de la même famille.** Le schéma la
prévoyait depuis la migration 015, qui l'écrit noir sur blanc ; deux chemins seulement
écrivaient dans `edition`, le cache Zotero et le jeu d'essai en SQL. Cette fois le produit
ne se contentait pas d'être muet : il DÉMENTAIT son schéma. Le refus qu'on lisait disait
« Les éditions viennent de Zotero », et c'était la seule phrase qu'on pouvait trouver sur
le sujet — quelqu'un qui cite une photocopie de salle de lecture croyait donc n'avoir pas
d'issue.

Le vrai objet de cette porte n'est pas la création, qui est triviale, mais la FRONTIÈRE de
l'invariant 4. Le libellé d'une édition rapatriée est une métadonnée bibliographique :
`libelles.ts` le recalcule à chaque import. Le renommer à la main ne rend pas d'erreur, il
rend un silence à retardement — le nom tient, puis disparaît au prochain import. Refusé, et
nommé.

**Et la commande a failli conseiller un remède que le code refusait**, ce qui est le défaut
du garde-fou de la veille, jour pour jour. Elle annonce `--edition "libellé"` ; `versionner`
ne prenait qu'un identifiant. L'essai de commande tape maintenant la ligne conseillée telle
qu'elle est imprimée, au lieu de la relire.

**Seize `BEGIN` à plat, et aucune porte composable.** SQLite refuse une transaction dans une
transaction. Chacune des seize marchait seule ; elles ne marchaient jamais ensemble. Ça se
voyait sur le jeu d'essai, mais c'est la même chose pour un import par lot, une restauration,
ou une coque qui veut deux écritures d'un coup : le geste composé qui échoue à mi-chemin
laisse la base à moitié écrite — ce que chacune refusait pour elle-même et rendait impossible
à qui les assemble.

Un point de reprise s'imbrique. La substitution a été PRÉPARÉE, ce que cette session a appris
à ses dépens : les seize sites avaient la même forme, le script a refusé de poser son nom là
où il était déjà pris — ce qui est arrivé une fois —, et les 936 essais d'alors passent sans
retouche.

**La subtilité se paie après la fermeture.** Revenir à un point de reprise ne le retire pas
de la pile : sans le `RELEASE` qui suit, la transaction reste ouverte, tout ce qu'on écrit
ensuite s'y écrit, la commande dit que tout va bien, et fermer la base défait le tout.
Mesuré : une ligne avant, zéro après.

**Et l'essai qui gardait ça ne gardait rien.** Le premier écrit annulait par une porte qui
refuse AVANT d'ouvrir sa transaction — donc aucun point de reprise n'était ouvert, et retirer
le `RELEASE` ne le faisait pas tomber. Quatrième essai de la session à ne rien prouver, et su
en le retirant. Celui qui reste appelle le point de reprise directement, écrit après
l'annulation, ferme la base et la rouvre : une écriture perdue par une transaction restée
ouverte ne se voit pas autrement.

## Ce que le jeu d'essai gagne à passer par les portes

**Ses dix versions portent leur clé de pliage.** Aucune ne la portait. La donnée de référence
du dépôt n'était donc pas dans l'état que le produit produit : rien ne s'y retrouvait tant
qu'on n'avait pas lancé `indexer`, alors qu'une citation entrée par la commande est trouvable
aussitôt. L'essai qui disait « tout ce qui est chargé est à indexer » mesurait exactement cet
écart sans le nommer.

**La forme d'un locus vient du système.** Le jeu la déclarait à côté, et une donnée dite deux
fois finit par se contredire : rien n'empêchait d'y poser une cote de papyrus en
« canonical ».

**Une écriture directe reste, et c'est la bonne.** `origin` dit d'où le texte est venu ; une
porte de saisie à la main écrit « manual » en dur, et il faut qu'elle le fasse — lui laisser
déclarer qu'un texte vient d'une annotation Zotero, ce serait offrir de forger une provenance.
Le seul chemin honnête y est l'import. C'est précisément ce qu'une fixture a le droit d'écrire :
un état que le produit ne doit PAS savoir produire. La règle de cette fiche s'en trouve
précisée plutôt que contredite — ce n'est pas « la fixture ne doit rien écrire en propre »,
c'est « elle ne doit rien écrire que le produit DEVRAIT savoir produire ».


## La passe du 22 septembre sur la porte de la veille

`citer --sans-source --edition "Budé"` entrait une citation AVEC sa source, en silence.
Deux réponses à la même question — d'où vient cette citation —, dont une sans effet, et
c'est toujours celle qu'on n'a pas relue. Les trois s'excluent maintenant, `--source`
comprise.

Et les trois refus tombent avant que la base ne s'ouvre. Ce n'est pas un détail d'ordre :
une ligne de commande qui se contredit laissait derrière elle une base neuve et vide, que
son auteur retrouverait plus tard en se demandant où sont passées ses citations.

C'est en vérifiant ça que le vrai défaut est apparu, et il n'était pas dans cette porte :
les vingt-deux lecteurs d'options du dépôt avalaient l'option suivante quand la valeur
manquait. Le détail est dans INF-1.
