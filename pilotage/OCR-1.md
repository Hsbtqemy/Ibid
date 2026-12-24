---
chantier: OCR-1
statut: interrompu
---

# OCR-1 — océriser une page qu'on ne peut pas emporter

**Arrêté sur** — les deux moteurs sont branchés (`83ee876`), et ont tourné sur un
Mac. Repris le 24 décembre, langues vivantes d'abord : voir « Les moteurs livrés ».

**Avant cela** — tout ce qui se fait sans moteur réel. Commits `4ed040f` (le contrat et
l'atelier), `b4f0e8a` (la marque), `584120d` (sa visibilité), `a63af33` (le geste d'un
seul tenant), `5f55a6e` et `5a0012c` (huit défauts d'une passe adverse), `ecc2c64` (la
reprise d'un lot), `c2de1a6` et `ad2280e` (l'éditeur sous Windows, trouvé par
l'intégration continue), `df46a54` (le geste à l'écran, sans éditeur — le détail est
dans IHM-1), `b61ec1c` (la page entière repassée par la seconde forme). `oceriser` lit la page, affiche le texte numéroté, ouvre le passage
dans `$EDITOR` si on le demande, et enregistre ce qu'on y a laissé — marqué « à vérifier ».
Une page qui tue le moteur ne perd plus les autres. Ne restent que la dette nommée sur
`text_version.origin` et les quatre mesures, qui demandent des moteurs et des pages
réelles.

## Reste

### Arbitrages
- [x] Trancher la forme exacte du contrat : ce qui part, ce qui revient, sous quelle forme
- [x] Trancher où vit l'image le temps du geste, et qui la retire si le geste échoue
- [x] Trancher ce qu'on fait des citations d'un moteur reconnu fautif, puisqu'on ne peut plus les refaire
- [x] Trancher comment se lève la marque « à vérifier », et par quel geste
- [x] Trancher ce qu'on fait d'une page dont le moteur rend une confiance basse
- [x] Trancher si un exécutant distant est proposé, et sous quelles conditions

### Le contrat
- [x] Le noyau n'appelle aucun moteur en propre : il décrit ce qu'il attend et invoque
- [x] Un exécutant absent se dit, et nomme la manœuvre à faire — jamais une trace d'exception
- [x] Le moteur qui a océrisé est enregistré avec sa version, à côté du texte qu'il a rendu
- [x] La langue attendue est transmise, parce qu'aucun moteur ne devine le grec polytonique
- [x] Un traitement par lots reprend là où il s'est arrêté
- [ ] `text_version.origin` connaît « ocr » — le jour où la table se reconstruit
- [x] Le noyau reste le seul écrivain : l'exécutant rend un fichier, il n'écrit pas en base

### Ce qui en revient
- [x] Un texte océrisé entre comme `text_raw`, marqué à vérifier
- [x] La marque se voit partout où le texte s'affiche, se cherche et se rend
- [x] Un texte non vérifié ne se colle pas dans un travail sans que la marque soit dite
- [x] La relecture lève la marque, et c'est le geste de `corriger` qui sert
- [x] Une océrisation refaite ne détruit pas une relecture humaine déjà faite

### Le geste, d'un seul tenant
- [x] Photographier, océriser, prendre la citation et l'enregistrer se fait sans quitter l'écran
- [x] Le geste existe AUSSI à l'écran, sans éditeur de texte — la page d'un côté, le texte proposé de l'autre
- [x] Coupé en deux appels, le geste ne perd pas la provenance : le moteur enregistré est celui qui a lu
- [x] Le texte proposé se corrige avant d'être enregistré, et cette correction EST la relecture
- [x] Ce qu'on garde est le passage choisi, pas la page entière
- [x] Ce qui entre en base est le TEXTE, pas la colonne : les lignes se joignent, `--vers` les garde
- [x] « Écrire exige de choisir » couvre TOUTES les formes que le noyau propose, et non une seule
- [x] L'image est retirée une fois la citation enregistrée

### Ce que l'océrisation n'a pas le droit de faire
- [x] Aucune image, aucune page, rien ne part hors de la machine sans un geste qui le dit
- [x] L'image est retirée AUSSI quand l'océrisation échoue, quand on renonce, et quand le processus meurt
- [x] Le fichier d'origine n'est jamais modifié
- [x] Aucune correction typographique n'est appliquée au passage — invariant 1
- [x] Une océrisation ratée ne laisse pas une version vide qui passerait pour une citation

