---
chantier: MOD-1
statut: livré
---

# MOD-1 — le schéma noyau

**Arrêté sur** — la mise en forme à côté du texte (table `text_format`, migration 037), commit `ce35157`, 26 décembre (PR séparée vers `dev`). Avant elle, `voir`, qui lit en un seul endroit tout ce qui pend d'une citation, commit `3174b10`, 22 septembre : le seul relevé complet était l'annonce de `supprimer`. Avant lui, cette annonce rattrapée sur ce que les chantiers suivants ont fait pendre d'une citation, commit `e28bf60`, même jour. Le chantier était complet avant ça : Schéma, clés de tri, jeu des six cas, puis le chemin d'écriture qui manquait entièrement : rapatriement d'une source Zotero, saisie d'une citation, et les commandes pour s'en servir — `corriger`, `supprimer`, la saisie d'un intervalle, le mode de journalisation. La dernière case était la seule règle du chantier que rien ne vérifiait : « une référence à un passage reste repointable ». Elle est vérifiée depuis le commit `3749714`, par un balayage générique de toutes les colonnes texte de toutes les tables après la fusion que MOD-3 fera — une dénormalisation future y tombe sans que personne ait pensé à l'y chercher. L'essai a montré au passage que « repointable » ne veut pas dire « repointable par un UPDATE » : trois unicités portent sur `passage_id`, dont une que MOD-3 doit trancher.

## Reste

### Arbitrages
- [x] Trancher le moteur de stockage : SQLite avec FTS5 ou PostgreSQL
- [x] Trancher si `locus_type` est une énumération fermée ou une table extensible par l'utilisateur
- [x] Trancher si le traducteur est un rôle porté par `author` ou une entité distincte
- [x] Trancher si `text_version.role` autorise plusieurs originaux pour un même passage
- [x] Arrêter la liste fermée des formes de locus, et dire lesquelles sont les six types du jeu de test

### Schéma
- [x] Un passage enregistré avec son grec et deux traductions se retrouve par « Rép. 514a » sans qu'aucune édition soit connue
- [x] Deux traductions du même passage portent des numéros de page différents et une requête les distingue
- [x] Supprimer une édition laisse ses passages en place et marque ses versions orphelines
- [x] Une œuvre sans édition connue s'enregistre sans qu'aucun champ obligatoire reste vide
- [x] Une citation dont la source n'est pas identifiée s'enregistre et reste retrouvable
- [x] Une translittération pend de la version qu'elle translittère, et non du passage
- [x] Deux versions en langue originale coexistent sur un même passage sans qu'aucune contrainte s'y oppose
- [x] Un passage a au plus un texte de base, et c'est la base qui le garantit
- [x] Un locus se trie dans l'ordre du texte quelle que soit sa forme
- [x] Un usage cite deux versions du même passage en un seul acte, et le locator rendu vient des versions citées
- [x] Un usage ne rend que des versions du passage qu'il cite
- [x] Une version ne dérive que d'une version du même passage
- [x] `updated_at` suit les modifications sans écraser une date posée par l'appelant
- [x] Une version personnelle se distingue d'une version publiée sans qu'on ait à lire `edition_id`
- [x] Une référence à un passage reste repointable : aucune donnée de passage n'est recopiée ailleurs
- [x] Un passage porte plusieurs adresses dans des systèmes différents et se retrouve par n'importe laquelle
- [x] Un locus couvrant un intervalle s'enregistre et se retrouve par l'une ou l'autre de ses bornes
- [x] Un intervalle se saisit en ligne de commande, et l'écrire en un seul morceau est refusé
- [x] SQLite et le noyau ordonnent les clés de tri à l'identique, et `BETWEEN` dit ce que `contient` dit

