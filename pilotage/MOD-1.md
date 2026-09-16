---
chantier: MOD-1
statut: à venir
---

# MOD-1 — le schéma noyau

**Point de départ** — dépôt vide. Aucune décision de schéma n'est prise.

## Reste

### Arbitrages
- [x] Trancher le moteur de stockage : SQLite avec FTS5 ou PostgreSQL
- [x] Trancher si `locus_type` est une énumération fermée ou une table extensible par l'utilisateur
- [x] Trancher si le traducteur est un rôle porté par `author` ou une entité distincte
- [x] Trancher si `text_version.role` autorise plusieurs originaux pour un même passage
- [ ] Arrêter la liste fermée des formes de locus, et dire lesquelles sont les six types du jeu de test

### Schéma
- [ ] Un passage enregistré avec son grec et deux traductions se retrouve par « Rép. 514a » sans qu'aucune édition soit connue
- [ ] Deux traductions du même passage portent des numéros de page différents et une requête les distingue
- [ ] Supprimer une édition laisse ses passages en place et marque ses versions orphelines
- [ ] Une œuvre sans édition connue s'enregistre sans qu'aucun champ obligatoire reste vide
- [ ] Une citation dont la source n'est pas identifiée s'enregistre et reste retrouvable
- [ ] Une translittération pend de la version qu'elle translittère, et non du passage
- [ ] Deux versions en langue originale coexistent sur un même passage sans qu'aucune contrainte s'y oppose
- [ ] Un passage a au plus un texte de base, et c'est la base qui le garantit
- [ ] Un locus se trie dans l'ordre du texte quelle que soit sa forme
- [ ] Un usage cite deux versions du même passage en un seul acte, et le locator rendu vient des versions citées
- [ ] Une version personnelle se distingue d'une version publiée sans qu'on ait à lire `edition_id`
- [ ] Une référence à un passage reste repointable : aucune donnée de passage n'est recopiée ailleurs

### Migrations
- [ ] La migration initiale s'applique sur une base vide et se rejoue sans erreur
- [ ] Le schéma se dump et se recharge à l'identique
- [ ] Un jeu de données de test couvrant les six types de locus se charge sans intervention
- [ ] Les migrations s'appliquent et se rejouent avec le client `sqlite3` seul, sans fonction applicative enregistrée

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

## Décisions du cadrage

**SQLite**, et la question ne se posait qu'en apparence : personne n'installe un serveur
PostgreSQL pour ses citations, ni la khâgneuse ni le chercheur. Le fichier unique, la
sauvegarde par copie et l'absence d'administration sont des propriétés du produit, pas des
commodités. Sur dix mille citations, le seuil de 100 ms de RCH-1 est hors sujet — l'ordre
de grandeur est le million. Un seul écrivain, qui est le noyau : deux processus écrivant
le même fichier, WAL ou pas, c'est un nid à corruption.

**`locus_type` était mal posé.** Deux choses s'y cachaient. La *forme* commande comment la
valeur se parse et s'ordonne : c'est un ensemble fermé et stable. Le *système* est le nom
conventionnel de la numérotation — Stephanus, Bekker, Diels-Kranz, BHS — et l'utilisateur
doit pouvoir en ajouter un. Deux colonnes, l'une fermée, l'autre ouverte. Les fragments DK
s'ordonnent très bien, du reste : numéro d'auteur, section, numéro. Ce qui ne s'ordonne
pas, c'est l'identifiant d'inventaire d'un papyrus, où il n'y a pas d'ordre textuel à
retrouver.

**Un locus porte une clé de tri** (invariant 6). « Mes citations du livre VII dans l'ordre
du texte » est un geste quotidien en rédaction, et c'est la seule chose ici qui ne se
rattrape pas sans repasser sur toutes les données.

