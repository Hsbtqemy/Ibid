---
chantier: IMP-1
statut: interrompu
---

# IMP-1 — les surlignages venus d'ailleurs

**Arrêté sur** — la page que donne Kindle gardée avec l'emplacement (décision de Hugo, migration 040),
commit `f77cd45`, 28 décembre ; la passe de Hugo reste à faire, sur un vrai fichier. Avant elle, l'emplacement corrigé ici gardé à la réimportation, commit `7a27fd1`, 28 décembre. Avant lui, le choix de ce qu'on importe et l'auteur des livres (demande de Hugo, après son
premier import d'Apple Books), commit `c6e01f2`, 27 décembre : on décoche un livre ou un
surlignage, ce qu'on laisse revient à l'import suivant, et l'auteur que donne la source devient
celui du livre au lieu de rester collé au titre. Vérifié dans un navigateur sans tête, sur une base
Apple Books fabriquée ; la passe de Hugo reste à faire. Avant lui, l'appli Kindle et Apple Books, commit `aa4eb7d`, 13 décembre :
`recueillir --carnet` lit le carnet exporté par l'appli Kindle (HTML ou CSV) et le range
sous `kindle`, avec l'identité de la liseuse ; `recueillir --apple-books` lit les deux
bases d'Apple Books sur le Mac, copiées, l'UUID pour identité. Écrits sans fichier réel,
comme le reste. Avant lui, une citation recueillie puis supprimée ici ne revient plus, commit
`35788e4`, 13 décembre : la suppression l'écarte sous son appareil, et le recueil suivant
la compte au lieu de la recréer. Avant lui, le recueil ouvert depuis l'écran, commit `710d972`, 13 décembre : le
geste vit dans `noyau/import/recueil.ts`, que la commande et la couture appellent toutes
deux. Les relevés sur fichiers réels restent à faire. Avant lui, l'import écrit AVANT les relevés, à la demande de l'auteur, commit
`2e27a89`, 13 décembre : `npm run recueillir` fait entrer un `My Clippings.txt` ou une base
Kobo, annonce avant d'écrire, et compte ce qu'il ne reconnaît pas au lieu de le deviner. Les
relevés sur fichiers réels restent à faire, et diront ce qu'il faut corriger. Avant lui,
l'instrument du relevé, commits `868bad8` et `7510396`, 20 septembre : `npm run relever`
lit un `My Clippings.txt` et une base Kobo, rend compte de ce qu'ils portent, et n'écrit
rien — ni en base, ni dans le fichier, ni dans l'appareil. Aucun import n'est écrit : la
fiche demande une zone entière de relevés AVANT, et l'instrument est ce qu'il fallait pour
les faire. Reste à le passer sur des fichiers réels, ce qui demande la machine de l'auteur.
Avant lui, le cadrage du 19 septembre.

## Reste

### Arbitrages
- [x] Trancher l'identité d'un surlignage Kindle, qui n'en porte aucune — ouvrage, début d'emplacement, texte ; à revoir sur un vrai fichier
- [x] Trancher ce qu'on fait d'un surlignage que Kindle a tronqué, et qui le dit — la phrase de limite n'entre pas, l'ouvrage est nommé
- [x] Trancher si la base Kobo se lit en place ou sur une copie — sur une copie : une base WAL ouverte en lecture seule écrit encore un `-shm`
- [ ] Trancher quand se propose le rapprochement d'une édition à nous avec une notice Zotero
- [ ] Trancher si un import sans appareil branché a un sens, et lequel

### L'instrument du relevé
- [x] Une commande lit un `My Clippings.txt` et une base Kobo sans rien écrire, nulle part
- [x] La ligne de métadonnées se réduit à sa TOURNURE, sans être reconnue par ses mots anglais
- [x] Les chiffres de la date ne passent jamais pour une position
- [x] La base d'une liseuse s'ouvre en lecture seule, et jamais par `ouvrir()`, qui migrerait
- [x] Aucun texte surligné ne sort du relevé, même court, même peu nombreux
- [x] Le relevé compte ce qu'il ne reconnaît PAS : entrées malformées, décodage manqué, champs vides
- [x] L'encodage se lit dans les OCTETS, et un fichier UTF-16 tout en ASCII ne passe pas pour une entrée
- [x] Le compte des malformations ne compte pas le cas normal — un signet n'en est pas une