### En ligne de commande
- [x] Une citation se saisit, se retrouve et se rend sans aucune interface
- [x] Les clés périmées se recalculent en une commande, rejouable et interrompable
- [x] Le texte d'une citation se recoupe sans SQL, et reste retrouvable aussitôt par ses nouveaux mots
- [x] Une citation se supprime, et l'outil dit ce qui disparaît avec elle
- [x] Une citation employée dans un usage ne s'efface pas sous le travail qui l'emploie
- [x] L'annonce de `supprimer` compte ce que MEM-1, OCR-1 et MOD-2 ont fait pendre d'une citation depuis : cartes, lecture du moteur, tags du passage
- [x] Une version dont une autre dérive ne s'efface pas sous sa dérivée, et le refus se lit avant d'écrire
- [x] Tout ce qui pend d'une citation se lit en un seul endroit, par les mêmes lectures que les commandes qui agissent, sans avoir à menacer de la supprimer
- [x] La base entière sort dans un fichier lisible, et y rentre à l'identique
- [x] Une restauration refuse une base déjà peuplée plutôt que de mélanger deux états
- [x] Une sauvegarde refuse d'écrire sur une base, et une écriture interrompue laisse la précédente entière
- [x] L'italique, le gras, « je souligne » et le surlignage se posent sans toucher à `text_raw`, et ne glissent jamais sur d'autres mots quand le texte change
- [x] Le jeu d'essai ne se charge que dans une base neuve, et son chemin est exigé

### Migrations
- [x] La migration initiale s'applique sur une base vide et se rejoue sans erreur
- [x] Le schéma se dump et se recharge à l'identique
- [x] Un jeu d'essai couvrant les six cas de locus se charge sans intervention
- [x] Une adresse ne peut pas contredire la forme de son système
- [x] Les migrations s'appliquent et se rejouent avec le client `sqlite3` seul, sans fonction applicative enregistrée
- [x] Toute ligne porte un identifiant global, généré hors ligne et ordonné dans le temps
- [x] Deux appareils créant chacun une citation hors ligne ne produisent aucune collision d'identifiant

## Contexte

### Ce qui pend d'une citation, vérifié le 22 septembre

La question était : qu'est-ce qui est associé à une citation, et l'outil le sait-il ? Le
schéma répond par ses clés étrangères. D'une **version** pendent, en cascade : sa clé de
repli, ce que Zotero disait de son annotation, la lecture du moteur si elle est océrisée,
ses cartes de révision — texte à trous, source dans les deux sens, confrontation qui la
nomme — et la carte suit sa liaison par déclencheur. Ce qui la **bloque** : un usage qui
la cite, nommément ou par le texte de base, et une version qui en dérive (clé différée,
donc refus à la validation). Du **passage**, quand il part avec sa dernière version :
ses adresses et ses tags. Ce qui **reste** : le journal des réponses, par choix, et
l'édition et l'œuvre, par l'invariant 4.

`supprimer` ne disait que la première ligne de cette liste : l'annonce datait du schéma
d'origine, et trois chantiers avaient depuis fait pendre des choses d'une citation sans
que l'annonce y passe. Rattrapé au commit `e28bf60`, et la lecture qui manquait — la même liste sans menacer — est `voir`, commit `3174b10`. Reste ouvert, hors de ce chantier :
`oublier` compte les citations que `supprimer` retient sous la phrase « employées dans
un travail », qui est fausse quand c'est une dérivée qui retient — ZOT-1 à reprendre si
le cas se présente.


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

## Décisions du second tour

**Le locus est une table, pas un groupe de colonnes sur le passage.** C'est la conséquence
du cas bilingue, et il n'a rien d'exotique : un même passage porte deux adresses dans deux
systèmes — le psaume qui est 51 dans l'hébreu et 50 dans les Septante et la Vulgate, le
texte grec et sa traduction en regard qui ne numérotent pas pareil. Un seul jeu de colonnes
sur le passage ne peut pas les tenir, et la moitié du corpus cible entrerait de travers.
Donc zéro à N adresses par passage, chacune avec son système, sa forme, son intervalle et
ses clés de tri. Bénéfice : le passage se retrouve par n'importe laquelle de ses adresses.

**Le locus est un intervalle, pas un point.** Une citation réelle en est presque toujours
un — *Rép.* 514a–517a, *Il.* I, 1–7, Gen 1, 1–3. Deux bornes, la seconde nullable pour le
cas ponctuel, ne coûtent rien maintenant et obligeraient à toucher toutes les lignes plus
tard. L'invariant 6 porte alors sur la borne de début.

**Les formes de locus**, ensemble fermé : tuple hiérarchique (livre, chapitre, verset ;
acte, scène, vers), canonique alphanumérique (Stephanus 514a, Bekker 1094a), identifiant de
corpus (DK 22 B 12 : auteur, section, numéro), identifiant non ordonnable (la cote d'un
papyrus, où il n'y a pas d'ordre textuel à retrouver), et l'absence de locus. Le système,
lui, reste ouvert.

