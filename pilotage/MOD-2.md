---
chantier: MOD-2
statut: interrompu
---

# MOD-2 — les quatre axes de classement

**Arrêté sur** — le thésaurus et les tags libres, qui sont la même table : promouvoir est
un changement de colonne, et aucune affectation ne bouge. Restent les collections et
l'usage.

## Reste

### Arbitrages
- [x] Trancher la profondeur maximale du thésaurus
- [x] Trancher si une facette est une table dédiée ou une colonne sur la version

### Axes
- [x] Une recherche sur un tag parent remonte les citations portant ses descendants
- [ ] Une citation appartient à plusieurs collections sans être dupliquée
- [x] Promouvoir un tag libre dans le thésaurus conserve toutes ses affectations
- [x] Renommer un nœud du thésaurus ne casse aucune affectation existante
- [ ] Les facettes se filtrent sans passer par le nuage de tags
- [x] Une affectation survit au renommage parce qu'elle pointe un identifiant et jamais un libellé

### Usage
- [ ] La même citation portée par deux collections y porte deux `claim` distincts
- [ ] Supprimer une collection ne supprime aucune citation
- [ ] Une citation sans aucun usage déclaré reste retrouvable

## Contexte

Quatre mécanismes distincts, parce qu'ils ne se comportent pas pareil : les collections
sont des contenants de travail qui naissent et meurent ; le thésaurus est hiérarchique et
contrôlé, il se stabilise et se partage ; les tags libres sont la soupape indispensable
pour capturer à 23 h sans rien valider ; les facettes sont des champs structurés qui
n'ont rien à faire dans un nuage de tags.

`quote_use` est la pièce centrale : l'usage d'une citation dans un contexte, avec le
`claim` qu'elle sert à établir. Pour le chercheur c'est son appareil critique vivant — il
interroge sa base par les idées, pas par les auteurs. Pour l'étudiant c'est le recto de
la carte de révision. Un seul objet, deux produits.

### Ce que la première pose a ajouté
- [x] Une boucle dans le thésaurus est refusée, y compris celle qu'une contrainte de table ne voit pas
- [x] Supprimer un concept retire ses affectations et aucune citation
- [x] Supprimer un nœud dont d'autres pendent est refusé
- [x] L'ordre alphabétique des concepts est celui de la langue, et non celui des octets

## Décisions du cadrage

**Le tag libre et le nœud de thésaurus sont la MÊME ligne**, posé le 19 septembre 2026.
Le cadrage le demandait sans tout à fait le dire : « promouvoir un tag libre devient un
changement de nature du nœud et non un déplacement de données ». Ce n'est réalisable
qu'à une condition — qu'ils ne se distinguent que par ce qu'ils déclarent d'eux-mêmes.

Deux tables séparées auraient obligé, à la promotion, à créer une ligne ailleurs et à
repointer toutes les affectations. C'est exactement l'opération qui perd des données un
jour où elle est interrompue, et la case « conserve toutes ses affectations » aurait
reposé sur la prudence du code plutôt que sur la forme des données. Ici, promouvoir est
un `UPDATE` d'une colonne, et les affectations n'ont aucune raison de bouger.

**L'affectation porte sur le PASSAGE et non sur la version.** Invariant 2 : le passage
est le lieu textuel dans l'œuvre. « Mimèsis » qualifie ce que le passage dit, pas la
traduction par laquelle on le lit — sans quoi le même thème devrait être réaffecté à
chaque version, et une recherche par tag manquerait les autres.

**Les boucles longues se refusent dans le noyau, pas dans la base.** Un `CHECK` ne
regarde qu'une ligne : il attrape « A est son propre parent » et rien d'autre. Rattacher
un ancêtre sous son descendant demande de descendre l'arbre, donc du code. C'est écrit
ici parce que la garantie n'est pas là où on la chercherait.

**L'ordre alphabétique se fait après lecture, jamais en SQL.** `noyau/typo/collation.ts`
annonçait la conséquence ; c'est le premier endroit où elle se paie. Un `ORDER BY`
placerait « étude » et « œuvre » après « zèbre ». Et `sort_label` n'est pas une clé de
collation — JavaScript n'en produit pas — mais une forme à trier, qui sert quand elle
diffère du libellé : « Rhétorique, La » pour « La Rhétorique ».

**Aucune profondeur maximale dans le schéma.** Liste d'adjacence et `WITH RECURSIVE`, que
SQLite sait faire. Une limite, s'il en faut une, est une décision d'interface — pas une
contrainte à graver dans les données.

**Les affectations pointent des identifiants, jamais des libellés.** Ça fait tomber trois
cases d'un coup : le renommage d'un nœud ne casse rien, promouvoir un tag libre devient un
changement de nature du nœud et non un déplacement de données, et la recherche sauvegardée
de RCH-1 survit au renommage — à condition d'être elle aussi un prédicat structuré qui
référence des identifiants, et non une chaîne de requête.

**Pas de mécanisme de facettes pour l'instant.** Une seule facette est imposée par les
invariants et par RCH-1 : la **langue**, portée par la version, sans laquelle « une requête
restreinte à une langue ignore les autres versions du passage » est infaisable. Les autres
— siècle, genre, type d'œuvre — sont pour l'essentiel dérivables de ce que Zotero possède
déjà. Poser un mécanisme générique avant de savoir lesquelles survivent à l'usage, ce
serait de l'EAV par anticipation. La question se rouvrira avec des données réelles sous les
yeux.
