# La première bibliothèque réelle

*18 septembre 2026. Une bibliothèque Zotero de 5954 items, lue par l'API locale.*

**L'instrument, puisqu'une mesure sans lui n'en est qu'une moitié :** Zotero 10.0.3
64 bits sous Windows, API locale sur `127.0.0.1:23119`, Node 24.13. La bibliothèque est
celle du constructeur, synchronisée avec zotero.org, constituée sur plusieurs années.

## Ce qui a été mesuré

| | |
|---|---|
| Items | 5954, conforme au compte que l'API déclare |
| Pièces jointes | 3130, dont **2981 captures HTML** et **141 PDF** |
| Références | 1495 livres, 532 articles, 193 chapitres, 43 thèses, et 20 types en tout |
| **Annotations** | **0** — déclaré par l'API, pas déduit |
| Notes | 450, toutes rattachées à un item, aucune autonome |
| …dont contenant une citation en bloc | **2** |
| …dont mentionnant une page | 9 |
| …dont portant des tags | 0 |
| …de moins de 400 signes | 429 sur 450 |

## Ce que ça établit

**Cette bibliothèque ne contient aucune citation, sous aucune forme.** Pas dans des
surlignages : il n'y en a pas. Pas dans les notes : elles sont courtes, rattachées à une
source, et ne citent pas — ce sont des remarques sur des références.

C'est une bibliothèque de **sources**, faite de notices et de captures web. Ce qui est
exactement ce que `CLAUDE.md` dit de Zotero : « Zotero, qui gère les sources ».

## Ce que ça confirme, et ce que ça infirme

**La division du travail est confirmée.** L'invariant 4 dit que Zotero possède les
métadonnées bibliographiques et que les citations nous appartiennent en propre. La mesure
le vérifie mieux qu'un raisonnement : là où Zotero est utilisé sérieusement pendant des
années, il ne contient pas une seule citation. La place que le produit revendique est
libre, et elle l'est vraiment.

**Le gisement, lui, n'est pas là.** ZOT-2 s'ouvre sur : « C'est le gisement. Tout
utilisateur de Zotero a déjà une base de citations qui s'ignore, dispersée dans ses PDF
sous forme de passages surlignés. » Sur cette bibliothèque, c'est faux — et la composition
explique pourquoi : on n'annote pas une capture HTML, et les PDF sont 141 sur 3130 pièces
jointes.

Une bibliothèque est un point, et c'est celle du constructeur — le moins représentatif de
tous. Ça ne réfute pas la phrase pour les autres. Ça établit deux choses plus étroites et
plus dures :

1. **La phrase était une hypothèse, pas une observation.** Elle était écrite comme un
   constat. Elle ne l'était pas.
2. **ZOT-2 ne peut pas être éprouvé par celui qui l'écrit.** Un chantier présenté comme le
   meilleur onboarding du produit serait construit à l'aveugle et validé par personne.

## Ce que ça déplace

**MOD-3 passe en attente.** Il était entré dans le premier arc sur cet argument :
« l'essentiel de la base vient de l'import d'annotations, donc les passages sans locus
seront la règle ». Sans annotations importées, il n'y a rien à rapprocher. Le chantier
reste juste, ses deux leviers restent bons ; il n'a simplement plus d'objet tant qu'aucune
donnée n'arrive par l'import.

**Le premier usage utile change de chemin.** Le cadrage supposait que les citations
arriveraient par import. Si elles n'arrivent pas, ce qui manque d'abord n'est pas un import
mais une **saisie** : entrer une citation, l'accrocher à une source que ZOT-1 sait déjà
lire, et la ressortir formatée dans le document en cours d'écriture. C'est MOD-1, déjà
posé, plus le presse-papier de REN-1 — dont le `## Contexte` dit déjà : « C'est le premier
moment où le produit sert à quelque chose. »

La mesure ne fait que confirmer cette phrase, en retirant l'alternative.

## Ce qui reste ouvert, et qui ne se décide pas ici

Si les citations de cet utilisateur ne sont pas dans Zotero, **où sont-elles aujourd'hui** ?
Dans des fichiers de traitement de texte, un carnet, un autre outil ? La réponse désigne
l'import qui compte — et ce n'est peut-être aucun de ceux qui sont cadrés.

Et une chose qui n'a pas avancé malgré cette lecture : le mapping des champs d'annotation
reste non confirmé. « De forme inattendue : 0 » est un zéro sur zéro. Il faudra annoter
quelques passages à la main pour que ce chiffre veuille dire quelque chose.

## Post-scriptum du même jour : six annotations, et un compteur qui recule

Six annotations posées à la main dans quatre formes — deux surlignages, deux
soulignements, une note, un texte — ont confirmé le mapping des champs et corrigé une case
de ZOT-2 : quatre seulement portent un texte de la source, la note et le texte étant de la
main du lecteur.

