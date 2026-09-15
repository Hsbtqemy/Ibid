---
chantier: TYP-1
statut: à venir
---

# TYP-1 — normalisation à l'entrée

**Point de départ** — dépend de MOD-1 pour le stockage des versions.

## Reste

### Arbitrages
- [ ] Trancher si la clé de recherche est une colonne stockée ou un index calculé
- [ ] Trancher si le repli des accents grecs est systématique ou optionnel à la requête

### Unicode
- [ ] Un mot grec saisi en caractères combinants et le même en précomposés produisent la même clé de recherche
- [ ] Sigma médian et sigma final se replient sur la même clé
- [ ] Une requête sans accents remonte la forme polytonique correspondante
- [ ] Une requête sur « oeuvre » remonte « œuvre », et l'inverse

### Fidélité
- [ ] `text_raw` est identique octet pour octet avant enregistrement et après relecture
- [ ] Une chaîne contenant U+202F traverse l'enregistrement et la relecture sans substitution
- [ ] Aucune règle typographique ne s'applique à l'entrée

### Césure
- [ ] Un mot coupé en fin de ligne est recollé et l'opération est enregistrée comme réversible
- [ ] « porte-parole » coupé après son trait d'union conserve son trait d'union

## Contexte

Trois couches à ne jamais confondre : `text_raw` fidèle à la source et jamais modifié,
une clé normalisée pour la recherche, et le rendu qui applique les règles au moment de
sortir — jamais au moment d'entrer.

Le risque silencieux est la recherche en grec polytonique : sans normalisation NFC
systématique, le même mot encodé de deux façons produit deux clés et la recherche
échoue sans rien signaler. L'utilisateur croit alors que le mot n'est pas dans sa base.
C'est le pire type de défaut, et c'est pour ça que ce chantier passe avant tout import.
