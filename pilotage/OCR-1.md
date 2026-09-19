---
chantier: OCR-1
statut: à venir
---

# OCR-1 — océriser une page qu'on ne peut pas emporter

**Point de départ** — cadrage du 19 septembre 2026. Un contrat, pas un moteur : le noyau
décrit ce qu'il envoie et ce qu'il attend, plusieurs exécutants le satisfont. Ce qui en
revient est un `text_raw` marqué à vérifier. L'image ne se garde pas. Rien n'est écrit.

## Reste

### Arbitrages
- [ ] Trancher la forme exacte du contrat : ce qui part, ce qui revient, sous quelle forme
- [ ] Trancher où vit l'image le temps du geste, et qui la retire si le geste échoue
- [ ] Trancher ce qu'on fait des citations d'un moteur reconnu fautif, puisqu'on ne peut plus les refaire
- [ ] Trancher comment se lève la marque « à vérifier », et par quel geste
- [ ] Trancher ce qu'on fait d'une page dont le moteur rend une confiance basse
- [ ] Trancher si un exécutant distant est proposé, et sous quelles conditions

### Le contrat
- [ ] Le noyau n'appelle aucun moteur en propre : il décrit ce qu'il attend et invoque
- [ ] Un exécutant absent se dit, et nomme la manœuvre à faire — jamais une trace d'exception
- [ ] Le moteur qui a océrisé est enregistré avec sa version, à côté du texte qu'il a rendu
- [ ] La langue attendue est transmise, parce qu'aucun moteur ne devine le grec polytonique
- [ ] Un traitement par lots reprend là où il s'est arrêté
- [ ] Le noyau reste le seul écrivain : l'exécutant rend un fichier, il n'écrit pas en base

### Ce qui en revient
- [ ] Un texte océrisé entre comme `text_raw`, marqué à vérifier
- [ ] La marque se voit partout où le texte s'affiche, se cherche et se rend
- [ ] Un texte non vérifié ne se colle pas dans un travail sans que la marque soit dite
- [ ] La relecture lève la marque, et c'est le geste de `corriger` qui sert
- [ ] Une océrisation refaite ne détruit pas une relecture humaine déjà faite

### Le geste, d'un seul tenant
- [ ] Photographier, océriser, prendre la citation et l'enregistrer se fait sans quitter l'écran
- [ ] Le texte proposé se corrige avant d'être enregistré, et cette correction EST la relecture
- [ ] Ce qu'on garde est le passage choisi, pas la page entière
- [ ] L'image est retirée une fois la citation enregistrée

### Ce que l'océrisation n'a pas le droit de faire
- [ ] Aucune image, aucune page, rien ne part hors de la machine sans un geste qui le dit
- [ ] L'image est retirée AUSSI quand l'océrisation échoue, quand on renonce, et quand le processus meurt
- [ ] Le fichier d'origine n'est jamais modifié
- [ ] Aucune correction typographique n'est appliquée au passage — invariant 1
- [ ] Une océrisation ratée ne laisse pas une version vide qui passerait pour une citation

### Ce qu'il faut mesurer avant de choisir
- [ ] Ce que rendent deux moteurs sur une même page de grec polytonique, comparé au vrai texte
- [ ] Ce que rend l'océrisation intégrée d'un téléphone sur une photo de page prise à la main
- [ ] Le coût réel d'une page : temps, et qualité selon la langue et l'impression
- [ ] La forme sous laquelle chaque exécutant rend sa confiance, quand il en rend une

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