**Les six cas du jeu de test** : Platon *Rép.* 514a ; Homère *Il.* I, 1–7, qui exerce le
tuple et l'intervalle ; Héraclite DK 22 B 12, fragment sans édition ; Gen 1, 1–3, qui
exerce à la fois le tuple et la coexistence de deux systèmes sur le même passage ; un
surlignage d'EPUB, sans locus ni page ; une citation sans source identifiée, sans rien.

**Identifiants globaux dès la première migration**, ordonnés dans le temps — ULID ou
UUIDv7 plutôt que v4, dont le désordre fragmente l'index. La raison n'est pas un choix de
confort : le mobile écrira, puisque l'état FSRS change à chaque carte révisée et qu'amputer
la révision sur téléphone viderait MEM de son sens pour la moitié du public. Deux appareils
qui créent chacun une ligne hors ligne ne doivent pas produire la même clé, et une clé
auto-incrémentée le garantit impossible.

**Le journal de synchronisation n'est PAS pris maintenant**, et c'est délibéré. Les
identifiants globaux coûtent quelques octets par ligne et une décision de migration ; un
journal répliqué est un sous-système complet — journalisation, résolution de conflits,
relais chiffré, reprise après interruption — qui vaut plusieurs mois à lui seul. On paie
l'assurance, on n'achète pas la maison.

Et il ne faut pas le confondre avec le journal de fusion de MOD-3, comme on a failli le
faire : celui-ci trace un geste humain, rare et réversible ; un journal de synchronisation
capture toute écriture, en continu, avec un ordre total. Même mécanique de surface,
exigences sans rapport.

## Ce qui reste, après le premier commit

Le schéma est posé et ce qu'il garantit est tenu par la base plutôt que par le code.
Restent trois choses, toutes des remplissages plutôt que des décisions.

**L'encodage des clés de tri** n'est pas écrit. La colonne existe, son contrat est
documenté — composantes numériques cadrées à gauche, ordre lexicographique égal à l'ordre
du texte — mais rien ne le produit encore, donc la case sur le tri reste ouverte, et celle
de l'intervalle avec elle.

**Le jeu des six cas** n'est pas chargé. C'est lui qui dira si le schéma tient : Platon,
Homère, Héraclite, la Genèse avec ses deux systèmes, un surlignage d'EPUB, une citation
sans source.

**La distinction publiée / personnelle** existe en colonne mais n'est exercée par aucun
test.

Le mode de journalisation reste à trancher, et il n'est pas neutre : le WAL sépare le
fichier en trois, alors que la sauvegarde de ce produit est une copie. À traiter avec la
question de la synchronisation, pas avant.

## Relecture du 18 septembre 2026

Trois choses que la première écriture laissait passer, trouvées en relisant le schéma
plutôt qu'en le faisant tourner — aucune n'aurait produit d'erreur, les trois auraient
produit des données fausses.

Deux sont référentielles et de la même famille : deux clés étrangères indépendantes vers
des tables qui pendent toutes deux du passage, sans rien pour dire qu'elles doivent parler
du même. Un usage pouvait rendre la version d'un autre passage ; une version pouvait
dériver de la version d'un autre passage. Des clés composées, incluant la colonne de
passage et différées, ferment les deux — et le report n'est pas un contournement : c'est
ce qui laissera MOD-3 repointer un usage et ses versions dans la même transaction sans
que l'ordre des UPDATE compte.

La troisième est une colonne qui mentait : `updated_at` ne bougeait jamais. Sans
déclencheur, elle n'aurait été démasquée qu'au moment de synchroniser, c'est-à-dire trop
tard.

Leçon de méthode, valable pour la suite : les tests écrits en même temps que le schéma
vérifiaient ce que le schéma prétendait faire. Aucun ne demandait ce qu'il laissait faire.

## Deux corrections portées par le jeu d'essai

**Le cas des deux systèmes n'était pas le bon.** La Genèse avait été citée ; elle est
numérotée de la même façon dans l'hébreu et dans la Vulgate, et n'exerçait donc rien. Le
psautier, lui, diverge réellement : la Vulgate fusionne deux psaumes et décale tout le
reste d'un rang, de sorte que le Miserere est le 51 de l'hébreu et le 50 de la Vulgate.
C'est lui qui est au jeu.

