---
chantier: ZOT-2
statut: interrompu
---

# ZOT-2 — les annotations deviennent des citations

**Arrêté sur** — la page et la langue corrigées dans Ibid gardées à la relecture (migration 038),
commit `642e97a`, 27 décembre. Avant elles, l'italique et le gras du lecteur de Zotero, lus au lieu de rester en balises, commit `ce35157`, 26 décembre (PR séparée vers `dev`). Avant eux, le retour au PDF à la bonne page, commit `37c7c41`, 16 octobre : la pièce
jointe est gardée, et `voir` donne un lien `zotero://open-pdf/…` qui ouvre le lecteur sur la
page du fichier. Écrit et éprouvé contre la forme du protocole, pas encore dans Zotero — la
case reste ouverte pour ça, et la passe `cheminement` le demande. Avant lui, la table des
provenances, commit `443add1`, 19 septembre. Reste la localisation EPUB.

## Reste

### Arbitrages
- [x] Trancher le rattachement d'une annotation à un passage quand plusieurs annotations visent le même endroit
- [x] Trancher si les couleurs deviennent des tags libres ou des facettes

### Import
- [x] Seules les annotations porteuses d'un texte de la source produisent une version ; les autres n'en produisent pas
- [x] Une annotation « note » ou « texte », dont le contenu est de la main du lecteur, ne devient jamais un `text_raw`
- [x] La position d'une annotation est conservée, page et coordonnées comprises
- [x] Chaque version importée porte le libellé de page fourni par Zotero
- [x] Le commentaire d'une annotation n'entre jamais dans le texte de la citation
- [x] Le commentaire d'une annotation est conservé, et pas seulement compté
- [x] Une note de lecture ne part jamais dans un rendu, ni dans le texte cité
- [x] La couleur d'une annotation produit un tag
- [x] Une balise du lecteur de Zotero devient une mise en forme, et une réimportation complète répare les citations déjà entrées
- [ ] Une annotation d'EPUB conserve sa localisation exploitable
- [x] Deux annotations visant le même paragraphe produisent deux passages, et aucune fusion automatique
- [x] La couleur produit un tag libre, promouvable dans le thésaurus sans perdre ses affectations

### Idempotence
- [x] Une réimportation complète ne crée aucun doublon
- [x] Une citation recoupée à la main n'est pas réécrite par la réimportation ; le reste de ses champs se rafraîchit
- [x] Une annotation modifiée des deux côtés est signalée à chaque import, et tranchée par personne d'autre que l'utilisateur
- [x] Une annotation modifiée dans Zotero met à jour sa version sans effacer les tags ajoutés localement
- [x] Une annotation dont on a supprimé la citation n'est pas recréée par l'import suivant, et le motif du refus est gardé
- [x] Une annotation écartée dans une bibliothèque reste importable dans une autre
- [x] Une forme d'annotation qui porte le nom d'une propriété de prototype ne passe pas pour connue
- [x] Une notice Zotero ne peut pas désigner deux éditions
- [x] Un item supprimé dans Zotero laisse ses citations en place et les marque orphelines
- [x] Une lecture qui ne rend rien ne fait marquer personne
- [x] Une notice restaurée dans Zotero cesse d'être marquée, même sans être redemandée
- [x] Une lecture incrémentale ne fait disparaître personne
- [x] Deux bibliothèques dont deux annotations portent la même clé donnent deux citations, et non une écrasée
- [x] Le numéro fautif se retire avec ses citations, par un geste qui le nomme
- [x] Aucune écriture n'est faite dans Zotero par ce chantier

### Retour à la source
- [x] Une citation importée expose un lien qui ouvre son item dans Zotero
- [ ] Une citation issue d'un PDF expose un lien qui ouvre le PDF à la bonne page — écrit ; à cocher quand le lien aura ouvert un vrai PDF dans Zotero
- [ ] Une citation d'une bibliothèque de groupe rouvre sa source dans le groupe, et non dans la bibliothèque personnelle

## Le retour au PDF, le 16 octobre 2026