### Ce qu'il faut mesurer avant de choisir
- [x] Ce que rendent deux moteurs sur une même page de grec polytonique, comparé au vrai texte
- [ ] Ce que rend l'océrisation intégrée d'un téléphone sur une photo de page prise à la main
- [ ] Le coût réel d'une page : temps, et qualité selon la langue et l'impression
- [x] La forme sous laquelle chaque exécutant rend sa confiance, quand il en rend une

### Les moteurs livrés
- [x] Un exécutant choisit RapidOCR ou Tesseract d'après la langue, et nomme celui qui a lu
- [x] Un essai tient la table des langues et la déclaration de l'exécutant d'accord
- [x] L'installation et une lecture essayées sur un Mac, en suivant le guide
- [x] Les corrections tirées de cet essai (`6f6a524`), revues sur le Mac
- [x] L'écran Océriser et l'aperçu HEIC dans Safari, essayés sur le Mac
- [ ] L'allemand gothique, et de vraies pages en anglais et en allemand, lus sur le Mac
- [x] L'anglais et l'allemand mesurés sur des livres : RapidOCR confirmé, l'allemand gothique à Tesseract (`18aaa7f`)
- [x] Deux colonnes se lisent l'une après l'autre
- [ ] Trois colonnes, et deux colonnes si serrées que RapidOCR joint leurs lignes

## Les moteurs livrés, le 24 décembre

`outils/ocr/moteurs/`, et le guide `LISEZMOI.md` à côté. **Un seul exécutant se donne au
lancement, donc c'est lui qui aiguille** : le contrat ne change pas, et le résultat nomme le
moteur qui a vraiment lu, avec ses modèles pour Tesseract.

**L'alphabet ne suffit pas à choisir.** La liste de caractères du modèle de RapidOCR couvre
le slovaque, le turc, le lituanien, l'islandais et l'espéranto ; à l'essai il y perd
pourtant des lettres (« ť » lu « t », « ı » lu « i »), avec une confiance de 0,99. Ils vont
à Tesseract. Une langue n'entre dans la table qu'après un essai, et le guide sépare ce qui
a été mesuré sur des livres de ce qui n'a été qu'essayé sur une page composée.

**Pas de retrait des lignes parasites en grec ancien.** Il ramenait les erreurs de 14 % à
6 %, mais trouvé et mesuré sur les cinq mêmes pages, et il peut effacer une vraie ligne
courte. C'est le choix du tiret de fin de ligne : une faute visible plutôt qu'une perte
invisible.

## Mis en attente le 21 septembre, repris le 24 décembre

Hors de la v1, tranché dans CON-1 : l'océrisation est un chantier d'ENTRÉE, et ses quatre mesures demandent des fichiers réels. `différé` et non `interrompu` — le gabarit
distingue « mis en attente exprès » d'« arrêté en plein travail », et c'est le premier mot
qui est juste ici.

Ce qui le rouvrira : la v1 livrée, ou la décision de changer le périmètre.

## Contexte

Le cas d'usage est précis, et il n'a rien d'une commodité. On est en salle de lecture devant
un ouvrage qui ne sort pas. On photographie la page. C'est tout ce qu'on emporte, et c'est
de là que la citation devra venir.

C'est aussi le seul endroit du produit où le texte n'est **pas** donné. Zotero rend le texte
d'une annotation, une liseuse rend celui d'un surlignage, un EPUB est du XHTML : partout
ailleurs, quelqu'un a déjà décidé ce que les caractères sont. Ici, une machine devine — et
c'est cette différence-là que tout le chantier doit porter.

`OCR` est le seul code du vocabulaire qui n'exporte pas de paquet : « une aire = un paquet,
sauf `OCR`, qui invoque un outil externe ». La note de runtime l'avait déjà tranché en
posant le noyau en TypeScript — « reste l'océrisation, où la chaîne sérieuse est en Python
ou en binaire natif. Ce n'est pas une bibliothèque qu'on appelle en boucle : c'est un
traitement par lots, sur un fichier, qui rend un fichier. Il sort du noyau sans rien lui
coûter. » Ce cadrage ne revient pas là-dessus ; il dit ce que « sortir du noyau » veut dire
concrètement.

