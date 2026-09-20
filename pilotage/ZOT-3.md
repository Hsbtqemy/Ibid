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

### Le serveur local de Zotero 10
- [ ] Toute écriture porte l'en-tête `Zotero-Server-ID` rendu par une lecture précédente, que l'API exige des écritures et pas des lectures
- [ ] Une instance de Zotero qui a changé fait renoncer à l'écriture et le dire, plutôt que d'écrire contre une version qui ne désigne rien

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

## Note du cadrage

L'invariant 4 a été reformulé depuis l'écriture de cette fiche : Zotero fait foi pour les
métadonnées, nous en tenons un cache en lecture seule, jamais réécrit vers Zotero.

Ça ne ferme pas ce chantier — créer dans Zotero un item qui n'y existe pas encore n'est pas
réécrire un champ dont Zotero est propriétaire — mais ça rétrécit son premier arbitrage.
Remonter des *corrections* de métadonnées, ce serait écrire dans un champ que l'invariant
attribue à Zotero ; l'arbitrage reste ouvert, mais il n'est plus à égalité, et le trancher
en faveur de la remontée demanderait de rouvrir l'invariant plutôt que de l'ignorer.

La mise en attente reste décidée au cadrage, avant le premier commit.

## Ce que la page développeurs de Zotero 10 ajoute, le 20 septembre 2026

Trois faits qui n'existaient pas au cadrage de ce chantier.

**L'API locale accepte désormais les écritures.** L'arbitrage « l'écriture web est-elle
dans le périmètre, ou reste-t-elle locale » change de nature : la voie locale, qui était
la plus sûre et la moins outillée, est maintenant la mieux dotée des deux.

**Chaque réponse porte un `Zotero-Server-ID`**, identifiant stable de l'instance de
Zotero. Il se garde et se repasse en en-tête de requête : facultatif en lecture, **exigé
en écriture**. La consigne qui l'accompagne est la raison d'être des deux cases ci-dessus
— si l'identifiant change, jeter ou rapprocher les données gardées, parce que les numéros
de version d'une instance n'ont aucun rapport avec ceux d'une autre.

**Le serveur local s'est durci**, et d'une façon qui produit un silence plutôt qu'une
erreur. Une requête dont l'en-tête `Host` n'est ni `localhost`, ni `127.0.0.1`, ni `[::1]`
reçoit un 400. Mais une requête qui a l'air de venir d'un navigateur — un `User-Agent` qui
commence par `Mozilla/`, ou un en-tête `Origin`, quel qu'il soit — est **abandonnée sans
réponse** faute d'un en-tête `Zotero-Allowed-Request`. Abandonnée sans réponse : pas un
refus, une attente qui ne finit pas. Notre client passe — mesuré le 20 septembre, le
`fetch` de Node envoie `Host: 127.0.0.1:23119`, `User-Agent: node`, et pas d'`Origin`.
Ce qui ne passerait pas, c'est une coque qui appellerait le port 23119 depuis le
navigateur : le navigateur met un `Origin` d'office, et la requête disparaîtrait.