**Plusieurs originaux, sans contrainte d'unicité.** Un grec perdu conservé en syriaque et
en arménien, une auto-traduction, deux recensions : la contrainte casserait au premier
helléniste. Ce qu'il faut n'est pas l'unicité mais un texte de base, porté par la version
sous forme d'un drapeau avec un index unique partiel — pas par un pointeur sur le passage,
qui créerait un cycle entre les deux tables et mettrait le rechargement du schéma à la
merci d'un `PRAGMA foreign_keys=OFF` implicite. L'index partiel supprime le cycle, fait
tenir la contrainte par la base plutôt que par le code, et laisse l'absence de texte de
base lisible.

**Les versions forment un graphe, pas une liste.** On translittère le grec, pas le lieu
textuel ; une orthographe modernisée modernise une version. D'où une auto-référence
nullable, sans quoi rien ne dit de quelle version dérive une translittération quand il y
en a deux en langue originale.

**« Traduction personnelle » n'est pas un rôle, et la provenance tient en deux colonnes.**
Textuellement c'est une traduction ; en faire un rôle oblige à écrire `role IN (…)` partout
et quelqu'un l'oubliera un jour. Mais un `edition_id` à NULL ne suffit pas à la
caractériser : il vaut aussi pour un original inédit, un manuscrit, un texte saisi depuis
une source non cataloguée. Un NULL qui veut dire trois choses est un piège. Donc deux
colonnes explicites, qui ne servent pas au même moment : l'**autorité éditoriale** — publié,
traduit par l'utilisateur, inédit d'une autre main — qui décide de ce qu'on affiche ; et
l'**origine technique** de la ligne, avec sa clé externe, dont ZOT-2 a besoin pour son
idempotence. Les confondre mènerait à écrire un jour `origine = 'zotero'` pour dire quelque
chose sur l'autorité d'un texte.

**Le traducteur est une entité locale.** L'invariant 4 reformulé tranche : les personnes
nous appartiennent en propre. Pour une édition publiée, l'affichage vient du cache Zotero ;
pour une traduction personnelle, il n'y a aucun item Zotero et il faut bien une personne
quelque part.

**L'usage s'ancre sur le passage.** Le profil « grec et traduction en regard » de REN-1 est
un seul acte de citation pour deux versions rendues : ancré sur une version, il serait
inexprimable. Et un usage accroché à une traduction meurt le jour où l'on passe à une
meilleure édition, alors que le `claim` qu'il établissait survit. Les versions rendues sont
listées à part, dans l'ordre, et le repli sur le texte de base ne vaut que pour le rendu.
**Le locator cité suit les versions rendues, jamais l'usage** — sinon la pagination
repasserait par le passage et l'invariant 3 sauterait.

**L'identité d'un passage est une clé de substitution.** MOD-3 doit pouvoir fusionner deux
passages : toute référence doit rester repointable, donc aucune donnée de passage
dénormalisée ailleurs, aucune clé naturelle, aucun identifiant gravé dans une chaîne.

**Ce que MOD-1 doit garantir pour MEM, qui n'a pas encore de fiche** : l'usage est une
entité de plein droit avec une identité stable, un passage et une version restent
référençables sans passer par un usage, et rien ne suppose qu'un `claim` existe. Une carte
de révision ne peut pas pendre du seul usage — l'helléniste qui révise l'original contre sa
traduction n'a aucun `claim` à formuler.

**Migrations en SQL nu, pas dans le DSL d'un ORM.** Le schéma est le contrat : il doit se
lire et se rejouer avec le client `sqlite3` seul. C'est aussi ce qui interdit de faire de
la clé de recherche une colonne générée appelant une fonction applicative — le schéma
deviendrait illisible par tout outil qui ne l'a pas enregistrée, et le test de rechargement
de cette fiche échouerait.

**Nommage** : `passage`, `text_version`, `passage_use`, `locus` avec sa forme, son système
et sa clé de tri. Le mot `version` seul est proscrit. Voir `docs/glossaire.md`.