## Décisions du cadrage

**Un contrat, et non un moteur.** La question posée était « d'où vient le moteur », et elle
était mal posée. La réponse le montre : ça dépend d'où l'on est. Un binaire installé sur la
machine, un conteneur qui tourne sur un serveur à soi, l'océrisation intégrée d'un téléphone
— trois exécutants différents pour le même besoin, et aucun n'a vocation à être LE bon.

Le noyau ne choisit donc pas. Il **décrit** : voici des images, voici la langue attendue,
rends-moi du texte et dis-moi qui tu es. Ce qui satisfait cette description est un exécutant
valable.

Ce n'est pas une abstraction gratuite, c'est la forme que ce dépôt a déjà employée une fois,
et qui a bien vieilli : le client Zotero connaît deux API, essaie l'une, retombe sur l'autre,
et **enregistre laquelle a servi** — parce que leurs compteurs de version n'ont aucun rapport
et que les confondre ferait sauter des items en silence. La même leçon vaut ici pour une
raison voisine : deux moteurs ne rendent pas le même texte, et un texte océrisé sans savoir
par quoi est un texte qu'on ne saura jamais réexaminer.

D'où la conséquence qui commande le schéma : **le moteur et sa version s'enregistrent à côté
du texte qu'ils ont rendu.** Sans cela, « refaire les pages océrisées par l'ancien moteur »
est infaisable — et c'est le geste qu'on voudra, le jour où un meilleur moteur existera pour
le grec polytonique.

**Le téléphone est un exécutant sérieux, pas un pis-aller.** Son océrisation est sur
l'appareil, gratuite, et elle travaille sur une photo prise à la main — ce qui est exactement
le cas d'usage. Pour une page photographiée de travers sous l'éclairage d'une salle de
lecture, elle fait souvent mieux qu'un moteur de bureau nourri d'un scan propre.

**Le conteneur distant est ouvert, et il porte une condition qu'il faut écrire.** Un serveur
à soi n'est pas un service tiers, et le local-first ne l'interdit pas : la base ne bouge
pas, personne d'autre n'y accède. Mais **une page part de la machine**, et ce n'est pas rien
— une page d'un ouvrage sous droits, un manuscrit qu'une bibliothèque a laissé photographier
sous condition, un document d'archive. Ce chemin sera donc toujours un geste nommé, jamais
un repli automatique quand le moteur local manque. La distinction est la même que celle
qu'IHM-1 a écrite pour la coque : un service sur la boucle locale n'est pas un serveur
distant, et ce qui franchit la frontière doit se dire.

**Ce qui revient est un `text_raw` marqué à vérifier**, et c'est la décision qui tient
l'invariant 1 debout plutôt que de le contourner.

Un texte océrisé n'est pas fidèle à la source : il est fidèle à ce qu'une machine a cru
lire. L'appeler `text_raw` sans rien dire ferait entrer dans la base, sous le nom du texte
exact, quelque chose qui ne l'est pas — et une confusion de caractères deviendrait une
citation fausse que rien ne distingue d'une citation juste, jusqu'au jour où un rapporteur
la vérifie. Refuser qu'il entre tant qu'un humain n'a pas relu serait l'autre extrême : on
aurait fait une machine à taper, pas un outil.

La marque est le troisième chemin, et le dépôt l'emprunte déjà partout. « À confirmer est
un état, pas un défaut », dit l'import Zotero d'une annotation dont la provenance est
douteuse. Une référence appauvrie s'annonce au lieu de passer pour complète. Une liste
bornée dit qu'elle l'est. **L'invariant 7 est la même règle sous un autre angle** : ce qui
est approchant se présente à part et s'annonce comme tel. Un texte océrisé est approchant
par nature ; il n'a pas à se cacher parmi ce qui ne l'est pas.

Et la marque se lève par un geste qui existe : `corriger` sait déjà remplacer un texte et
recalculer ce qui en dépend — le schéma efface même la clé de recherche dès que `text_raw`
change, « parce qu'une clé fausse ne doit pas survivre une seconde à son texte ». Relire
une page océrisée, c'est ce geste-là, plus la levée de la marque.