**La forme appartient au système, pas à l'adresse.** Stephanus s'écrit toujours en
canonique, un livre et vers toujours en hiérarchique. La forme portée par l'adresse
laissait deux adresses d'un même système se contredire. Elle est désormais déclarée sur le
système, et une clé composée tient l'accord — l'adresse la reprend seulement pour que son
propre CHECK sur les clés de tri puisse la lire, un CHECK ne regardant jamais une autre
table. La contrainte a immédiatement attrapé une erreur de ce même commit : la cote de
papyrus était rangée dans le système Diels-Kranz.

Le reste ouvert du chantier tient en peu : le mode de journalisation de SQLite, qui se
tranchera avec la synchronisation, et rien d'autre. La suite est TYP-1, dont la colonne de
pliage et son numéro de règle attendent déjà dans le schéma.

## Relecture du jeu d'essai

Un locus grossier ne contenait pas ses subdivisions : « chant I » ne trouvait pas I, 3,
« Rép. 514a » ne trouvait pas sa ligne 3. La cause est arithmétique — la clé d'un point
est un préfixe strict de celle de sa subdivision, donc lui est inférieure — et l'effet est
une sous-correspondance silencieuse, le défaut même que TYP-1 doit éliminer, arrivé par la
porte du modèle. La borne haute porte maintenant un terminateur qui la ferme sur ce
qu'elle englobe.

Deux défauts de tests dans la même passe, qui valent d'être notés parce qu'ils sont du
même genre : un filtre censé isoler les intervalles ne discriminait plus rien après un
changement d'encodage, et un `PRAGMA foreign_key_check` passé à `exec` ne lève jamais —
la ligne rassurait sans rien vérifier. Un test qui ne peut plus échouer est pire qu'un
test absent : il tient la place.

## Le chemin d'écriture manquait

Constaté le 18 septembre 2026, après la lecture d'une bibliothèque réelle : **rien dans le
code n'écrivait jamais dans la base**, hors du jeu d'essai. Le schéma était posé, la
lecture de Zotero marchait, et le geste central du produit — enregistrer une citation —
n'existait pas.

Personne ne l'avait vu, et la raison est instructive : tout le cadrage supposait que les
citations arriveraient par import. Le chemin de saisie n'était le sujet d'aucun chantier.
Il a fallu une bibliothèque sans une seule citation pour que le trou devienne visible.

Ce qui a été posé : le rapatriement d'un item Zotero en édition plus cache — idempotent,
un item revenu cessant d'être marqué disparu —, la saisie d'un passage avec sa version,
son adresse et sa clé de rapprochement dans la même transaction, et deux commandes
provisoires pour s'en servir sans coque.

La clé se calcule à la saisie plutôt qu'à un passage d'indexeur ultérieur, et ce n'est pas
une optimisation : une citation qu'on vient d'écrire et qu'on ne retrouve pas donne
l'impression que rien n'a été enregistré.

## Ce que la passe du 19 septembre a trouvé dans les fichiers

Le module de sauvegarde était éprouvé de part en part — table par table, ligne par ligne,
aller-retour du jeu d'essai entier, et même un essai qui refuse qu'une table du schéma
échappe à la liste sans qu'on l'ait décidé. Tout cela en mémoire.

**La seule partie qui peut détruire quelque chose n'était pas éprouvée du tout** : le
fichier. C'est le défaut de forme qu'il faut retenir, parce qu'il ne se voit pas en
relisant le code — on éprouve ce qui est commode à éprouver, et ce qui coûte reste dehors.

`sauvegarder --base sitacion.db --vers sitacion.db` remplaçait la base par sa propre
sauvegarde. Trois cent soixante ko de SQLite devenaient treize ko de JSON, et SQLite
répondait ensuite « file is not a database ». Le plus troublant est que rien n'était
perdu : ce qui écrasait la base était une sauvegarde complète d'elle-même. Mais c'est un
hasard, pas une garantie, et il faut déjà savoir ce qui s'est passé pour s'en servir. **Un
module dont la raison d'être est le soir où la base a disparu ne peut pas être ce qui la
fait disparaître.**

L'écriture n'était pas non plus atomique : elle remplaçait la sauvegarde d'hier avant
d'avoir produit celle d'aujourd'hui. Un disque plein au mauvais moment, et il ne restait ni
l'une ni l'autre.