**La pièce jointe est gardée, le lien se dérive.** `zotero://open-pdf/` s'adresse à la pièce,
pas à l'annotation : l'import la traversait pour remonter à la notice, et l'oubliait. Deux
colonnes la retiennent — sa clé et son `contentType` —, et le lien se recalcule à la
lecture, comme celui de sélection. La forme du protocole est celle de Zotero ; nos données
n'ont pas à avoir tort le jour où elle change.

**La page ouverte est celle du fichier, pas celle qu'on cite.** `pageIndex` compte les
pages du PDF depuis zéro ; le libellé dit « xii » ou « 3 ». Ouvrir le libellé enverrait
huit pages trop tôt dans un livre à liminaires. Le jeu d'essai avait les deux égaux, ce qui
ne prouvait rien : un essai les sépare.

**Sans page sûre, pas de page promise.** Un EPUB n'en a pas ; un format inconnu — une ligne
d'avant la migration 021, pas encore relue — n'autorise pas à en supposer une. Dans ces cas,
le lien de sélection, qui ne promet que ce qu'il fait.

**Ce qui reste.** Le lien n'a été vérifié que contre la forme qu'on lui suppose : la
passe adverse a retiré du code l'affirmation que `page` compte depuis un, faute d'avoir pu
lire Zotero, et des gabarits répandus lui passent le libellé (`27c5c5a`). Il faut l'avoir
vu ouvrir un vrai PDF, de préférence un livre à liminaires, où les deux divergent. Et `library` vaut pour la
bibliothèque personnelle seulement — un groupe demande `groups/<id>`, et la base ne garde
pas encore le type de bibliothèque, ce que REN-1 note de son côté.

## Les couleurs, une fois MOD-2 posé

Le cadrage avait tranché la nature — des tags libres, préfixés par leur origine. Il
restait à décider **par quoi l'import les retrouve**, et c'est là que tout se joue.

**Par un identifiant, jamais par un libellé.** Une table de correspondance fait tenir la
couleur à l'identifiant du tag. Chercher par libellé aurait défait MOD-2 d'une main après
l'avoir posé de l'autre : l'utilisateur a le droit de renommer « zotero:jaune » en « à
citer » et de le ranger dans son thésaurus — c'est même exactement ce que la promotion
existe pour permettre. Un import qui cherche par libellé n'en trouve plus, en recrée un
second, et les affectations se dispersent entre deux tags qui désignent la même chose.

**L'affectation porte désormais son origine.** La case « met à jour sa version sans
effacer les tags ajoutés localement » reposait sur la prudence du code, et rien d'autre :
quand la couleur d'un surlignage change, l'import doit rétracter le tag de l'ancienne, et
rien ne lui disait si ce tag venait de lui ou de la main de l'utilisateur. Il aurait
retiré les deux, ou aucun. Avec l'origine, le retrait est chirurgical — l'import ne défait
que ce que l'import a fait —, et la garantie est dans la forme des données.

Le geste humain l'emporte dans les deux sens, et c'est délibéré : affecter à la main un
tag posé par l'import le rend inrétractable, et un import ne dégrade jamais en « venu de
Zotero » ce que la main a posé. Une machine ne reprend pas ce qu'un humain a décidé.

**Les couleurs s'annoncent avant d'être posées**, comme le reste de l'import. Elles
entrent dans le classement de l'utilisateur, ce qui est plus intime qu'une citation de
plus.

**Une couleur hors palette se range sous son code.** La palette de Zotero a déjà changé
une fois ; un nom manquant ne doit pas faire perdre l'information — ce serait le pire
moment pour la jeter.

**Ce qu'une annotation « note » colore n'est pas tagué**, et c'est cohérent : ses mots
sont ceux du lecteur, elle ne devient pas une citation, donc elle n'a rien à classer.

`npm run couleurs` répond à « où sont passées mes couleurs ? » : le tag d'aujourd'hui,
renommages et promotions compris, et ce que l'utilisateur y a ajouté lui-même — donner le
seul total ferait passer son travail pour celui de la machine.

## L'orphelinat, le 19 septembre 2026