### Ce qu'il faut relever sur des fichiers réels avant d'écrire
- [ ] Un `My Clippings.txt` réel, avec sa langue, son encodage et ses trois sortes d'entrées
- [ ] La forme exacte de la ligne de métadonnées dans la langue de l'appareil de l'auteur
- [ ] Le schéma réel de `KoboReader.sqlite` : la table des signets, ses colonnes, ce qui y fait identité
- [ ] Ce qu'un surlignage Kobo porte comme position, et si le retour au texte peut s'en servir
- [ ] Le volume réel : combien de surlignages, sur combien d'ouvrages

### Kindle
- [ ] `My Clippings.txt` se lit quelle que soit la langue de l'appareil
- [x] Les trois sortes — surlignage, note, signet — sont distinguées, et seule la première produit une citation
- [x] Une note de lecture est conservée sans jamais devenir un `text_raw` — quand un surlignage la porte ; une note seule est comptée, pas gardée
- [x] Un emplacement Kindle s'enregistre comme tel, et ne sort jamais en fausse page
- [x] Une page annoncée par Kindle s'enregistre comme page, quand il y en a une
- [x] Quand Kindle donne la page ET l'emplacement, les deux entrent, et la page se cite ; un nouvel import la donne aussi aux citations déjà là
- [x] Une réimportation du même fichier ne crée aucun doublon
- [ ] Un surlignage étendu depuis la dernière lecture met à jour le précédent au lieu d'en créer un second
- [x] Un surlignage tronqué par Kindle est signalé, et jamais donné pour entier — la limite de l'éditeur ; une troncature silencieuse ne se voit pas

### Kobo
- [x] Les surlignages se lisent sans qu'une seule écriture parte vers l'appareil
- [x] L'identifiant que Kobo donne sert d'identité, au lieu d'en dériver une
- [ ] La position Kobo s'enregistre sous une forme que le retour au texte sait utiliser
- [x] L'annotation du lecteur est conservée sans entrer dans le texte cité

### Identité et source
- [x] Une citation importée porte sa portée, qui est le fichier — l'APPAREIL, nommé par `--appareil` : un chemin change à chaque branchement
- [x] Deux fichiers portant les mêmes identifiants internes donnent deux citations, et non une écrasée — sous deux appareils
- [x] Un ouvrage nommé en texte libre donne une édition à nous, sans identifiant Zotero —
      la porte est venue de MOD-4 le 21 septembre, avant l'import : `npm run editions`
- [x] Deux surlignages du même ouvrage ne créent qu'une seule édition
- [ ] Une édition à nous se rattache à une notice Zotero sans qu'aucune citation bouge
- [x] Un ouvrage déjà connu de Zotero est signalé comme tel, et le rapprochement reste un geste

### Ce que l'écriture du 13 décembre a laissé ouvert
- [x] Une citation recueillie puis supprimée ici revient au recueil suivant — `reader_highlight_ecarte`, le pendant de `zotero_annotation_ecartee`, sous (appareil, clé)
- [ ] Une note Kindle sans surlignage pour la porter n'est gardée nulle part
- [x] Le recueil s'ouvre depuis l'écran — page « importer », le même geste que la commande, porté par `recueil.ts`
- [ ] Les mots de sorte et de position, éprouvés sur un fichier réel dans la langue de l'appareil de l'auteur

