---
chantier: IMP-1
statut: à venir
---

# IMP-1 — les surlignages venus d'ailleurs

**Point de départ** — cadrage du 19 septembre 2026. Kindle et Kobo d'abord ; une édition à
nous quand le fichier ne nomme qu'un titre. Rien n'est écrit.

## Reste

### Arbitrages
- [ ] Trancher l'identité d'un surlignage Kindle, qui n'en porte aucune
- [ ] Trancher ce qu'on fait d'un surlignage que Kindle a tronqué, et qui le dit
- [ ] Trancher si la base Kobo se lit en place ou sur une copie
- [ ] Trancher quand se propose le rapprochement d'une édition à nous avec une notice Zotero
- [ ] Trancher si un import sans appareil branché a un sens, et lequel

### Ce qu'il faut relever sur des fichiers réels avant d'écrire
- [ ] Un `My Clippings.txt` réel, avec sa langue, son encodage et ses trois sortes d'entrées
- [ ] La forme exacte de la ligne de métadonnées dans la langue de l'appareil de l'auteur
- [ ] Le schéma réel de `KoboReader.sqlite` : la table des signets, ses colonnes, ce qui y fait identité
- [ ] Ce qu'un surlignage Kobo porte comme position, et si le retour au texte peut s'en servir
- [ ] Le volume réel : combien de surlignages, sur combien d'ouvrages

### Kindle
- [ ] `My Clippings.txt` se lit quelle que soit la langue de l'appareil
- [ ] Les trois sortes — surlignage, note, signet — sont distinguées, et seule la première produit une citation
- [ ] Une note de lecture est conservée sans jamais devenir un `text_raw`
- [ ] Un emplacement Kindle s'enregistre comme tel, et ne sort jamais en fausse page
- [ ] Une page annoncée par Kindle s'enregistre comme page, quand il y en a une
- [ ] Une réimportation du même fichier ne crée aucun doublon
- [ ] Un surlignage étendu depuis la dernière lecture met à jour le précédent au lieu d'en créer un second
- [ ] Un surlignage tronqué par Kindle est signalé, et jamais donné pour entier

### Kobo
- [ ] Les surlignages se lisent sans qu'une seule écriture parte vers l'appareil
- [ ] L'identifiant que Kobo donne sert d'identité, au lieu d'en dériver une
- [ ] La position Kobo s'enregistre sous une forme que le retour au texte sait utiliser
- [ ] L'annotation du lecteur est conservée sans entrer dans le texte cité

### Identité et source
- [ ] Une citation importée porte sa portée, qui est le fichier
- [ ] Deux fichiers portant les mêmes identifiants internes donnent deux citations, et non une écrasée
- [ ] Un ouvrage nommé en texte libre donne une édition à nous, sans identifiant Zotero
- [ ] Deux surlignages du même ouvrage ne créent qu'une seule édition
- [ ] Une édition à nous se rattache à une notice Zotero sans qu'aucune citation bouge
- [ ] Un ouvrage déjà connu de Zotero est signalé comme tel, et le rapprochement reste un geste

### Ce que l'import n'a pas le droit de faire
- [ ] Aucun fichier source n'est modifié, jamais
- [ ] Un surlignage effacé de l'appareil laisse sa citation en place
- [ ] L'import annonce sa répartition avant d'écrire, et `--ecrire` est un geste séparé
- [ ] Ce que le fichier porte comme texte entre tel quel dans `text_raw`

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