**On marque, on ne supprime pas** — et on ne supprime NI la notice en cache NI l'édition.
Les effacer paraîtrait cohérent, puisque l'item n'existe plus, et ce serait l'erreur :
l'invariant 4 dit que sans le cache, « une citation orpheline n'aurait plus de source à
afficher ». Une citation dont l'item a disparu doit continuer de dire d'où elle vient, et
ajouter que sa source n'est plus là. Le contraire ne serait pas de la propreté, ce serait
une perte.

**Une lecture qui ne rend rien ne veut pas dire que tout a disparu.** C'est la garde la
plus importante du module, et elle tient en une condition. API coupée en route, clé sans
droits : toute la base se retrouverait marquée perdue. Ce n'est pas un état qu'on rattrape
en relançant — l'utilisateur verrait toutes ses sources signalées disparues, sans raison de
croire que c'est l'outil qui se trompe. Une bibliothèque réellement vidée existe, elle est
rarissime, et elle se répare en un import de plus. L'inverse ne se répare pas en confiance.

**La marque se lève par deux chemins, et aucun ne couvre l'autre.** Le rapatriement d'une
notice l'efface ; mais on ne redemande que les notices dont on a besoin, donc une notice
restaurée SANS son annotation ne repasserait jamais par là. Les deux sont éprouvés
séparément, parce qu'un essai qui passe par le mauvais chemin ne vérifie rien — le premier
que j'ai écrit visait justement celui que le cache couvrait déjà.

**`edition_orphaned_at` ne dit pas la même chose** et ne se confond pas avec :
il marque les versions quand une ÉDITION est supprimée CHEZ NOUS. Deux faits distincts,
deux colonnes.


## La passe adverse du 19 septembre, sur l'orphelinat

**Les disparitions ne se concluent que d'une lecture intégrale**, et c'était une mine
armée par la pose elle-même. Le client sait lire une bibliothèque de deux façons — tout,
ou seulement ce qui a changé — et il le dit page par page, par un drapeau qui existe
depuis le début. La comparaison ne le lisait pas.

Ce n'est pas un défaut d'aujourd'hui : l'import lit tout. C'en est un de demain, le jour
où quelqu'un branchera la lecture incrémentale que `zotero_sync_state` attend — et il
aurait été posé par la fonctionnalité d'à côté, longtemps après que celle-ci a été écrite.
Comparer la base entière à ce qu'une lecture incrémentale rapporte marquerait disparue
toute la bibliothèque inchangée.

**Et une distinction qui manquait au client lui-même.** « Rien n'a changé » et « la lecture
n'a rien rendu » donnent tous deux zéro page, et veulent dire le contraire l'un de l'autre :
un 304 est le cas nominal d'une seconde exécution, une lecture vide est ce qui déclenche la
garde. Sans la distinction, le premier import incrémental crierait à la disparition
générale sur le cas le plus ordinaire qui soit.


## Le commentaire, tranché le 19 septembre 2026

Trois endroits se discutaient, et deux se refusent pour des raisons déjà écrites dans ce
dépôt.

**`passage.note` : non.** Un commentaire porte sur l'ANNOTATION, pas sur le lieu textuel
dans l'œuvre. Deux surlignages du même passage peuvent porter deux remarques, et
l'invariant 2 dit que le passage est indépendant de qui l'a lu — l'y mettre écraserait
l'une par l'autre au prochain import.

**`passage_use.claim` : non, pas tout seul.** Un commentaire EST souvent le début d'un
claim, et MOD-2 lui a construit une place ; mais promouvoir une note de marge en « ce que
cette citation sert à établir » dirait quelque chose de plus fort que ce que l'utilisateur
a écrit. C'est le genre d'inférence que ce projet refuse partout ailleurs. Le geste
existera, et il sera délibéré.

**`zotero_annotation` : oui.** Cette table dit ce qu'elle garde — « ce que Zotero dit d'une
annotation », conservé sans prétendre que c'est à nous. Un commentaire est exactement cela,
et il y rejoint la forme, la couleur, la position et l'ordre de lecture. Il suit donc ce
que Zotero en fait : récrit, il se rafraîchit ; effacé, il s'efface.