### L'appli Kindle et Apple Books
- [x] Le carnet exporté par l'appli Kindle entre, en HTML comme en CSV, sous l'appareil `kindle`
- [x] Un surlignage du carnet déjà recueilli depuis la liseuse n'est pas doublé — même ouvrage, même début, même texte
- [x] Apple Books se lit sur le Mac sans qu'une écriture parte vers ses bases, et l'UUID sert d'identité
- [x] Une annotation supprimée dans Apple Books est comptée, jamais recueillie
- [ ] Un vrai carnet HTML de l'appli, dans la langue de l'auteur : les classes, la tournure de l'en-tête
- [ ] Le CSV de l'appli existe-t-il encore, et sous quelle forme exacte d'en-tête
- [ ] Le titre du carnet et celui du `My Clippings.txt` s'écrivent-ils pareil — sinon, pas de reconnaissance entre les deux
- [ ] Une vraie base Apple Books : les noms de colonnes, `ZANNOTATIONDELETED`, les signets sans texte
- [ ] macOS laisse-t-il lire le conteneur d'Apple Books sans « Accès complet au disque »
- [ ] Le CFI d'Apple Books, utilisable par le retour au texte

### Choisir et corriger, après le premier import réel d'Apple Books
- [x] Un livre ou un surlignage se laisse de côté avant d'écrire, dans tous les imports, et revient à l'import suivant
- [x] L'auteur donné par la source devient celui du livre, et un livre déjà entré sans auteur le reçoit
- [x] Le titre et l'auteur d'un livre neuf se corrigent avant qu'il entre
- [ ] Trancher s'il faut un « ne plus proposer » pour ce qu'on laisse chaque fois

### Ce que l'import n'a pas le droit de faire
- [x] Aucun fichier source n'est modifié, jamais
- [x] Un surlignage effacé de l'appareil laisse sa citation en place
- [x] L'import annonce sa répartition avant d'écrire, et `--ecrire` est un geste séparé
- [x] Ce que le fichier porte comme texte entre tel quel dans `text_raw`

## Mis en attente le 21 septembre

Hors de la v1, tranché dans CON-1 : l'import de liseuses est un chantier d'ENTRÉE : il ne manque pas au geste « écrire un chapitre ». `différé` et non `interrompu` — le gabarit
distingue « mis en attente exprès » d'« arrêté en plein travail », et c'est le premier mot
qui est juste ici.

Ce qui le rouvrira : la v1 livrée, ou la décision de changer le périmètre.

## Contexte

ZOT-2 lit ce qu'on annote **dans** Zotero. C'est le cas du PDF ouvert au bureau, et c'est
déjà beaucoup — mais ce n'est pas là qu'on lit. On lit dans le métro sur une liseuse, au lit
sur un Kobo, et ces surlignages-là s'accumulent par milliers sans jamais rencontrer Zotero.
Un chercheur qui a lu dix ans sur Kindle a un corpus entier hors de portée de son appareil
critique.

C'est le seul trou du chemin « citer » : tout le reste est en place. Le modèle prévoit
`origin = 'file_import'` depuis la migration initiale, la portée d'origine depuis la 013, et
`locator_kind` connaît déjà `kindle_location`. Le schéma attendait ce chantier ; il ne
demande aucune migration pour l'accueillir.

**Et ce chantier a déjà causé un défaut, avant d'exister.** L'export docx refusait de
s'ouvrir dès qu'une citation portait un caractère de contrôle — U+000C, ce qu'un extracteur
de PDF laisse à la place d'un changement de page. Corrigé le 19 septembre au rendu, où il
devait l'être. Ce qu'il faut en retenir ici : **le texte qui arrivera par IMP sera plus sale
que celui de Zotero**, parce qu'il vient d'appareils et d'extracteurs qui ne se relisent pas.
L'invariant 1 tient — `text_raw` garde ce que la source portait — et c'est aux étages de
sortie de s'arranger avec.

## Décisions du cadrage

**Kindle et Kobo d'abord, avant le CSV et avant l'EPUB.** Les trois se défendaient, et
l'ordre se joue sur une question : lequel apporte un corpus réel le premier jour ?

Le CSV est le moins cher à construire et le plus facile à éprouver, mais il exige de
l'utilisateur qu'il exporte d'abord ailleurs — on aurait bâti une porte d'entrée sans avoir
vérifié qu'on savait recevoir quoi que ce soit. Il viendra, et il sera meilleur pour avoir
été écrit après : les questions d'identité et de source, une fois tranchées sur un cas réel,
se réutilisent telles quelles.

