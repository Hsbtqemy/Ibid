---
chantier: MOD-2
statut: à venir
---

# MOD-2 — les quatre axes de classement

**Point de départ** — dépend de MOD-1.

## Reste

### Arbitrages
- [ ] Trancher la profondeur maximale du thésaurus
- [ ] Trancher si une facette est une table dédiée ou une colonne sur la version

### Axes
- [ ] Une recherche sur un tag parent remonte les citations portant ses descendants
- [ ] Une citation appartient à plusieurs collections sans être dupliquée
- [ ] Promouvoir un tag libre dans le thésaurus conserve toutes ses affectations
- [ ] Renommer un nœud du thésaurus ne casse aucune affectation existante
- [ ] Les facettes se filtrent sans passer par le nuage de tags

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