**Il ne franchit jamais deux frontières, et ce sont les mêmes.** Il n'entre pas dans
`text_raw` — les mots du lecteur dans la bouche du texte cité sont ce que l'invariant 1
interdit dans son esprit — et il ne part pas dans un rendu : on colle la citation et sa
référence, pas ce qu'on avait griffonné en marge. La forme des données l'interdit, et une
case le vérifie plutôt que de s'y fier.

L'écran le montre à côté de la citation, en italique et derrière un filet. Rien ne doit
permettre de confondre les mots du lecteur avec ceux de l'auteur en parcourant une liste.

## Corrigé le 19 septembre : l'identité portait mal son nom

Le défaut, gardé par écrit depuis le 18 en attendant une décision plutôt qu'une correction
à la hâte : l'index unique portait sur `(origin, origin_key)`, et une clé Zotero n'est
unique QUE dans sa bibliothèque. Deux bibliothèques dont deux annotations partagent une clé
s'écrasaient — texte, page et édition réécrits, sans qu'aucune erreur ne se produise.

**La colonne s'appelle `origin_scope`**, et non `origin_library` : c'est la portée dans
laquelle la clé d'origine est unique. Pour un import de fichier ce sera le fichier, et
c'est le même défaut qui attendait là-bas.

**Elle est non nulle**, avec la chaîne vide pour « portée inconnue ». Le jeu d'essai l'a
exigé dans la minute : dans un index unique SQLite, NULL n'est égal à rien, pas même à un
autre NULL — une colonne nullable dans une clé d'unicité désactive l'unicité partout où
elle est nulle.

**Et la correction cassait le chemin de réparation que `oublier` documente.** « Réimporter
sous le bon numéro, les citations suivront » : elles suivaient PARCE QUE l'identité ignorait
la bibliothèque. Corriger le défaut, c'était retirer la manœuvre — et c'est celle que
l'auteur avait réellement empruntée la semaine dernière.

D'où un geste nommé plutôt qu'un défaut laissé derrière : `oublier --avec-citations` retire
les citations du mauvais numéro en passant par `supprimer`, donc avec ses garanties — une
citation employée dans un travail arrête tout, et l'annotation d'origine est écartée. Ce
n'est pas une cascade au sens de l'invariant 5 : rien ne se déclenche depuis Zotero, c'est
quelqu'un qui désigne une bibliothèque et dit qu'elle n'aurait jamais dû exister.

**Une leçon de méthode.** Corriger un défaut rare peut retirer une manœuvre courante, et
rien dans le défaut ne le dit : ce sont les essais du voisin qui l'ont montré, en tombant.

## Le même défaut, une table plus loin

La passe suivante est allée voir si `text_version` était bien le seul endroit à identifier
une annotation par sa clé nue. Elle ne l'était pas : `zotero_annotation_ecartee`, le
registre de ce qu'on refuse d'importer, retenait la clé seule.

**Et il se manifestait par la réparation qu'on venait d'écrire.** `oublier
--avec-citations` supprime les citations du mauvais numéro, donc écarte leurs annotations
— c'est ce qui empêche l'import suivant de les ramener. Mais les mêmes clés désignent
aussi les annotations de la BONNE bibliothèque : on réparait une chose en en cassant une
autre, et l'import cessait de rafraîchir des citations parfaitement valables sans qu'aucun
message ne le dise. Le geste nommé, écrit pour rendre une manœuvre à son auteur, en
sabotait une seconde.

**La table est refaite** — SQLite ne change pas une clé primaire par `ALTER` — avec
`PRIMARY KEY (origin_scope, origin_key)`. La portée des décisions déjà prises se retrouve
par la version qui porte encore la clé ; à défaut, elle reste vide, et une portée vide est
ACCEPTÉE à la lecture, comme en 013 : ces décisions valaient pour la seule bibliothèque
connue à l'époque, et les perdre reviendrait à réimporter ce qu'on avait refusé — soit
exactement ce que ce registre existe pour empêcher.

