---
chantier: ZOT-3
statut: différé
---

# ZOT-3 — écriture vers Zotero

**Point de départ** — différé jusqu'à ce que ZOT-1 et ZOT-2 soient éprouvés à l'usage.

## Reste

### Arbitrages
- [ ] Trancher ce qui remonte vers Zotero : les items créés localement seulement, ou aussi les corrections de métadonnées
- [ ] Trancher le comportement quand un champ diverge des deux côtés
- [ ] Trancher si l'écriture web est dans le périmètre ou si elle reste locale

### Écriture
- [ ] Une source créée dans l'application apparaît dans Zotero avec ses métadonnées
- [ ] La clé d'API locale est demandée à l'utilisateur au moment où elle sert, pas au démarrage
- [ ] Un refus d'autorisation laisse l'application pleinement utilisable en lecture
- [ ] Aucune écriture ne touche un champ que l'utilisateur n'a pas modifié
- [ ] Une écriture qui échoue laisse la base locale cohérente et signale l'écart

## Contexte

Décision de cadrage : la lecture d'abord, l'écriture beaucoup plus tard. Les requêtes
d'écriture sont possibles sur l'API locale depuis Zotero 10+, avec une clé locale
accordée par l'utilisateur à l'exécution — sans rapport avec la clé zotero.org.

La raison du report n'est pas technique. Écrire dans la bibliothèque de quelqu'un est le
geste qui coûte le plus cher quand il se passe mal : un utilisateur dont Zotero a été
abîmé par une application tierce ne la réinstalle pas, et le dit autour de lui. Tant que
la lecture n'est pas éprouvée sur des bibliothèques réelles et variées, l'écriture ne
vaut pas son risque.

Ce chantier est `différé`, pas `à venir` : il est mis en attente exprès, derrière
l'éprouvé de ZOT-1 et ZOT-2. Mise en attente décidée au cadrage, avant le premier commit.