Et la version de bibliothèque est passée de 8030 à 24 entre les deux lectures, la mise à
jour de Zotero 8 vers 10.0.3 ayant migré la base locale et redémarré son compteur. Le fait
a d'abord été traité comme une anomalie, puis comme ce qu'il est — un événement de la vie
de tout utilisateur — une fois la cause connue. Le symptôme seul menait à la mauvaise
réponse.

## Second post-scriptum : `users/0`

L'API locale et l'API web n'appellent pas la bibliothèque personnelle par le même nom.
Sur `zotero.org`, c'est le numéro du compte. En local, c'est `0` — quel que soit le
compte. Un identifiant de compte posé sur l'API locale produit un `400`.

Ça n'est nulle part dans ce qu'on lit en passant, et ça coûte une demi-heure, parce que
le symptôme oriente exactement à côté de la cause : le client tenait toute réponse non
réussie pour une absence d'API locale, basculait sur le web, et réclamait une clé. Or la
clé n'aurait rien changé — c'est la même requête qui serait partie, et `zotero.org`
aurait refusé de la même façon. Le message envoyait donc créer une clé pour réparer un
identifiant.

Deux conséquences dans le code, et la seconde est la vraie leçon :

Un identifiant qui n'est pas un nombre se refuse maintenant avant toute requête — un
exemple de documentation copié tel quel ne doit pas partir sur le réseau pour revenir en
conseil erroné.

Et surtout : **un refus n'est pas une absence.** `403` (API désactivée) et `404`
(bibliothèque inconnue localement mais peut-être présente en ligne) justifient la
bascule ; `400` dit que l'API locale fonctionne et que c'est notre requête qu'elle
rejette. Basculer là-dessus, c'est répéter la même erreur ailleurs et rendre le
diagnostic plus confus qu'avant d'essayer. Le client distingue désormais les deux, et le
message nomme `--bibliotheque 0` quand la cible est une bibliothèque personnelle.

Un groupe garde son numéro dans les deux API : le conseil ne s'applique qu'au personnel,
et le code le vérifie.

**Correction du même jour, une heure plus tard.** Le conseil était mauvais. Dire
« passe `--bibliotheque 0` » règle le cas Zotero ouvert et casse l'autre : `0` n'existe
pas sur `zotero.org`, donc la bascule web — qui existe précisément pour qu'il n'y ait
rien à faire quand Zotero est fermé — serait devenue une panne, et une panne dont la
cause aurait été le conseil lui-même.

L'identifiant n'a pas à dépendre de l'API qui répond. Le client traduit : on lui donne
le numéro de compte, il écrit `users/0` quand il parle en local. `0` est désormais
refusé à la saisie, en toutes lettres — c'est un nom local, et l'identité qu'on garde en
base doit valoir des deux côtés.

Reste une trace de l'erreur dans les bases déjà remplies : une notice rapatriée sous `0`
y porte encore ce nom. L'import le signale plutôt que de créer une seconde identité en
silence.

**Seconde correction, une heure plus tard encore, et c'est la leçon du jour.** La
traduction était fausse elle aussi, et pour une raison qu'aucun raisonnement ne donnait
— seulement la base réelle.

L'API locale accepte `0`, mais elle accepte AUSSI le vrai numéro de compte, et refuse
tout autre. Le `400` du début ne disait donc pas « il faut te nommer 0 » : il disait
« ce numéro n'est pas celui de la bibliothèque ouverte ». C'était une **faute de frappe**
— `29797` pour `2979700` —, et l'API locale l'avait vue.

Traduire systématiquement en `users/0` retirait ce contrôle. La faute de frappe est alors
passée sans bruit, et la base s'est remplie sous une identité qui n'existe nulle part :
une seconde œuvre, une seconde édition, un second cache pour le même livre. Le signalement
ajouté une heure plus tôt est ce qui l'a montré — il aurait autrement fallu attendre qu'un
écran affiche deux fois le même ouvrage.

Trois choses en sortent, et la première est la plus générale :

**Un contrôle rendu gratuitement par celui qui sait est ce qu'on garde en dernier.**
L'API locale est seule à savoir quelle bibliothèque est ouverte. Lui envoyer une valeur
constante, c'était cesser de lui poser la question.

**Un dégât de nommage se répare, il ne se documente pas.** D'où `oublier`, qui retire une
bibliothèque entrée sous un mauvais nom — et qui refuse tant qu'une citation pend de ses
éditions, parce que l'invariant 5 interdit qu'une source externe emporte une citation,
fût-ce par une commande faite exprès pour nettoyer.

**Un passage suit l'œuvre de son édition.** La réimportation déplaçait la version vers la
bonne notice et laissait le passage sur l'œuvre de l'ancienne : deux œuvres pour un livre,
et « mes citations de ce livre » en aurait manqué la moitié sans qu'aucune erreur ne se
produise.