**Les deux gardes sont dans le module, pas dans la ligne de commande.** C'est la règle que
cette semaine a déjà imposée trois fois : une coque, un script de sauvegarde automatique,
un appelant qu'on n'a pas écrit en hériteraient sinon sans rien y pouvoir. La cible se
refuse à sa SIGNATURE — les seize premiers octets d'un fichier SQLite — et non à son
extension : on refuse aussi la base d'à côté, qui n'est pas moins précieuse, et l'utilisateur
nomme ses fichiers comme il veut.

## Le jeu d'essai écrivait dans la base réelle

Même famille, trouvée dans la foulée. `jeu-essai` prenait `sitacion.db` par défaut, et
écrivait pour toute réponse — tous les autres outils du noyau demandent `--ecrire`. Une
commande tapée sans argument mêlait six cas d'essai au travail réel, et rien ne garde la
liste de leurs identifiants : ça ne se retire pas.

**Un essai affirmait pourtant que le second chargement était refusé.** Il l'était, mais par
accident : la clé d'origine du surlignage est unique, et le second passage butait dessus.
Une base portant du vrai travail n'a aucune clé en commun avec le jeu — donc rien ne
butait, et le cas qui comptait n'était pas couvert. C'est la troisième fois cette semaine
qu'une case cochée par un essai qui raisonne faux se révèle plus dangereuse qu'une case
laissée ouverte : elle dit que la question a été posée.

Le chemin est maintenant exigé, et `charger` refuse une base habitée — dans la fonction,
pour les mêmes raisons que ci-dessus.

## L'intervalle qu'on ne pouvait pas saisir, le 19 septembre 2026

La passe portait sur l'invariant 6, le seul dont la fiche dise qu'il « ne se rattrape pas
sans repasser sur toutes les données ». Le module d'encodage est soigné et son raisonnement
tient — le cadrage par des zéros, le préfixe qui précède ce qu'il préfixe, le terminateur
qui ferme l'intervalle sur ses subdivisions, tout y est et tout est éprouvé.

**Le défaut était à l'entrée.** `citer` ne savait exprimer qu'un point. Le modèle porte
pourtant l'intervalle depuis le premier jour, l'encodeur aussi, et « Il. I, 1–7 » est l'un
des six cas du jeu d'essai ; le type `Adresse` a même un champ `fin` que rien n'alimentait.

Qui voulait un intervalle l'écrivait donc comme on l'écrit partout : `--composantes "1-7"`.
Et « 1-7 » n'est pas un nombre. Il échappait au cadrage par des zéros, restait tel quel, et
se rangeait **après toutes les composantes numériques** — après 10, donc après le chant
entier. Le libellé, lui, restait juste :

    ordre obtenu : 1 2  <  1 10  <  2  <  10  <  1-7

C'est le défaut exact que la clé de tri existe pour rendre impossible. Et le fichier portait,
quelques lignes plus bas, le commentaire d'un cousin déjà repéré : « un guillemet mangé
transforme 514 a en 514 : le libellé reste juste, la clé de tri devient fausse, et rien ne le
dirait ». Le même piège, par une autre porte, à côté d'un avertissement qui décrit le piège.

**Le refus reconnaît les tirets du domaine**, et pas seulement celui de l'ASCII : un
helléniste écrit « I, 1–7 » au demi-cadratin. Le refuser sans le reconnaître donnerait
« composante invalide » là où la manœuvre est nommable. Le trait d'union reste admis
ailleurs — une section peut légitimement s'appeler « a-b ».

## Le pont que le module affirmait sans l'éprouver

Le module dit depuis le début que « la même comparaison s'écrit en SQL — `? BETWEEN
sort_start AND sort_end` — et c'est voulu : la recherche et le noyau doivent ordonner
pareil ». **Personne ne l'avait vérifié, et aucune requête ne s'en sert encore.** La clé est
écrite, l'index `locus_ordre` existe, et rien n'ordonne ni ne filtre par eux : « mes
citations du livre VII dans l'ordre » est possible et pas fait.

C'est précisément la raison d'éprouver l'égalité maintenant. Elle tient — et elle tient pour
une raison qu'il vaut mieux avoir écrite : les clés sont en ASCII pur, et la comparaison
binaire de SQLite coïncide alors avec celle de JavaScript sur les unités UTF-16. C'est
l'encodage qui le garantit, pas la chance, puisque toute composante hors de cet alphabet est
refusée. Le jour où quelqu'un élargira l'alphabet, deux essais tomberont.
