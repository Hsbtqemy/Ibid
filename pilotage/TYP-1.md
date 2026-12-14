---
chantier: TYP-1
statut: interrompu
---

# TYP-1 — normalisation à l'entrée

**Arrêté sur** — règle de pliage, collation, calcul des clés, et une relecture qui a fermé
trois sous-correspondances silencieuses, commit `4f9ec20` ; puis la césure, qui rendait
introuvable par ses propres mots toute citation tirée d'un PDF ; puis la comparaison des
étiquettes de langue, réunie en un seul endroit, commit `0823816` ; puis les caractères
sans largeur, qui cachaient le mot qui les portait, et les citations qu'aucun mot ne
retrouve, et l'étiquette de langue mal formée qui faisait tomber la liste, commit
`a941d7c`, 19 septembre ; puis `hbo`, l'hébreu du projet, qui s'écrivait de gauche à
droite parce que la liste des écritures droite-à-gauche ne portait que de l'ISO 639-1,
commit `d712d25`, 20 septembre ; puis la barre de fraction, qui rendait « ½ »
introuvable par « 1/2 », commit `58cbf58` — et qui a fait servir le numéro de règle pour
la première fois ; puis la ponctuation, qui rendait muettes quatre façons normales de
chercher sur cinq, commit `7998c1f`, 21 septembre. Puis l'étiquette de
langue contrôlée pour ce qu'elle décide, commit `e5a6197`, 22 septembre. Puis, le
13 décembre, l'arbitrage des accents tranché et bâti, commit `8adeaf0` : le repli reste
le défaut, la forme exacte se choisit (`chercher --accents`, case « accents exacts » de
l'écran). Ne reste que le périmètre linguistique.

## Reste

### Ce que la passe adverse a ajouté
- [x] L'étiquette de langue se compare à un seul endroit, et non à six

### Arbitrages
- [x] Trancher si la clé de recherche est une colonne stockée ou un index calculé
- [x] Trancher si le repli des accents grecs est systématique ou optionnel à la requête —
      tranché le 13 décembre : repli par défaut, forme exacte au choix, calculée à la
      requête sur `text_raw` et jamais stockée
- [ ] Trancher le périmètre linguistique : l'hébreu reste-t-il un cas porteur, ou l'effort se concentre-t-il sur les écritures européennes

### L'étiquette de langue
- [x] Deux écritures d'une même étiquette désignent la même langue — `fr-CA` vaut `fr`
- [x] Ce qui n'est pas une étiquette est REFUSÉ : « Grec ancien », « fr_FR », le vide
- [x] La forme seule est contrôlée, jamais la langue : `hbo`, `xcl`, `akk`, `sux` passent
- [x] Ce qu'ICU ignore rend un AVIS, une fois par base — jamais un refus
- [x] Les trois portes le tiennent : saisie, versionnement, couture ; et une langue VIDÉE
      à l'écran ne devient plus « fr » en silence

### Unicode
- [x] Un mot grec saisi en caractères combinants et le même en précomposés produisent la même clé de recherche
- [x] Sigma médian et sigma final se replient sur la même clé
- [x] Une requête sans accents remonte la forme polytonique correspondante
- [x] Une requête sur « oeuvre » remonte « œuvre », et l'inverse
- [x] Une requête en hébreu non ponctué remonte la forme ponctuée
- [x] Les cinq finales hébraïques se replient sur leur forme médiane
- [x] L'hébreu biblique s'écrit de droite à gauche — il a son propre code, et ce n'est pas celui de l'hébreu moderne
- [x] Les deux codes d'une même langue ne se contredisent pas sur le sens d'écriture
- [x] Chaque langue du jeu d'essai a un sens d'écriture décidé, et l'ajout d'une langue le redemande
- [x] La clé porte le numéro de la règle qui l'a produite, et un changement de règle rend les lignes périmées repérables
- [x] Un caractère sans largeur ne cache plus le mot qui le porte
- [x] Une citation recopiée depuis notre propre rendu se retrouve dans notre propre base
- [x] Une citation qu'aucun mot ne peut retrouver se signale, à la saisie comme au comptage
- [x] Une étiquette de langue mal formée ne fait pas tomber la liste, et se signale à qui l'a tapée
- [x] Une fraction typographique se retrouve par sa forme tapée à la barre ordinaire

- [x] Deux mots que le texte sépare d'une ponctuation se retrouvent côte à côte
- [x] Le tiret reste EXCLU de cette règle : « porte parole » ne rejoint pas « porte-parole »
- [x] Une requête faite de la seule ponctuation dit qu'elle ne cherche rien, et non qu'il n'y a rien

### Fidélité
- [x] `text_raw` est identique octet pour octet avant enregistrement et après relecture
- [x] Une chaîne contenant U+202F traverse l'enregistrement et la relecture sans substitution
- [x] Aucune règle typographique ne s'applique à l'entrée

### Tri
- [x] Un tri alphabétique place « å » après « z » en suédois, là où la clé de pliage les rapproche
- [x] Aucun code ne se sert de la clé de pliage pour ordonner, ni de la clé de collation pour rapprocher

### Césure
- [x] Un mot coupé en fin de ligne est recollé et l'opération est enregistrée comme réversible
- [x] « porte-parole » coupé après son trait d'union conserve son trait d'union
- [x] Une liste de résultats amputée par des clés périmées s'annonce comme incomplète

## Contexte

Trois couches à ne jamais confondre : `text_raw` fidèle à la source et jamais modifié,
une clé normalisée pour la recherche, et le rendu qui applique les règles au moment de
sortir — jamais au moment d'entrer.

Le risque silencieux est la recherche en grec polytonique : sans normalisation NFC
systématique, le même mot encodé de deux façons produit deux clés et la recherche
échoue sans rien signaler. L'utilisateur croit alors que le mot n'est pas dans sa base.
C'est le pire type de défaut, et c'est pour ça que ce chantier passe avant tout import.

## Décisions du cadrage

**Colonne ordinaire, écrite par l'application.** Trois raisons convergentes. Le pliage du
grec ne peut pas être délégué au tokenizer : `remove_diacritics=2` retire bien esprits,
accents et iota souscrits, mais le sigma final n'est pas un diacritique — c'est une lettre,
et cette fiche exige que ς et σ se replient ensemble. Une colonne *générée* appelant une
fonction maison rendrait le schéma illisible par tout outil qui ne l'a pas enregistrée, et
ferait échouer le rechargement demandé par MOD-1. Et la règle, une fois à nous, devient un
objet du domaine : versionnée, testée, identique partout.

**La règle porte un numéro de version.** Sans lui, améliorer le pliage oblige à réindexer
en aveugle, faute de savoir quelles lignes sont périmées.

**La règle ne s'hérite d'aucune bibliothèque standard.** JavaScript n'a pas d'équivalent de
`casefold` : `"ς".toLowerCase()` reste `"ς"`. Ce qui semblait une perte au moment de
choisir le runtime est la confirmation que la règle devait s'écrire — dans n'importe quel
langage.

**Le pliage peut sur-rapprocher, jamais sous-rapprocher.** Une correspondance en trop se
voit et s'écarte ; une correspondance manquante se cache, et l'utilisateur croit que le mot
n'est pas dans sa base. C'est le pire défaut possible, et c'est le critère qui arbitre
chaque cas douteux.

**Limite assumée.** Décomposition en compatibilité, retrait des marques combinantes et
pliage de casse donnent d'un coup le grec polytonique, les ligatures d'OCR et — bénéfice
inattendu — l'hébreu ponctué cherché par une requête non ponctuée, puisque les niqqud sont
des marques combinantes. *(« œuvre » ↔ « oeuvre » figurait ici : c'était faux, voir la
mesure ci-dessous.)* Mais c'est agressif : le turc y perd la
distinction du i pointé, et les langues où le rond en chef est une lettre à part entière y
voient « å » et « a » se rejoindre. Sans conséquence pour le grec, le latin, le français et
l'hébreu, et toujours du côté du bruit plutôt que du silence.

**Deux clés, jamais confondues.** Le pliage rapproche, la collation ordonne. Le tri
respecte l'orthographe — « å » après « z » en suédois, « ñ » après « n » en espagnol — et
passe par une collation localisée, que `Intl.Collator` fournit en standard. Si un seul
artefact servait aux deux, la limite ci-dessus serait indéfendable ; séparés, elle est
bornée.

## Mesure du 16 septembre 2026

Le tokenizer ne peut pas tenir ce chantier, et ce n'est plus un raisonnement : c'est
mesuré. Sur SQLite 3.51.2, avec `unicode61 remove_diacritics 2`, une table FTS5 chargée
puis interrogée donne —

| ce qui est stocké | replié sur la requête nue |
|---|---|
| latin précomposé (`élève`) | oui |
| latin décomposé (`e` + accent) | oui |
| grec polytonique (`ἀλήθεια`), précomposé **ou** décomposé | **non** |
| iota souscrit (`ᾳ`) | **non** |
| sigma final (`κόσμος`) | **non** |
| hébreu ponctué | **non** |

L'argument du cadrage était trop prudent : il portait sur le sigma final, au motif qu'il
est une lettre et non un diacritique. En réalité le grec passe entièrement à travers —
accents, esprits et iota souscrit compris —, et l'hébreu ponctué aussi. Le repli latin
fonctionne, ce qui rend le défaut d'autant plus traître : la recherche marche sur le
français, donc rien ne signale qu'elle ne marche pas sur le grec.

C'est exactement le mode d'échec que ce chantier existe pour éliminer, et il serait arrivé
tout seul en faisant confiance au tokenizer.

La clé calculée par nos soins — décomposition en compatibilité, retrait des marques
combinantes, pliage de casse, sigma final — traite les six lignes. L'hébreu ponctué
retrouvé par une requête non ponctuée en est un bénéfice, les niqqud étant des marques
combinantes.

## Ce que la mesure a corrigé, et ce qu'elle a ajouté

**« œ » ne se décompose pas.** Ni « æ ». Unicode les tient pour des lettres et non pour des
ligatures de compatibilité — seules les ligatures de présentation, « ﬁ » et ses sœurs, se
défont toutes seules. La case « oeuvre remonte œuvre » ne tombait donc pas avec la
normalisation, contrairement à ce que cette fiche affirmait : il lui fallait une entrée
explicite dans la règle. L'affirmation avait été écrite de mémoire, puis relue, puis
confirmée — sans jamais être exécutée.

**Cinq entrées que personne n'avait listées : les finales hébraïques.** כ ם ן ף ץ sont au
mot hébreu ce que le sigma final est au mot grec — une lettre qui change de forme en fin de
mot, qu'aucune normalisation ne touche. Sans elles, une requête en hébreu rate un mot sur
deux. Elles se déduisaient pourtant du raisonnement déjà tenu sur le sigma.

**Le turc et le suédois passent du silence au bruit.** Replier le i sans point et le rond
en chef leur fait perdre une distinction de lettres ; ne pas les replier ferait manquer des
résultats. Entre sur-rapprocher et sous-rapprocher, la règle du chantier tranche, et ces
deux cas sont donc du bruit assumé plutôt que des trous.

## La collation ne descend pas dans la base

SQLite ne sait pas appeler ICU, et le runtime n'expose pas l'enregistrement d'une collation
personnalisée. L'ordre alphabétique se fait donc dans le noyau, après lecture, ou
approximativement par les colonnes `sort_*`. L'ordre d'un locus, lui, n'en dépend pas :
c'est exactement pourquoi sa clé de tri est une chaîne dont l'ordre binaire est le bon.

Ça ne retire rien à l'argument qui avait fait pencher le choix de runtime — ICU vivrait
dans l'application quel que soit le langage — mais il fallait savoir où il vit.

## La clé dérivée a quitté la version

Elle est maintenant dans une table à elle. La raison n'est pas l'esthétique : sur la
version, chaque recalcul aurait touché `updated_at`, et une simple amélioration de la règle
aurait marqué toute la base comme modifiée, forçant la resynchronisation de textes qui
n'ont pas bougé d'un octet. Une donnée dérivée se recalcule, ne se synchronise pas, et sa
perte ne perd rien.

## Relecture du 18 septembre 2026

Trois façons de rendre moins que ce qui existe sans le dire — dans le chantier dont c'est
précisément la raison d'être. Aucune ne levait d'erreur.

**Corriger un texte laissait sa clé sur l'ancienne version.** Le compte des périmées
restait à zéro, et le mot nouveau devenait introuvable. C'était le pire des trois, parce
qu'il se déclenche sur le geste le plus banal qui soit : rectifier une coquille dans une
citation qu'on vient de coller. Un déclencheur efface la clé dès que le texte change.

**Les jokers de LIKE vivaient dans la requête.** « % » rendait la base entière, « a_b »
attrapait « axb ». Échappés — et une requête vide rend maintenant le vide, puisqu'elle ne
veut rien dire plutôt que de vouloir dire « tout ».

**Chercher contre un index en retard servait un résultat partiel.** C'est refusé, avec le
remède nommé dans le message d'erreur.

Une leçon d'outillage, payée sur une sonde mal appelée : une migration déjà jouée n'est pas
rejouée, donc retoucher son fichier ne change rien à une base existante. C'est sans
conséquence tant qu'aucune base n'existe — ce qui justifie les retouches à `001` pendant le
cadrage — et ça cesse de l'être au premier utilisateur. Noté dans l'applicateur, où on le
lira.

## Ce qui n'a pas de largeur ne se voit pas, le 19 septembre 2026

La règle traitait déjà la famille : le trait conditionnel est retiré avec les autres tirets,
les marques combinantes sautent, les espaces insécables deviennent des espaces. **Les
caractères de formatage, eux, passaient intacts.** Ni la normalisation, ni `\p{M}`, ni `\s`
ne les touchent — ce ne sont ni des marques ni des espaces.

Un mot qui en porte un au milieu ne se retrouvait donc pas. Et le défaut se trouvait à
l'endroit le plus difficile à voir de tout le projet : **on ne voit pas ce qui n'a pas de
largeur.** Le texte paraît juste à l'écran, juste dans un rendu, juste dans un collage — et
la recherche rend zéro résultat sans que rien n'explique pourquoi. C'est exactement la
sous-correspondance silencieuse que ce chantier existe pour interdire, sous sa forme la plus
pure.

Les chemins d'arrivée sont ceux qu'on emprunte tous les jours : l'indicateur d'ordre des
octets ouvre un texte collé depuis un éditeur ; l'extraction d'un PDF et la copie depuis une
page web sèment des espaces nulles aux coupures de ligne.

**Et un cas que la lecture n'a pas trouvé — c'est l'essai qui l'a trouvé.** Les isolants
directionnels U+2066–2069 sont posés par NOTRE PROPRE rendu, par `isoler()`, pour qu'une
citation hébraïque garde sa ponctuation du bon côté. Une citation recopiée depuis notre
sortie les rapporte donc avec elle — et redevient introuvable dans notre propre base. Mon
premier jet de la garde couvrait U+2060 à U+2064 puis reprenait à U+206A : il sautait
précisément les quatre caractères que nous écrivons nous-mêmes. C'est l'essai qui a rendu
`false` là où j'attendais `true`.

**Ce que ça coûte est écrit avec le reste.** Le persan et l'arabe emploient le liant nul
pour séparer deux mots que l'absence de liant collerait ; la clé les rejoint désormais. Du
bruit, jamais du silence — le même arbitrage que pour le i turc et le rond en chef suédois.
U+2028 et U+2029 sont exclus de la garde : ce sont des séparateurs de ligne, `\s` les prend
déjà, et les retirer collerait deux mots que la mise en page séparait.

**L'ordre des opérations compte, et il a changé.** Le retrait passe en premier, avant le
recollage des césures : `\s` ne voyant pas l'espace nulle, une espace nulle glissée entre le
tiret et le saut de ligne aurait fait échouer le recollage — un second défaut caché derrière
le premier.

La règle passe en version 3, comme le fichier l'exige de lui-même. Les clés existantes
deviennent périmées, l'écran l'annonce déjà, et `npm run indexer` les recalcule : la
machinerie prévue pour ce jour-là fonctionne, et c'est la première fois qu'elle sert.

## La clé vide, cachée derrière la clé périmée

La passe suivante est allée voir `indexer`, parce que la montée en version 3 venait de le
rendre critique pour toute base existante. Le module tient : il est rejouable, interrompable,
par lots, et sa boucle se termine parce qu'une ligne écrite cesse d'être périmée.

**Le défaut était le voisin de celui de la veille, et il se cachait derrière lui.** Une clé
PÉRIMÉE est signalée partout — c'est l'invariant 7, et la machinerie est bonne. Une clé VIDE
ne l'était nulle part.

Elle est à jour ; elle est simplement vide, parce que le texte ne contient que des signes que
la règle de pliage retire : un cadratin, une suite de tirets, une ligne de caractères sans
largeur. Un surlignage de Zotero qui n'attrape qu'un ornement, un clipping qui ne garde qu'un
séparateur.

La citation existe, elle s'affiche, elle se cite, elle se range dans une collection — et
**aucune recherche par les mots ne la remontera jamais.** Rien ne le disait, et rien ne
pouvait le dire : `avertirIndex` parle de ce qui est périmé, or ici rien ne l'est. Le compte
est à zéro, l'écran est muet, et la citation est perdue parmi les autres.

**On ne refuse pas.** L'invariant 1 dit que `text_raw` est ce que la source portait, et un
surlignage d'un seul tiret est un geste réel, maladroit mais réel : le perdre serait pire que
le garder muet. Ce qui manquait n'est pas un refus, c'est que ça se sache.

**Trois endroits, et le premier est le plus utile.** À la saisie et à la correction, au moment
où l'auteur a encore le texte sous les yeux et peut le recouper — et recouper est précisément
le geste qui rend muet, puisqu'il coupe parfois trop court. Puis au comptage, par `indexer`
comme par la couture, l'écran devant le porter aussi visiblement que la console.

**Deux phrases et non une.** Une clé périmée se répare par une commande ; une clé vide ne se
répare qu'en recoupant le texte. Les confondre ferait croire qu'un `npm run indexer` suffit,
et la citation resterait introuvable après l'avoir lancé.

## La collation était juste, son entrée ne l'était pas

Troisième fois de suite que la passe trouve la même forme : le module tient, c'est ce qui y
entre qui manque de garde.

La collation ordonne correctement — le suédois place « å » après « z », le français le range
avec « a », et c'est toute la raison d'être de ce module séparé du pliage. Mais
`Intl.Collator` **lève** sur une étiquette mal formée : « français », « fr_FR », et la chaîne
vide.

Or l'étiquette n'est pas une donnée du domaine. C'est une préférence d'affichage, qui arrive
par une option de ligne de commande ou par un paramètre d'URL. L'exception traversait donc la
couture, qui ne traite que ses refus nommés :

    /api/concepts?langue=     →  erreur non traitée, sans liste et sans explication

**Un paramètre vide suffisait**, ce qui est la frappe la plus banale qui soit :
`p.get()` rend la chaîne vide, qui n'est pas `null`, donc le `?? "fr"` ne s'appliquait pas.

**Le comparateur retombe maintenant sur l'ordre par défaut de la machine.** Ce n'est pas la
tolérance silencieuse que ce dépôt refuse ailleurs, et la distinction vaut d'être écrite : là
où une donnée fausse se tait et fausse un RÉSULTAT, ici le résultat est complet et seul son
ORDRE change. Un ordre inattendu se voit ; une liste absente n'apprend rien.

**Mais celui qui a tapé l'étiquette se le fait dire.** `classer --langue français` signale la
faute là où elle peut se corriger. Le tri se tait parce qu'il affiche, la ligne de commande
parle parce que quelqu'un vient d'écrire — taire les deux laisserait croire que le tri est
celui qu'on demandait.

Une étiquette inconnue mais bien formée, « zz », n'a jamais posé ce problème : `Intl`
l'accepte et retombe tout seul.

## Ce que la passe a vérifié sans rien trouver

Deux zones tiennent, et le noter évite d'y revenir. **Le thésaurus refuse les cycles** — le
court par un contrôle d'identité, le long en vérifiant que le futur parent ne descend pas du
nœud —, et il refuse de supprimer un nœud dont d'autres pendent. **Une recherche sauvegardée
dont le tag a été supprimé s'annonce amputée à chaque rejeu**, exactement comme la migration
011 le promettait : « la vérification se fait à l'exécution, et c'est le seul moment où elle
est juste ». La promesse était tenue.


## `hbo`, ou la langue qui existait en deux exemplaires

L'hébreu biblique a son propre code — `hbo` —, et ce n'est pas celui de l'hébreu moderne.
La liste des écritures droite-à-gauche ne le portait pas : elle était écrite en ISO 639-1
pour les langues qui en ont un, et une langue ancienne n'en a pas.

**Ce n'est pas un code oublié, c'est LE code de ce projet.** `hbo` est ce que l'aide de
`citer` donne en exemple, ce que l'aide de `chercher` répète, et ce que porte le psaume du
jeu d'essai — la donnée de référence, celle dont INF-1 écrit que « ce qu'elle montre
s'apprend ». Le psaume s'affichait donc à l'envers sur les trois écrans, et se collait dans
un paragraphe français sans isolant bidi, c'est-à-dire avec sa ponctuation finale de l'autre
côté : le « défaut rageant » contre lequel tout ce module a été écrit, dans le seul cas que
le dépôt montre en exemple.

**Aucun essai ne le voyait, et c'est ça qu'il faut retenir.** Les quatre essais du sens
d'écriture disent tous `he`. La règle était éprouvée sur une étiquette que ce projet n'écrit
nulle part. C'est la divergence habituelle de cette semaine sous un habit nouveau : ce n'est
pas la règle qui existait en deux exemplaires, **c'est la langue** — écrite d'un côté dans
les essais, de l'autre dans la donnée et dans l'aide, sans que rien ne les compare.

**Deux gardes plutôt qu'une ligne.** Les deux codes d'une même langue doivent s'accorder —
un désaccord entre `he` et `heb` est un texte à l'envers qui ne se signale pas. Et chaque
langue du jeu d'essai doit avoir un sens d'écriture décidé ici : ajouter une langue à la
donnée de référence sans dire de quel côté elle s'écrit fait tomber la suite, au lieu de
laisser passer.

**La liste penche vers le trop, exprès.** Un code en trop ne coûte rien ; un code absent
rend un texte à l'envers que personne ne signale. D'où les langues anciennes qui n'ont que
du 639-3 — hébreu samaritain, araméen judéo-palestinien et judéo-babylonien, pehlevi,
judéo-arabe, judéo-persan, phénicien, punique — et les modernes dont le 639-1 était déjà là
sans son équivalent long.

## Ce que Zotero 10 dit de ce chantier, le 20 septembre 2026

Zotero 10 annonce la recherche insensible aux accents dans toute l'application, avec deux
exemples : « cafe » trouve « café », « h2o » trouve « H₂O ». Les deux passent déjà dans
notre clé — vérifié. Sur le latin, nous sommes à parité et non en avance, et il faut le
dire ainsi.

Reste ce que leur annonce ne dit pas. La page développeurs montre comment ils s'y prennent :
des **colonnes miroir normalisées** ajoutées à plusieurs tables, `nameNormalized` sur les
tags. C'est notre architecture, et c'est la confirmation la plus utile qu'on pouvait
recevoir : ils ont FTS5, ils s'en servent pour le plein texte, et ils ne s'en servent pas
pour le repli des accents. Le tokenizer ne tient pas ce travail chez eux non plus.

Mais une normalisation maison peut faire ce que le tokenizer ne fait pas. La mesure du 16
septembre ne porte que sur `unicode61 remove_diacritics 2` : elle ne dit rien de leur
fonction. Le sol de ce chantier — le grec polytonique, l'iota souscrit, le sigma final,
l'hébreu ponctué — cesse donc d'être acquis et redevient une question à poser à Zotero 10
lui-même. L'épreuve est celle de la mesure : un titre en grec polytonique et un en hébreu
ponctué dans une bibliothèque, cherchés sans accents et sans points-voyelles. Elle ne peut
pas se faire d'ici.

Un défaut trouvé en vérifiant : `½` se repliait en `1⁄2` avec la barre de fraction U+2044,
et la requête tapée `1/2`, à la barre ordinaire, ne le retrouvait pas. NFKD décompose la
fraction mais garde son séparateur, qui n'est pas celui du clavier. Silence, pas erreur —
la famille habituelle.

**Réglé en version 4**, par une ligne : U+2044 et U+2215 se replient sur `/`. La famille
entière suit — ¼ ½ ¾ ⅓ ⅔ ⅛ —, puisque c'est NFKD qui produit le séparateur. La barre,
elle, RESTE là où les tirets se retirent : la supprimer ferait de « 1/2 » le nombre douze,
et sur-rapprocher n'autorise pas ça.

**La ponctuation, version 5.** « Chante, déesse » ne retrouvait pas « Chante, déesse, la
colère ». Mesuré sur cinq façons normales de chercher une citation à moitié retenue,
quatre étaient MUETTES. Le remède est du côté permis par la règle de ce chantier : la
ponctuation devient une espace, donc on sur-rapproche. Les tirets restent à part — eux se
retirent tout à fait, et les mêler rapprocherait « porte parole » de « porte-parole », que
la note de fin de fichier écarte depuis la version 1.

Deux leçons contre soi, en le faisant. U+2044 FRACTION SLASH n'est pas de la ponctuation
pour Unicode mais un symbole mathématique : on a cru le repli des fractions rendu inutile,
on l'a retiré pour vérifier, et la fraction a cessé de se retrouver. **Raisonner sur une
catégorie Unicode de mémoire ne vaut rien.** Et deux essais épinglaient la FORME de la
clé : ils ont suivi la règle, tandis que celui de la fraction a été réécrit pour éprouver
la propriété — se retrouver — puisque c'est elle qui doit tenir.

**Et le numéro de règle a servi pour la première fois.** La clé change, donc toute base
écrite sous la règle 3 porte des lignes périmées. Éprouvé : une base ancienne annonce
d'elle-même « 6 citations ont une clé périmée et n'apparaissent dans AUCUN résultat. Cette
liste est donc incomplète », avec la commande pour la compléter. C'est l'invariant 7 tenu
par le mécanisme prévu, et non par la vigilance de celui qui cherche.


## L'étiquette de langue, le 22 septembre

Trouvé en sondant la couture, qui venait de rater trois règles gagnées par la ligne de
commande. N'importe quelle chaîne entrait comme langue, et la mesure est plus parlante que
l'argument : `citer --langue "Grec ancien"` entrait, et la base portait six langues dont
« francais », « Grec ancien » et « zzz », toutes rendues de gauche à droite.

**Trois conséquences, aucune immédiate.** La facette se dédouble — « fr » et « francais »
sont deux langues, donc une recherche restreinte à `fr` rend MOINS que ce qu'on demande,
en silence, ce que l'invariant 7 interdit. Le sens d'écriture se décide là-dessus : un
hébreu entré « hébreu » au lieu de `hbo` se rend de gauche à droite, et le document est
faux. La collation aussi.

**La décision qui compte : un refus sur la FORME, un avis sur le reste, et jamais de
liste.** Une liste fermée de langues serait une faute contre ce projet — les humanités
citent l'akkadien, le copte, le vieux-norrois. Trente étiquettes du domaine ont été
mesurées AVANT d'écrire une ligne, et c'est la mesure qui a tranché : le contrôle de forme
accepte tout le domaine, et ICU connaît presque tout — sauf `hbo`, l'hébreu biblique, et
`xcl`, l'arménien classique. Deux langues réelles du public visé. Refuser sur la
méconnaissance d'ICU leur aurait fermé la porte ; c'est donc un avis.

**Et l'avis ne se dit qu'une fois par base.** Un corpus d'hébreu en aurait reçu un par
citation, pour répéter la même chose de `hbo`. Un avis qu'on lit à chaque fois est un avis
qu'on apprend à ne plus lire, et il couvre alors la fois où il aurait servi.

**Ce que ça dit de `memeLangue`.** Cette fonction a été écrite contre le même écart, par
l'autre bout : elle réunit deux écritures d'une même étiquette, pour qu'une recherche « en
français » rende le même ensemble que la facette « français ». Elle ne pouvait rien contre
une étiquette qui n'en est pas une — et l'en-tête de son fichier disait déjà que « cet
écart-là ne se voit pas ».

**Une faute de méthode, notée pour ne pas la refaire.** Le premier jet de ce contrôle a
été écrit dans un fichier neuf `typo/langue.ts` — qui existait déjà, et que l'écriture a
écrasé. Récupéré par `git checkout` sans perte, et le contrôle est finalement allé
exactement là où il devait, à côté de `memeLangue`. La leçon est celle du dépôt, appliquée
à soi : regarder ce qu'on écrase avant d'écrire.