**L'image ne se garde pas**, tranché le 19 septembre. Le geste est : photographier,
océriser, reprendre la citation, enregistrer, et l'image s'en va.

C'est une décision de produit avant d'être une décision technique, et elle dit ce que
l'océrisation EST ici. Ce n'est pas une numérisation, ce n'est pas une chaîne de traitement
documentaire : **c'est une saisie**. On ne constitue pas un fonds d'images, on prend une
citation dans un livre qu'on ne peut pas emporter. Ce qu'on garde est ce qu'on garde
toujours — un `text_raw`, son passage, sa source.

Elle épargne du même coup trois problèmes qu'on n'aura pas à résoudre : le stockage d'un
binaire, qu'aucune migration n'a encore eu à prendre ; la taille d'une base qui tient
aujourd'hui en quelques mégaoctets et que la sauvegarde JSON doit pouvoir porter ; et la
question, désagréable, de ce qu'on détient d'un ouvrage sous droits qu'une bibliothèque a
laissé photographier pour un usage privé.

**Elle change la forme du geste**, et c'est la conséquence qu'il faut voir. La note de
runtime décrivait « un traitement par lots, sur un fichier, qui rend un fichier ». C'est
exact pour l'invocation, et faux pour le produit : ce qui est décrit ici est **un seul
mouvement** — la page sous les yeux, le texte proposé à côté, le passage qu'on choisit, la
correction qu'on y fait, l'enregistrement. L'image n'existe que le temps de ce mouvement.

Et ça vaut à la marque « à vérifier » une précision utile : **la relecture n'est pas une
étape séparée, elle est dans le geste.** Qui corrige le texte proposé avant de l'enregistrer
a relu ; la marque couvre ce qu'on accepte sans y toucher, et les cas où l'on va vite pour y
revenir plus tard.

**Ce que ça coûte, et qu'il faut écrire.** Sans l'image, une océrisation ne se refait pas.
Le jour où l'on découvre qu'un moteur confond systématiquement deux caractères du grec
polytonique — le sigma lunaire et le c latin, pour ne pas prendre un exemple inventé —, on
ne peut pas relancer la machine sur les pages concernées : il n'y a plus de pages.

C'est précisément pour ça que **le moteur et sa version restent enregistrés à côté du texte**,
alors même que l'argument du « refaire » vient de tomber. Ce qui reste possible est ce qui
compte le plus : RETROUVER les citations qu'un moteur suspect a produites, et les rouvrir
pour les relire à la main. Une liste de textes à réexaminer vaut mieux que rien, et sans le
nom du moteur on n'aurait même pas la liste.

**Retirer l'image est une promesse, donc elle se tient partout.** Le chemin heureux est
facile ; ce sont les autres qui comptent. Une océrisation qui échoue, un geste qu'on
abandonne, un processus qui meurt au milieu doivent laisser le disque aussi propre qu'une
réussite. C'est la même exigence que celle qui a fait écrire le fichier provisoire de la
sauvegarde, et pour la même raison : une garantie qui ne vaut que dans le cas nominal n'en
est pas une. Ce qui reste à trancher est le comment — où l'image vit le temps du geste, et
qui la retire —, pas le si.

## Ce que le contrat dit, précisément

**Ce qui part** — un fichier `travail.json` :

```json
{ "format": 1, "langue": "grc",
  "pages": [{ "id": "p1", "image": "/…/001-page.png" }],
  "resultat": "/…/resultat.json" }
```

**Ce qui revient** — le fichier que le travail a nommé :

```json
{ "format": 1, "moteur": { "nom": "tesseract", "version": "5.3.4" },
  "pages": [{ "id": "p1", "texte": "…", "confiance": 0.9 },
            { "id": "p2", "echec": "page trop floue" }] }
```

**Un exécutant** se déclare dans son propre fichier JSON, comme un profil de rendu :

```json
{ "nom": "tesseract-local", "commande": ["ocr-ibid"],
  "langues": ["grc", "la", "fr"], "distant": false }
```

`langues` est en **étiquettes BCP 47**, comme le reste de la base — pas dans les codes du
moteur. `tesseract` dit « fra », une citation dit « fr » : c'est à l'exécutant de traduire
vers son vocabulaire, le noyau n'en tient qu'un et n'a pas de table de conversion à
entretenir. Que `grc` soit le même des deux côtés entretient l'illusion contraire, et c'est
le piège qui attend tout le monde ; le refus le dit.