**`reprendre` reste sur la clé seule**, toutes bibliothèques confondues, et c'est
délibéré : qui tape « reprends A1 » désigne une annotation qu'il a sous les yeux, pas un
couple — et les décisions d'avant la migration n'ont de toute façon pas de bibliothèque à
nommer.

**La troisième table, où il n'y avait rien à réparer — ou presque.** `edition` portait le
couple `(zotero_library_id, zotero_item_key)` depuis le premier jour : la portée y était.
Ce qui manquait était l'unicité, l'index n'étant qu'un index de recherche. Rien ne crée de
doublon aujourd'hui, `rapatrier` cherchant la ligne avant d'en écrire une — mais c'est
précisément la forme de garantie qui a mordu deux fois cette semaine : **une règle qui vit
dans une fonction tient tant que personne n'écrit une seconde fonction.** Elle est
descendue dans le schéma, en index partiel : les éditions sans notice Zotero doivent
coexister en nombre, et le NULL qui a fait échouer la migration 013 est ici exactement la
propriété qu'on veut.

**Ce que la passe apprend.** Un défaut d'identité ne se corrige pas à l'endroit où on l'a
vu : il se corrige partout où la même clé sert de nom. Trois tables portaient la clé
Zotero, une seule avait été regardée, et les deux autres avaient chacune leur moitié du
problème — l'une sans portée, l'autre sans unicité. Il reste `file_import`, qui n'existe
pas encore et qui prendra les deux à la naissance.


## Contexte

C'est le gisement — *hypothèse, et non constat : voir la mesure ci-dessous.* Un
utilisateur de Zotero qui lit ses PDF dans le lecteur a déjà une base de citations qui
s'ignore, dispersée en passages surlignés. Ce chantier la révélerait en une opération, et
ce serait le meilleur onboarding possible : l'utilisateur voit ses citations apparaître
sans avoir rien saisi.

Dans l'API, les annotations sont des items enfants de la pièce jointe. Vérifier les noms
exacts des champs contre le schéma publié sur `api.zotero.org/schema` avant d'écrire le
mapping — ils n'ont pas été confirmés au moment du cadrage.

Principe non négociable : Zotero possède les métadonnées bibliographiques, nous possédons
les citations. Rien n'est jamais stocké dans une note Zotero — c'est la solution de
facilité, plusieurs plugins la prennent, et elle corrompt les données au premier conflit
de synchronisation.

## Décisions du cadrage

**Un passage par annotation, et aucun rapprochement automatique.** C'est une conséquence
directe de l'invariant 3. Un surlignage de PDF donne trois choses : le PDF, donc une
édition ; un libellé de page, qui appartient à la version ; et un texte. Le passage, lui,
n'a aucun lieu indépendant de l'édition — personne ne sait à quel Stephanus correspond ce
surlignage. Donc le locus du passage est nul dans la grande majorité des données
importées, l'identité du passage ne peut pas s'en déduire, et l'idempotence repose sur la
clé de l'annotation Zotero. Deux surlignages sur le même paragraphe donnent deux passages :
aucune heuristique ne peut décider qu'ils visent le même lieu, et se tromper abîmerait les
données de l'utilisateur.

**Le rapprochement n'est pas un confort ultérieur, c'est MOD-3.** Si chaque annotation crée
son passage sans lien, la structure passage/version ne se matérialise jamais pour
l'essentiel de la base — et cette fiche est le meilleur onboarding du produit, donc
l'essentiel de la base vient d'ici. Le grec relié à sa traduction, la pagination correcte
par version, tout ce qui justifie l'architecture n'existerait que pour les entrées saisies
à la main. On vendrait une architecture philologique et on livrerait une liste plate.

**Les couleurs deviennent des tags libres**, préfixés par leur origine. Leur sens est
propre à chaque utilisateur, ce qui interdit la facette, laquelle suppose un vocabulaire
partagé. Et MOD-2 offre déjà le geste qui manque : promouvoir un tag libre dans le
thésaurus en conservant ses affectations. Le mécanisme existe, il suffit de s'en servir.

