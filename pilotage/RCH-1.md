---
chantier: RCH-1
statut: à venir
---

# RCH-1 — recherche et filtrage

**Point de départ** — dépend de MOD-2 et de TYP-1.

## Reste

### Arbitrages
- [x] Trancher si la recherche sémantique entre dans le périmètre du noyau

### Recherche
- [ ] Une requête sans accents remonte les formes accentuées
- [ ] Les quatre axes se combinent dans une même requête
- [ ] Une requête sur une base de 10 000 citations répond en moins de 100 ms
- [ ] Une requête restreinte à une langue ignore les autres versions du même passage
- [ ] Une expression entre guillemets cherche la locution exacte
- [ ] FTS5 est disponible dans les trois cibles, ou l'index inversé maison est décidé et son coût accepté

### Recherches sauvegardées
- [ ] Une recherche sauvegardée rejouée intègre les citations ajoutées depuis
- [ ] Une recherche sauvegardée survit au renommage d'un tag qu'elle utilise
- [ ] Une recherche sauvegardée est un prédicat structuré qui référence des identifiants, jamais du texte

## Contexte

Le seuil de 100 ms n'est pas cosmétique : c'est le seuil au-delà duquel une recherche
cesse d'être un geste et devient une attente, et l'usage bascule vers le parcours de
listes. La recherche est la fonction que l'utilisateur exercera le plus souvent.

Attention au piège multilingue : une requête en français ne doit pas remonter deux fois
le même passage sous prétexte qu'il existe en grec et en traduction. L'unité de résultat
est le passage, pas la version.

## Décisions du cadrage

**La recherche sémantique sort du noyau**, et la raison est d'usage avant d'être de
packaging. Un chercheur qui demande « toutes mes citations sur la mimèsis » a besoin de
savoir que la réponse est exhaustive ; la recherche sémantique échoue en produisant du
plausible, silencieusement, et on ne peut pas vérifier ce qu'elle n'a pas remonté. Pire
pour une base qui doit rester stable sur la durée d'une thèse : changer de modèle change
les résultats sans que rien ne bouge dans les données. Et le besoin qu'elle prétend couvrir
— interroger par les idées — est ce que MOD-2 construit avec le thésaurus et le `claim`.

**La porte est étiquetée, pas murée.** Le sémantique a une vraie valeur en découverte —
« qu'est-ce que j'ai gardé qui ressemble à ça ? » —, là où l'exhaustivité n'est pas
promise. Hors noyau, jamais par défaut, jamais présenté comme exhaustif, et jamais mélangé
à une liste de résultats : c'est l'invariant 7.

**Les vecteurs, s'ils existent un jour, vivent hors du fichier de base.** Ils pèsent lourd,
ils périment au changement de modèle, et ils n'ont rien à faire dans le fichier que
l'utilisateur copie pour sauvegarder vingt ans de lectures. Fichier annexe, supprimable et
reconstructible.

**Les recherches sauvegardées sont des prédicats structurés.** L'exigence de survie au
renommage paraît anodine et interdit de stocker la requête sous forme de chaîne : le
prédicat référence des identifiants, comme les affectations de MOD-2.

**FTS5 est à vérifier avant d'être supposé.** Rien ne garantit que le socle sur lequel
tourne un greffon Zotero expose FTS5, et l'inférence tentante — le lecteur PDF de Zotero
indexe le plein texte — penche probablement du mauvais côté. Le test est de dix minutes :
créer une table virtuelle FTS5 depuis un greffon d'essai. En cas d'absence, la clé de
pliage étant une colonne à nous, la tokenisation nous appartient déjà et un index inversé
maison reste possible : il faut savoir qu'on y perd les positions, la recherche de
locution, la mise à jour incrémentale et le classement. Plan B assumé, pas équivalent.

## Mesure du 16 septembre 2026

FTS5 est présent dans le SQLite qu'embarque Node — vérifié en créant une table virtuelle,
en l'alimentant et en retrouvant une locution grecque. Une cible sur trois.

Restent le socle sur lequel tourne un greffon Zotero, et les runtimes mobiles. La case
ci-dessus ne se coche pas avant les trois.
