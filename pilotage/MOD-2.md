---
chantier: MOD-2
statut: à venir
---

# MOD-2 — les quatre axes de classement

**Point de départ** — dépend de MOD-1.

## Reste

### Arbitrages
- [x] Trancher la profondeur maximale du thésaurus
- [x] Trancher si une facette est une table dédiée ou une colonne sur la version

### Axes
- [ ] Une recherche sur un tag parent remonte les citations portant ses descendants
- [ ] Une citation appartient à plusieurs collections sans être dupliquée
- [ ] Promouvoir un tag libre dans le thésaurus conserve toutes ses affectations
- [ ] Renommer un nœud du thésaurus ne casse aucune affectation existante
- [ ] Les facettes se filtrent sans passer par le nuage de tags
- [ ] Une affectation survit au renommage parce qu'elle pointe un identifiant et jamais un libellé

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

## Décisions du cadrage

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