L'EPUB et le PDF ne sont pas un import mais un **service rendu à ZOT-2** — ils ferment deux
cases de cette fiche-là, la localisation EPUB exploitable et le retour au PDF à la bonne
page. C'est du travail utile et technique, qui n'apporte pas une citation de plus.

Restent les liseuses, où le texte est **déjà extrait**. Aucun document à analyser, aucune
dépendance à prendre : un fichier texte d'un côté, une base SQLite de l'autre — et
`node:sqlite` est déjà là.

**Les deux appareils ne posent pas le même problème, et c'est ce qui rend la paire
intéressante.**

Kobo tient ses surlignages dans une base SQLite, avec un identifiant par surlignage et une
position dans le texte. C'est le cas facile : l'identité est **donnée**, comme la clé d'une
annotation Zotero, et tout ce que ZOT-2 a appris sur l'idempotence se transpose.

Kindle écrit un fichier texte que personne n'a conçu pour être relu par une machine. Pas
d'identifiant, pas de suppression — le fichier ne fait que croître, et un surlignage étendu
d'une phrase y apparaît une seconde fois sans que rien ne dise qu'il remplace le premier. La
ligne de métadonnées est écrite dans la langue de l'appareil, ce qui interdit de la
reconnaître par ses mots anglais. **L'identité est donc à FABRIQUER**, et c'est le premier
arbitrage de ce chantier.

Ce qu'on a appris cette semaine s'y applique directement : une identité fabriquée qui rate
un cas ne produit pas une erreur, elle produit un doublon ou un écrasement silencieux. La
migration 013 a coûté une table refaite pour l'avoir découvert tard ; ici, on le sait
d'avance, et la portée — le fichier — est déjà prévue par le schéma.

**Une édition à nous, quand le fichier ne nomme qu'un titre.** Un clipping Kindle dit
« La République (Platon) » en texte libre, et rien d'autre. Trois réponses étaient possibles.

Exiger qu'on désigne d'abord la notice Zotero tiendrait l'invariant 4 au plus strict, et
transformerait deux mille surlignages en travail de tri avant la moindre utilité. Ne rien
créer du tout laisserait des citations qu'on ne peut pas citer — elles n'auraient aucune
référence à porter.

Donc une édition **à nous**, sans identifiant Zotero : le schéma le permet depuis le premier
jour, `edition.zotero_library_id` étant nullable, et l'invariant 4 n'est pas contredit — il
dit que Zotero fait foi *pour ce qui vient de Zotero*, et que ce qui relève de la citation
nous appartient en propre. Une édition qui ne vient pas de Zotero ne lui doit rien.

**Le prix est nommé** : le même livre peut finir avec deux éditions, l'une à nous, l'autre
rapatriée de Zotero. C'est exactement ce que `oublier --avec-citations` a appris à réparer en
septembre, et ce n'est pas un état qu'on laisse s'installer — d'où la case sur le
rapprochement. Mais **il ne sera pas automatique**. Rapprocher deux éditions est le même
geste humain que rapprocher deux passages : ce projet refuse d'inférer ailleurs, il n'y a pas
de raison de commencer ici. L'import signalera qu'un ouvrage du même nom existe déjà côté
Zotero ; il ne décidera pas que c'est le même.

**Le fichier ne se modifie jamais, et l'appareil non plus.** C'est plus fort que
l'invariant 5, qui interdit la cascade : ici on ne touche pas même à la source. Un
`My Clippings.txt` se lit, jamais ne se purge — même si l'appareil de l'utilisateur gagnerait
à ce qu'on l'allège. Et la base d'un Kobo branché est la base d'un logiciel qui tourne :
savoir si on la lit en place, en lecture seule, ou sur une copie prise d'abord, est un
arbitrage ouvert. La règle du mono-écrivain vaut pour notre base ; celle de Kobo n'est pas la
nôtre du tout, et c'est une raison de plus de n'y rien écrire.

