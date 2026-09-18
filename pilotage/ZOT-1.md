---
chantier: ZOT-1
statut: interrompu
---

# ZOT-1 — client de lecture Zotero

**Arrêté sur** — transport, détection, temporisation et lots posés et éprouvés contre un
Zotero d'essai, commit `8314507`. Reste l'épreuve contre un Zotero réel.

## Reste

### Arbitrages
- [x] Trancher entre une bibliothèque cliente tierce et un client maison
- [x] Trancher la stratégie d'authentification web : OAuth ou clé saisie par l'utilisateur

### Transport
- [x] Le client détecte l'API locale sur le port 23119 et l'utilise quand elle répond
- [x] Zotero fermé, le client bascule sur l'API web sans intervention de l'utilisateur
- [x] Une clé d'API absente produit un message qui nomme la manœuvre à faire, pas une trace d'exception
- [x] L'API locale désactivée dans les préférences renvoie un 403 qui est traité comme une absence, pas comme une panne
- [x] La clé d'API ne se trouve dans aucun fichier de la base

### Synchronisation
- [x] Une seconde exécution consécutive n'importe aucun item et reçoit un 304
- [x] Les versions issues de l'API locale et de l'API web sont stockées dans des partitions distinctes
- [x] Un 429 déclenche une temporisation et la synchronisation reprend où elle s'était arrêtée
- [x] Le client ne dépasse jamais quatre requêtes concurrentes
- [x] Une bibliothèque de 5 000 items se synchronise par lots sans charger la totalité en mémoire
- [ ] Le client est éprouvé contre un Zotero réel, et les noms de champs sont confirmés contre `api.zotero.org/schema`

## Contexte

Un seul client, deux URL de base. L'API locale sur `localhost:23119/api/` sert les mêmes
endpoints que `api.zotero.org`, depuis la base SQLite locale : hors ligne, sans quota,
plus rapide. Elle n'existe que sur le client desktop — les apps iOS et Android ne
l'exposent pas, et n'en ont pas besoin puisque leurs données transitent par zotero.org.

La synchronisation incrémentale est déjà résolue par l'API : `?since=` avec la version
de bibliothèque renvoyée par `Last-Modified-Version`. Rien à inventer.

Le piège de version : en Zotero 10+, les versions locales n'ont aucun rapport avec
celles de l'API web. Mélanger les deux compteurs produit une resynchronisation complète
ou, pire, des items silencieusement sautés.

## Décisions du cadrage

**Client maison.** L'arbitrage était formulé autour de `pyzotero` ; le choix d'un noyau
portable le dissout, puisqu'il n'y a pas d'équivalent canonique dans ce runtime. Mais la
réponse aurait été la même : les exigences de cette fiche — partition des compteurs,
plafond de quatre requêtes concurrentes, lots sans tout charger en mémoire, 403 traité
comme une absence — sont des politiques qu'un wrapper fait contourner plutôt qu'appliquer.
C'est peu de code, et chaque ligne y correspond à une case ci-dessus.

**Clé saisie, rangée dans le trousseau du système.** OAuth demande un enregistrement
d'application et une redirection, donc un écouteur local, pour un outil sans composant
hébergé. La clé est simple et se demande au moment où elle sert.

**Elle n'entre jamais dans la base.** Ce n'est pas de l'hygiène : la sauvegarde de ce
produit est une copie du fichier, c'est l'une des raisons du choix de SQLite, et ça ne
tient que si rien de secret n'y entre. Le fichier de base doit rester copiable sans danger.
Pour un usage en ligne de commande, une variable d'environnement ou un fichier à part en
0600.

**Vocabulaire.** Les compteurs de version de cette fiche n'ont rien à voir avec les
`text_version` du modèle. Ils portent le préfixe de leur système —
`zotero_library_version`, `zotero_item_version` — et le mot `version` seul est proscrit
comme nom de colonne. C'est le piège du mélange de compteurs, signalé plus haut, traité au
niveau où il se produit : celui des noms.

## Ce qui est éprouvé, et contre quoi

Tout le Reste ci-dessus est vérifié contre un **Zotero d'essai** : un serveur qui sert les
mêmes formes que l'API réelle — en-tête de version de bibliothèque, pagination, 304, 429
avec `Retry-After` — et qui note ce qu'on lui a demandé. C'est ce qui permet de vérifier
qu'un 403 fait basculer au lieu d'échouer, qu'une seconde exécution ne coûte qu'un
aller-retour, et que la reprise après temporisation repart de l'offset atteint plutôt que
du début.

Ce n'est pas la même chose qu'un Zotero véritable, et la fiche ne prétend pas le
contraire. Deux choses restent à confirmer sur le terrain : que le socle répond bien comme
le stub le suppose, et que les noms de champs sont ceux du schéma publié — ZOT-2 le
signalait déjà, ils n'avaient pas été confirmés au cadrage.

C'est le point précis où une bibliothèque réelle vaut mieux que n'importe quel
raisonnement de plus.