## Mesure du 18 septembre 2026

Première bibliothèque réelle lue : 5954 items, **zéro annotation** — déclaré par l'API,
pas déduit. Et 2981 des 3130 pièces jointes sont des captures HTML, qu'on n'annote pas,
contre 141 PDF.

La phrase d'ouverture de ce chantier était écrite comme un constat. C'en était une, sur
une bibliothèque au moins. Elle reste plausible pour un lecteur de PDF ; elle n'est plus
une donnée acquise.

Conséquence pratique, indépendante de ce que font les autres utilisateurs : **ce chantier
ne peut pas être éprouvé par celui qui l'écrit.** Le construire maintenant, c'est le
construire à l'aveugle et le faire valider par personne. Cinq passages annotés à la main
suffiraient à lever les deux inconnues d'un coup — le mapping des champs, qui n'est
toujours pas confirmé, et de quoi manger ce qu'on cuisine.

Voir `docs/2026-09-18-premiere-bibliotheque.md`.

## Mesure du 18 septembre 2026, sur six annotations réelles

**Le mapping est confirmé** : les champs sont nommés comme cette fiche le supposait.

**Mais une case de cette fiche était fausse.** Elle disait : « une bibliothèque de test
contenant N annotations produit N versions de texte ». Sur six annotations réelles — deux
surlignages, deux soulignements, une note, un texte —, **quatre seulement portent un
`annotationText`**. Les deux autres n'ont qu'un commentaire.

Et c'est heureux qu'elles n'en portent pas : dans une annotation de type « note » ou
« texte », le contenu est de la main du LECTEUR, pas de celle de l'auteur. En faire un
`text_raw` mettrait les mots de l'utilisateur dans la bouche du texte cité — ce que
l'invariant 1 interdit dans son esprit même. La règle « le commentaire va dans la note et
jamais dans le texte » était juste ; il fallait seulement en tirer que toutes les
annotations ne deviennent pas des citations.

**Deux champs à exploiter, que le cadrage ignorait.** `annotationPosition` porte la page et
les coordonnées dans la page : c'est la matière première de la lecture de la marge, donc de
MOD-3. `annotationSortIndex` donne l'ordre de lecture dans le document, déjà calculé par
Zotero.

**Et le libellé de page est présent sur 100 % des annotations** — ce que cette fiche
rattache existe donc toujours, au moins sur un PDF.

## La forme du geste dit de qui sont les mots

Première version de la règle : une annotation devient une citation si elle porte un
`annotationText`. Corrigée le jour même, sur une objection — chaque forme a sa
spécificité, et la forme n'est pas du bruit.

L'objection portait juste, et plus loin qu'elle ne le disait. Deux questions étaient
confondues :

| | |
|---|---|
| Y a-t-il de la matière à citer ? | le texte y répond |
| **De qui sont ces mots ?** | **seule la forme y répond** |

Surligner et souligner prennent les mots de l'auteur. Poser une note, écrire sur la page,
tracer un trait posent ceux du lecteur. Se fier au champ marchait par *corrélation* —
aujourd'hui le champ suit le geste — et une corrélation n'est pas une règle, surtout sur la
seule chose qu'une base de citations ne doit jamais confondre.

**Une forme inconnue ne se décide plus seule.** L'importer d'office risquerait d'attribuer
à l'auteur les mots de son lecteur ; la jeter perdrait des citations en silence. Elle se
range dans « à confirmer », et un import doit pouvoir annoncer sa répartition avant
d'écrire quoi que ce soit. C'est un état, pas un défaut.

**Et ce que Zotero dit d'une annotation était consommé puis jeté.** Une table le garde
désormais, sur le modèle du cache d'items : on conserve son observation sans prétendre
qu'elle est nôtre. La forme, parce qu'une règle irréparable ne se corrige plus ; la
couleur, qui deviendra un tag quand MOD-2 existera et dont la perte obligerait à tout
réimporter ; la position, matière première de la lecture de la marge ; l'ordre de lecture,
que Zotero calcule déjà et qu'il serait absurde de recalculer.