**Ce qui se relève avant d'écrire une ligne.** Le dépôt a une méthode pour ça, et elle a
rapporté deux fois cette semaine ce qu'aucun essai n'aurait donné : le banc avant le choix,
les six annotations réelles avant l'interprétation, l'épreuve contre un Zotero réel qui a
révélé que les deux API n'appellent pas la bibliothèque personnelle par le même nom. Un
`My Clippings.txt` réel et un `KoboReader.sqlite` réel diront en une heure ce qu'une semaine
de suppositions dirait mal — d'où une zone entière de cette fiche qui ne demande que de
regarder.


## L'instrument avant l'import

La fiche demande une zone entière de RELEVÉS avant d'écrire une ligne, et la raison y est
écrite : « un `My Clippings.txt` réel dira en une heure ce qu'une semaine de suppositions
dirait mal ». Le dépôt a déjà fait ça une fois, pour Zotero, et ça a rapporté ce qu'aucun
essai n'aurait donné — dont le fait que les deux API n'appellent pas la bibliothèque
personnelle par le même nom.

**Alors c'est l'instrument qui est écrit, pas l'import.** `npm run relever` lit, compte, rend
compte. Il n'a pas de `--base`, parce qu'il n'a rien à écrire. Il reprend la règle de la
reconnaissance Zotero : compter ce qu'on ne reconnaît PAS — un champ absent se verrait, un
champ renommé passerait inaperçu.

**Ce qu'il refuse de deviner.** La ligne de métadonnées Kindle est écrite dans la langue de
l'appareil, et la reconnaître par ses mots anglais est la faute qui attend tout le monde ici.
L'instrument en rend donc la TOURNURE : chaque champ réduit à ce qui précède son premier
chiffre. Un fichier de trois mille entrées se résume à trois ou quatre formes, et c'est
l'humain qui dit laquelle est un surlignage, une note, un signet.

**Ce qu'il refuse de faire sortir.** Aucun texte surligné. Le relevé d'une liseuse est le
relevé d'une lecture : ce que quelqu'un a surligné dans dix ans de livres dit de lui plus
qu'il ne l'imagine. Des comptes, des longueurs, des formes. Les titres d'ouvrages, eux,
sortent — sans eux le relevé ne dirait pas sur quoi il porte, et un titre de livre n'est pas
une lecture.

## Quatre défauts de l'instrument, tous vus en le conduisant

Aucun n'était visible à la lecture, et le plus grave contredisait la promesse la plus forte
du module.

**La date passait pour une position.** `nombres()` lisait la ligne entière, et la date porte
des chiffres. Deux surlignages du même emplacement ajoutés deux jours différents avaient donc
deux positions distinctes — et les comptes de l'arbitrage, qui portent précisément là-dessus,
rendaient zéro sur un fichier bâti pour les faire parler. L'horloge `14:22:31` est la
reconnaissance qu'on peut se permettre : elle s'écrit pareil dans toutes les langues de
l'appareil, là où « Ajouté » ne s'écrit pareil dans aucune.

**Une tournure se présentait en sept formes.** Le jour de la semaine précède le premier
chiffre : « Ajouté le mardi » et « Ajouté le jeudi » faisaient deux formes. L'instrument
promettait de résumer trois mille entrées à trois ou quatre formes et n'en faisait rien.

**Le préfixe strict ne trouvait rien.** Un surlignage étendu est réextrait du livre, et sa
ponctuation finale bouge : « …notre nature. » n'est pas un préfixe de « …notre nature du
côté… », alors que c'est manifestement le même surlignage allongé. On mesure le plus long
DÉBUT COMMUN, ce qui attrape le phénomène réel au lieu de sa version idéale. Vingt caractères,
seuil assumé.

