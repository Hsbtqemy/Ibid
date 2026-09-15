---
chantier: ZOT-1
statut: à venir
---

# ZOT-1 — client de lecture Zotero

**Point de départ** — dépend de MOD-1 pour la destination des items importés.

## Reste

### Arbitrages
- [ ] Trancher entre pyzotero et un client maison au vu du support de l'API locale
- [ ] Trancher la stratégie d'authentification web : OAuth ou clé saisie par l'utilisateur

### Transport
- [ ] Le client détecte l'API locale sur le port 23119 et l'utilise quand elle répond
- [ ] Zotero fermé, le client bascule sur l'API web sans intervention de l'utilisateur
- [ ] Une clé d'API absente produit un message qui nomme la manœuvre à faire, pas une trace d'exception
- [ ] L'API locale désactivée dans les préférences renvoie un 403 qui est traité comme une absence, pas comme une panne

### Synchronisation
- [ ] Une seconde exécution consécutive n'importe aucun item et reçoit un 304
- [ ] Les versions issues de l'API locale et de l'API web sont stockées dans des partitions distinctes
- [ ] Un 429 déclenche une temporisation et la synchronisation reprend où elle s'était arrêtée
- [ ] Le client ne dépasse jamais quatre requêtes concurrentes
- [ ] Une bibliothèque de 5 000 items se synchronise par lots sans charger la totalité en mémoire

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