**Ce que le contrat exige, et refuse.** Le moteur se nomme avec sa version, ou le résultat
est refusé — sans l'image, retrouver les citations d'un moteur suspect est le seul recours
qui reste, et sans le nom du moteur on n'a même pas la liste. Le recollement se fait par
identifiant et jamais par position. Une page rendue qu'on n'avait pas demandée, une page
demandée sans réponse, la même page deux fois, une confiance en pourcentage, une clé
inconnue : tout est refusé plutôt qu'interprété. Un texte blanc devient un échec nommé, et
n'entre jamais comme citation.

**L'atelier.** `deposer` crée, donc retire. `emprunter` désigne, donc ne touche à rien.
`copier` travaille sur une copie numérotée et laisse l'original intact. Le ménage tient
dans les quatre cas — réussite, échec, exception, processus tué —, le dernier par un
balayage à l'âge, jamais par le pid : après un redémarrage le système redistribue les
numéros, et un dossier abandonné se ferait passer pour vivant.

## La marque, et comment elle se lève

Une table `ocr_reading` à côté de `text_version`, et non des colonnes sur celle-ci : la
présence de la ligne EST la provenance, l'écrasante majorité des versions n'est pas
océrisée, et la cascade fait le ménage dans le seul sens qui a du sens.

`reviewed_at IS NULL` veut dire « à vérifier ». Pas de booléen : la date répond à
« quand », que « oui » ne sait pas dire.

**Deux chemins pour la lever, et pas un.** `corrected` — le texte a été touché, donc lu ;
on ne corrige pas un texte qu'on n'a pas lu. Posé par un **déclencheur de la base**, non
par la commande `corriger`, de sorte qu'aucun chemin d'écriture n'y échappe, y compris ceux
qu'on n'a pas encore écrits. `accepted` — accepté tel quel, par un geste qui le dit ; sans
ce second chemin un texte parfaitement océrisé garderait sa marque pour toujours, et la
marque finirait par ne plus rien vouloir dire.

Les deux ne se valent pas à la relecture, et c'est pour ça qu'ils sont distincts :
« accepté sans y toucher » est ce qu'on rouvrira en premier le jour où un moteur se révèle
suspect. Une relecture déjà faite ne se réécrit pas non plus — la première date est la
vraie.

**La confiance s'enregistre, aucun seuil ne vit dans le code.** C'est l'humain qui avait la
page sous les yeux. Bornée à [0, 1] par la base : deux moteurs qui rendent l'un 0,87 et
l'autre 87 se mélangeraient sans que rien ne le dise. Nulle quand le moteur n'en rend pas —
zéro voudrait dire « sûr de s'être trompé », ce qui n'est pas la même chose que « il n'en
dit rien ».

**`text_version.origin` devrait connaître « ocr », et ne le connaît pas.** C'est un CHECK,
que SQLite ne sait pas modifier : il faudrait reconstruire `text_version`, dont vingt-trois
clés, index et déclencheurs dépendent. Le prix est sans rapport avec le gain — `origin`
n'est lu nulle part dans le code, et la présence d'une ligne dans `ocr_reading` répond mieux
à la même question. La case est ouverte pour le jour où la table se reconstruira pour une
autre raison.

## Le geste, tel qu'il se tape

```
oceriser --executant tesseract.json --langue grc --image page514.jpg
oceriser … --lignes 3-5 --ecrire
oceriser … --rediger --ecrire --page 514
```

L'annonce affiche le texte numéroté, avec le moteur et la confiance ; rien n'est écrit.
`--rediger` ouvre le texte proposé dans `$VISUAL` ou `$EDITOR` : on y coupe le passage, on
y corrige ce que la machine a mal lu, et **cette correction est la relecture**. Le fichier
qu'on édite vit dans l'atelier, donc il s'en va avec l'image.

**Écrire exige de choisir**, et c'est la seule contrainte que la commande impose. Une page
océrisée porte son en-tête courant, sa pagination, ses appels de note et souvent la fin du
paragraphe précédent. `--tout` existe pour le cas où la page est le passage, en le disant.