Le surlignage et le soulignement restent distincts sans changer de statut : deux gestes,
une même provenance. La nuance se garde, elle ne décide de rien ici, et elle deviendra une
facette ou un tag quand il y en aura.

## L'interprétation, séparée du reste

Décidée dans un module sans base ni réseau. Ce n'est pas une préférence
d'architecture : une règle qui ne s'éprouve qu'en branchant Zotero et une base n'est pas
discutable, et c'est précisément celle-ci qu'il fallait pouvoir discuter — elle décide de
ce qui devient, ou non, le texte d'un auteur.

Deux choix qui valent d'être notés.

**L'interprétation d'un commentaire ne porte aucun champ « texte », pas même vide.** Une
règle qu'on peut enfreindre par inattention n'en est pas une ; ici la forme du résultat
l'interdit.

**C'est le texte qui décide, et non la forme.** Un type d'annotation que Zotero ajouterait
demain, mais qui porte un passage de la source, reste exploitable ; un surlignage vide ne
produit rien. Se fier à la liste des formes connues fermerait une porte que rien n'oblige à
fermer — et les six annotations réelles en montraient déjà quatre types là où le cadrage
n'en nommait qu'un.

## L'import, et ce qu'il refuse de faire

**Il n'écrit pas par défaut.** Il annonce sa répartition et s'arrête ; `--ecrire` est un
geste séparé. Un import qui écrit avant d'avoir dit ce qu'il fait ne se relit pas — et
celui-ci porte sur des mots dont il faut savoir de qui ils sont.

**Deux sauts jusqu'à la source**, dont aucun n'est garanti : l'annotation pend de la pièce
jointe, la pièce jointe pend de la notice. Un PDF déposé seul donne une citation sans
source. C'est un état que le modèle prévoit depuis MOD-1, pas une erreur : elle
s'enregistre et reste retrouvable.

**L'idempotence tient à la clé de l'annotation**, jamais à une reconnaissance de texte.
Réimporter met à jour sans dupliquer ni le passage ni la notice.

**Sur la mémoire** : un index de filiation pour tous les items, deux chaînes par ligne,
mais aucun contenu de notice conservé. Celles dont on a besoin se redemandent une à une, et
elles sont aussi peu nombreuses que les ouvrages annotés — le coût suit ce qu'on annote,
pas ce qu'on possède.

**Ce qui reste.** Les couleurs sont devenues des tags le 19 septembre, MOD-2 une fois
posé — et la couleur ayant été conservée depuis le début, aucune réimportation n'a été
nécessaire, ce qui était l'objet de la garder. Reste l'orphelinat d'un item supprimé côté Zotero demande de savoir ce qui a
disparu, donc une comparaison que ce chantier ne fait pas encore.

## Le bon résultat pour la mauvaise raison

`"toString" in { … }` rend **vrai** : l'opérateur `in` parcourt la chaîne de prototypes. La
garde qui reconnaît une forme d'annotation laissait donc passer « toString »,
« constructor », « hasOwnProperty » — et la table rendait la FONCTION correspondante, là où
le type promet « auteur », « lecteur » ou « inconnue ». Le `?? "inconnue"` juste en dessous
ne s'est jamais déclenché : une fonction n'est pas nulle.

**L'interprétation retombait quand même sur « à confirmer ».** C'est ce qu'il faut voir. Une
fonction n'étant égale à aucune des deux chaînes comparées, les deux branches se dérobaient
et la troisième prenait le relais. Le bon résultat, par un chemin que personne n'avait
prévu.

Un accident n'est pas une garantie, et celui-ci a une date de péremption : « à confirmer »
est un état que ce chantier prévoit de trancher, donc d'écrire. C'est une fonction qui
partirait alors dans une colonne sous CHECK.

Ce module décide **de qui sont les mots** — la seule chose que l'invariant 1 interdit de
confondre. Une table de correspondance qui rend autre chose que ce qu'elle annonce n'y a pas
sa place, même quand la suite le rattrape. `Object.create(null)` n'a aucune clé héritée ; le
motif n'existait qu'ici, vérifié sur tout le dépôt.