**ET LE TEXTE SURLIGNÉ SORTAIT.** La garde était fondée sur la LONGUEUR : un passage de
cinquante-sept caractères passait sous le plafond de soixante et sortait, à peine masqué de
ses chiffres. Un vrai Kobo en porte des centaines. La longueur était le mauvais critère : ce
qui distingue une position d'un passage n'est pas sa taille, c'est sa STRUCTURE — une
position, un chemin, une date ne portent pas d'espaces entre des mots. Au-delà de trois mots,
une valeur est de la prose, et un seul mot de trop tait la colonne entière. Une position qu'on
ne montre pas coûte un relevé moins riche ; un passage qu'on montre coûte la lecture de
quelqu'un.

**Et un cinquième, trouvé par un essai** : un fichier qui n'est pas une base SQLite
s'ouvrait sans se plaindre, parce que SQLite n'ouvre vraiment qu'à la première requête.
L'erreur arrivait plus loin, là où le message ne parle plus du fichier qu'on a nommé. Une
lecture de `sqlite_master` prouve maintenant l'ouverture.

## Le danger qui vaut d'être écrit en gros

`ouvrir()` de ce dépôt applique nos migrations. Appliqué à la base d'un Kobo, **il y créerait
nos tables** — dans l'appareil de quelqu'un d'autre, que son propre logiciel relira. Le
module de relevé ouvre donc `node:sqlite` directement, en lecture seule, et ne passe par
aucune aide de `modele/`. Un essai vérifie qu'une écriture y est refusée et qu'aucune de nos
tables n'y est apparue : l'erreur serait invisible autrement, nos migrations s'appliquant
sans bruit.


## La passe sur l'instrument, et le compte faux que rien ne signalait

Trois trouvailles, et la première est de la famille exacte que ce dépôt poursuit depuis une
semaine.

**Un `My Clippings.txt` d'un livre ANGLAIS réenregistré en UTF-16 se présentait comme une
seule entrée.** Tout y est de l'ASCII, donc chaque caractère devient « lettre, octet nul » —
deux octets parfaitement valides en UTF-8. Aucun caractère de remplacement, aucun
avertissement. Mais le séparateur de dix signes égal ne se reconnaît plus : six entrées
devenaient une, et tous les comptes qui suivent étaient faux sans qu'un mot le dise.

Le relevé jugeait l'encodage APRÈS l'avoir subi, en comptant les U+FFFD que laisse un
décodage manqué. Ça marche pour un fichier français, dont les accents se cassent
bruyamment ; ça se tait sur le cas le plus courant du monde anglophone, où il n'y a pas
d'accent à casser. **Les octets d'abord, le texte ensuite** : un octet nul sur deux n'est
pas une hypothèse, c'est une signature — de l'UTF-8 n'en porte jamais.

Ce qui n'est ni UTF-8 ni UTF-16 se signale au lieu d'être deviné : trancher entre latin-1
et cp1252 serait une loterie, et le relevé ne fait pas passer une loterie pour une lecture.
L'encodage EMPLOYÉ est dit dans le relevé, parce que tout le reste en dépend.

**Un signet était compté comme une malformation.** Une entrée sans texte n'a pas la ligne
vide qui sépare la métadonnée du texte, faute de texte. Un fichier réel porte des centaines
de signets : ils auraient noyé les vraies malformations. **Un compte de défauts qui compte
le cas normal est pire que pas de compte — on le croit.**

Deux mesures de plus, de la même discipline : les entrées dont aucun champ ne porte
d'horloge — leur date n'est pas reconnue, donc ses chiffres ont pu passer pour une
position — et les séparateurs d'une longueur inattendue, qui disent qu'une ligne de texte a
peut-être été prise pour un séparateur. Dans un livre technique, une ligne de tirets est
une chose qui existe.

**Et une inquiétude écartée en mesurant plutôt qu'en réparant.** Le relevé Kobo lance trois
requêtes par colonne plus un échantillon, et un vrai `KoboReader.sqlite` porte une centaine
de colonnes sur des dizaines de milliers de lignes. Sur une base fabriquée à cette taille —
14 Mo, cent colonnes, vingt mille lignes — il prend deux secondes. Aucune garde à poser, et
c'est écrit ici pour ne pas la poser plus tard « au cas où ».