**La page reste sous les yeux pendant qu'on choisit.** L'océrisation ouvrait et refermait
son propre atelier ; l'image partait donc avant le choix, et l'on aurait corrigé un texte
grec sans plus rien pour le comparer. `oceriser` prend maintenant un atelier déjà ouvert,
et celui qui ouvre ferme.

**La confiance retenue est la plus basse des pages**, jamais leur moyenne : une moyenne
cacherait la page douteuse derrière trois pages sûres, et c'est celle-là qu'on veut relire
en premier. Une page illisible parmi d'autres est dite plutôt que tue — une page manquante
au milieu d'un passage en change le sens.

## La reprise d'un lot, et ce qu'elle a coûté

Une invocation pour tout — le cas normal, le moins cher — et, si elle tombe, une invocation
par page. Ce qui se lit se lit, ce qui tue le moteur devient un échec nommé sur sa page.
**Aucun état n'est gardé d'un lancement à l'autre** : ce dépôt ne garde pas les pages, il
n'allait pas se mettre à tenir un journal de lot.

Trois refus ne se rejouent pas page par page — langue non déclarée, sortie non consentie,
exécutant absent : ils valent pour toutes les pages. Et si rien ne passe, l'erreur
d'origine remonte entière.

**Trois pièges, dont deux créés par la reprise elle-même.** Plusieurs invocations dans le
même atelier : avec un nom de fichier fixe, celle qui meurt sans rien écrire laisse le
résultat de la précédente, et la relecture le prend pour le sien — la panne exacte que le
recollement par identifiant ferme, rentrée par la porte du lot. La carte des images créée
trop tard, donc chaque page copiée deux fois — vu en **conduisant** la commande, les noms
sautaient de 003 à 004. Et un échec de page qui gardait la première ligne du message,
laquelle dit « l'exécutant s'est arrêté » pendant que la seconde dit « JPEG tronqué ».

## Ce que Windows a trouvé, deux fois de suite

L'intégration continue a repris ce geste à deux reprises, et les deux fois c'était le
**produit** qui était fautif, pas l'essai. Une machine qu'on n'a pas sous la main est le
seul lecteur qui n'a aucune indulgence pour ce qu'on croit savoir de son système.

**`code` EST `code.cmd`**, et Node refuse depuis 2024 de lancer un `.cmd` sans shell.
L'éditeur le plus répandu du monde aurait donc rendu « vous avez renoncé » à tout
utilisateur de Windows, pour un fichier qu'il n'aurait jamais vu s'ouvrir. L'éditeur passe
maintenant par le shell **sur les deux systèmes**, ce qui règle du même geste une seconde
chose : `EDITOR` est une LIGNE DE COMMANDE et non un chemin — « code --wait »,
« emacsclient -nw » sont ce que les gens y écrivent, et c'est ce que git accepte depuis
toujours.

**Puis le code de sortie a menti.** Un éditeur ABSENT n'est pas un renoncement, et la
première réparation lisait la différence dans le code de sortie : 127 et 126 en POSIX,
9009 chez `cmd`. Sous Windows, `cmd` rend **1** — exactement ce que rend `:cq` sous vim.
La règle marchait donc sur un système et mentait sur l'autre, et c'est la famille de
défauts que cette session poursuit depuis le début : une entrée fausse qui ne produit pas
une erreur mais un CONTRESENS.

On ne devine plus, on demande : `where` sous Windows, `command -v` sous POSIX, sur le
premier mot de la ligne de commande. Trois précautions valent d'être notées. La question
se pose **après l'échec seulement** — une commande qui s'est lancée n'a pas à subir notre
avis sur son nom, et une lecture fautive du nom ne peut alors que mal nommer une panne
déjà survenue. Elle passe **avant les codes de sortie**, pour qu'elle soit éprouvée sous
Linux aussi et non seulement là où les codes ne suffisaient pas — vérifié en vidant le jeu
`{126, 127, 9009}` : l'essai passe quand même. Et le mot cherché part **en argument** de
`sh`, jamais dans le texte de la commande : il vient de l'environnement, et
`EDITOR="vim; rm -rf ~"` ne doit rien effacer.


## Les coupures de la colonne ne sont pas celles du texte

Décision du 20 septembre, et c'est l'autre moitié de celle de REN-1.

