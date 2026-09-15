---
chantier: RCH-1
statut: à venir
---

# RCH-1 — recherche et filtrage

**Point de départ** — dépend de MOD-2 et de TYP-1.

## Reste

### Arbitrages
- [ ] Trancher si la recherche sémantique entre dans le périmètre du noyau

### Recherche
- [ ] Une requête sans accents remonte les formes accentuées
- [ ] Les quatre axes se combinent dans une même requête
- [ ] Une requête sur une base de 10 000 citations répond en moins de 100 ms
- [ ] Une requête restreinte à une langue ignore les autres versions du même passage
- [ ] Une expression entre guillemets cherche la locution exacte

### Recherches sauvegardées
- [ ] Une recherche sauvegardée rejouée intègre les citations ajoutées depuis
- [ ] Une recherche sauvegardée survit au renommage d'un tag qu'elle utilise

## Contexte

Le seuil de 100 ms n'est pas cosmétique : c'est le seuil au-delà duquel une recherche
cesse d'être un geste et devient une attente, et l'usage bascule vers le parcours de
listes. La recherche est la fonction que l'utilisateur exercera le plus souvent.

Attention au piège multilingue : une requête en français ne doit pas remonter deux fois
le même passage sous prétexte qu'il existe en grec et en traduction. L'unité de résultat
est le passage, pas la version.
