---
chantier: MOD-1
statut: à venir
---

# MOD-1 — le schéma noyau

**Point de départ** — dépôt vide. Aucune décision de schéma n'est prise.

## Reste

### Arbitrages
- [ ] Trancher le moteur de stockage : SQLite avec FTS5 ou PostgreSQL
- [ ] Trancher si `locus_type` est une énumération fermée ou une table extensible par l'utilisateur
- [ ] Trancher si le traducteur est un rôle porté par `author` ou une entité distincte
- [ ] Trancher si `text_version.role` autorise plusieurs originaux pour un même passage

### Schéma
- [ ] Un passage enregistré avec son grec et deux traductions se retrouve par « Rép. 514a » sans qu'aucune édition soit connue
- [ ] Deux traductions du même passage portent des numéros de page différents et une requête les distingue
- [ ] Supprimer une édition laisse ses passages en place et marque ses versions orphelines
- [ ] Une œuvre sans édition connue s'enregistre sans qu'aucun champ obligatoire reste vide
- [ ] Une citation dont la source n'est pas identifiée s'enregistre et reste retrouvable

### Migrations
- [ ] La migration initiale s'applique sur une base vide et se rejoue sans erreur
- [ ] Le schéma se dump et se recharge à l'identique
- [ ] Un jeu de données de test couvrant les six types de locus se charge sans intervention

## Contexte

Le point qui commande tout le reste : une citation ne pend pas d'une édition mais d'un
`passage`, qui est un lieu textuel dans l'œuvre, indépendant de toute édition. Chaque
`text_version` (original, traduction publiée, traduction personnelle, translittération,
orthographe modernisée) pend du passage et pointe vers l'édition dont elle provient.

C'est ce qui permet au grec et à sa traduction d'être deux versions du même passage, et
non deux citations sans lien. Et c'est ce qui rend correcte la pagination : la page
appartient à la version, jamais au passage — la traduction et l'original n'ont pas la
même.

Les références Stephanus, Bekker, les numéros de versets sont exactement des locus
indépendants de l'édition : le modèle ne fait que formaliser une pratique philologique
établie.

Le piège à éviter : un champ `page: int` sur la citation. Il paraît évident, il bloque
tout ensuite — un EPUB n'a pas de pages, un fragment n'a pas d'édition, un vers a un
numéro de vers.