Le moteur rend une page ligne à ligne, parce que c'est ainsi qu'elle est composée. `passage`
joignait ces lignes par `\n`, et tant que le rendu mangeait les sauts ça ne se voyait pas.
Depuis qu'il les respecte, les garder ferait sortir un paragraphe de prose **en colonne**,
dans Word comme à l'écran — on aurait échangé une perte contre une autre.

Les lignes retenues se joignent donc en prose. `--vers` les garde, et l'écran propose la
case, figée dès la première correction : basculer après coup jetterait ce qu'on vient
d'écrire, et une correction perdue sans un mot est ce que tout ce dépôt refuse.

**Le tiret de fin de ligne reste, et c'est le seul choix qui ne détruit rien.** Trois options
et une seule tient :

- retirer le tiret : juste pour « Ἀχι-λῆος », **destructeur** pour « porte-parole » coupé à
  son propre trait d'union, et sans trace ;
- joindre avec une espace : produit « Ἀχι- λῆος », c'est-à-dire pire que ce que la machine
  avait lu ;
- joindre sans espace en gardant le tiret : « porte-parole » est juste et irrattrapable
  autrement ; « Ἀχι-λῆος » est faux mais **visible**, dans le texte qu'on a sous les yeux au
  moment de le corriger — et la correction qu'on y fait EST la relecture.

La recherche ne s'en émeut ni dans un cas ni dans l'autre : `plier` retire tous les tirets,
donc les deux formes se retrouvent par les mêmes mots. On ne choisit donc qu'entre une faute
visible et une perte invisible, ce qui n'est pas un choix.


## La jointure du 20 septembre, et le trou qu'elle a ouvert dans un garde du matin

Une passe adverse, et le premier défaut était dans un garde écrit le matin même.

Le matin, « écrire exige de choisir » refusait le texte qu'on n'avait pas touché, en le
comparant à `p.texte`. L'après-midi, la décision sur les sauts de ligne a fait que l'écran
ne présente plus `p.texte` — il présentait la prose. **Le garde regardait donc une forme
que plus personne ne voyait**, et la page entière est entrée en base, en-tête courant
« HOMERI ILIAS 12 », appel de note et pagination comprises. Vu en conduisant l'écran, avant
d'être réparé.

Deux changements justes dont la JOINTURE était fausse, à quelques heures d'écart et de la
même main. C'est une famille dont je n'avais pas encore vu d'exemplaire ici : pas une règle
en double, pas une entrée fausse tue — **une garde dont la référence a bougé sous elle**.

D'où `pageEntiere`, qui liste toutes les formes que le noyau sait présenter, et un essai
qui l'attache à ce que la couture rend vraiment : ajouter une troisième forme sans
l'ajouter au garde fait tomber la suite. Ce qui compte n'est pas une forme, c'est
« l'humain n'a rien choisi ».

**Et l'écran présente les LIGNES, pas la prose — c'est un essai qui m'a reprise.** J'avais
d'abord fait ouvrir la prose à `--rediger`, par souci de cohérence ; l'essai du geste entier
est tombé, et il avait raison contre moi. Pour COUPER, on veut les lignes : l'en-tête,
l'appel de note et la pagination se reconnaissent à ce qu'ils occupent une ligne à eux.
Joints en prose, ils se fondent dans le texte — l'inverse de ce qu'on demande à qui coupe.

La règle, énoncée pour ne plus la redécouvrir : **là où le texte passe sous les yeux, c'est
lui qui fait foi ; là où il ne passe pas — `--lignes`, `--tout` —, les lignes de la colonne
se joignent, puisque personne ne les aura vues.**

**Une seconde copie de `joindre`, écrite puis retirée.** Le bouton « joindre les lignes »
de l'écran doit agir sur ce qui est là, coupes comprises — donc il ne peut pas se contenter
de la prose calculée au moment de la lecture. Mon premier jet a donc réécrit la règle en
JavaScript : quinze lignes sur le tiret de fin de ligne et le blanc de paragraphe, c'est-à-
dire la seule règle non évidente de tout ce geste, recopiée le jour où ce dépôt en a réparé
six. La jointure se demande au noyau par une route. Un aller-retour sur la boucle locale
coûte une milliseconde, et c'est la règle de la fiche prise au mot : ce qu'un saut de ligne
SIGNIFIE est une décision, et l'écran n'en porte aucune.
