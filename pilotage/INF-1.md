---
chantier: INF-1
statut: interrompu
---

# INF-1 — l'outillage du dépôt

**Arrêté sur** — la restauration dans une base neuve, commit `5fd9944`, 13 décembre :
l'avis « la vôtre est ailleurs » ne s'imprime plus au moment où la base va recevoir une
sauvegarde. Avant, les options inconnues refusées par les vingt-cinq commandes, commit
`f07c7bc`, 22 septembre : une option mal tapée n'entre plus dans la requête, un drapeau ne
prend pas de valeur, et le locator se donne nu. Avant, le lecteur d'options unique, commit
`b97a25b`, 22 septembre : vingt-deux
commandes lisaient chacune leurs options avec la même ligne, et la ligne avalait l'option
suivante quand la valeur manquait. Avant lui, l'empaquetage tranché par la négative et les vingt-six copies d'un drapeau
mort, commit `bc49c58`, 21 septembre : Ibid se monte avec Node seul, le README parle enfin à
qui veut s'en servir, et plus aucune commande ne passe `--experimental-sqlite`. Avant,
le renommage du projet en ibid, commit `d0d3b4c`, 19 septembre. Le seul
point qui demandait du soin est la base par défaut : renommer `sitacion.db` en `ibid.db`
sans rien dire aurait fait répondre « aucune citation ne correspond » sur dix ans de
citations qui dorment à côté, sans erreur et sans perte. Les dix-sept commandes passent
donc par un garde qui refuse et donne la manœuvre. Avant lui, le README, la version 0.1.0
et son journal des changements, commit `2f0efef`. Avant eux, `noUncheckedIndexedAccess`
activé et ses soixante-quatre sites repris, commit `c1a3e8a`. Avant lui, les commandes
éprouvées comme des commandes, commit `f63a355`. Avant elles, le point d'entrée partagé et
les deux défauts d'affichage trouvés en vérifiant son chemin heureux, commit `9992bc2`.
Avant lui, le balayage de la surface d'entrée, six commandes sur seize jetant leur pile
d'appels, commit `cbcb2a3`. Avant lui, le contrôle de types et l'intégration continue,
commit `7ec55ec`. Ensuite, `c2de1a6` : l'intégration continue était rouge depuis cinq poussées sans que je
l'aie regardée une seule fois, et elle tenait deux choses — une faute de types qu'`npm test`
ne voyait pas, et un vrai défaut du produit sous Windows. Restent l'empaquetage, et le
renommage du dépôt sur GitHub.

## Reste

### Arbitrages
- [x] Trancher si le dépôt se dote d'un contrôle de types, et à quel prix
- [x] Trancher si le dépôt porte un README, et à qui il s'adresse
- [x] Trancher si une version se publie, et sous quelle forme

### Vérification
- [x] Le contrôle de types refuse ce que le retrait de types de Node ne sait pas faire
- [x] Trois contrôles tournent à chaque poussée : journal, types, essais
- [x] Les deux versions de Node que le dépôt annonce sont vérifiées, et Windows aussi
- [x] `noUncheckedIndexedAccess` est activé et ses soixante-quatre sites repris
- [x] Un essai qui laisse une base ouverte échoue partout, et pas seulement sur Windows
- [x] Le contrôle de types couvre `coques/` le jour où il y en aura une
- [x] Le contrôle de types couvre `outils/`, qui existait dans le vocabulaire et pas dans ce qui se vérifie
- [x] `npm test` contrôle les types avant de lancer les essais — sans quoi « les essais passent »
      ne veut pas dire ce qu'il annonce
- [x] L'intégration continue est LUE après chaque poussée, et pas seulement lancée
- [x] Aucun script ne passe de drapeau expérimental à Node — inutile au plancher annoncé,
      fatal le jour où Node le retire ; deux essais l'interdisent

### La surface d'entrée
- [x] Une option fautive rend un message lisible, et non une pile d'appels
- [x] Une base qui ne s'ouvre pas dit son chemin et la cause probable
- [x] Un point d'entrée partagé ferme la dernière pile : les seize commandes passent par lui
- [x] Les commandes sont éprouvées comme des commandes : ce qu'elles impriment, leur code de retour, leurs refus
- [x] Une option donnée sans valeur est REFUSÉE, et n'avale pas la suivante — un seul
      lecteur pour les vingt-deux commandes, et la forme `--option=valeur` avec
- [x] Une option facultative se DÉCLARE telle : `--csl` prend une clé ou rien, et le dit
- [x] Une option INCONNUE est refusée par les vingt-cinq commandes — cinq le faisaient ;
      les vingt autres en avalaient la valeur, qui entrait dans la requête
- [x] Un drapeau ne prend pas de valeur : `--ecrire=oui` n'était vu par personne
- [x] Les options lues indirectement — l'adresse, le texte — sont nommées une fois, à côté
      des fonctions qui les lisent ; la couture lit la même liste
- [x] Restaurer dans une base neuve ne la fait pas passer pour une base égarée, et une
      restauration ratée ne laisse pas de base vide derrière elle

### Le nom du projet
- [x] Le paquet, la base par défaut, le jeton de la coque et l'écran portent le nom d'aujourd'hui
- [x] Une base sous l'ancien nom fait refuser la commande, au lieu d'en créer une vide à côté
- [x] L'ancien nom de la variable qui porte la clé Zotero reste lu
- [x] Le dépôt est renommé sur GitHub — fait ; la poussée du 21 septembre reçoit « This
      repository moved », et la redirection fonctionne

### Empaquetage
- [x] Le noyau se monte sur une machine qui a Node — cloner, `npm install`, `npm start`,
      une seule dépendance d'exécution ; TRANCHÉ le 21 septembre, raisons ci-dessous
- [ ] Un installeur signé — DIFFÉRÉ : on ne paie ni Apple ni Microsoft pour l'instant
- [x] `main` reçoit le travail — 98 commits avancés d'un fast-forward le 22 septembre ;
      le mode d'emploi n'a plus à nommer une autre branche, et les fiches `livré` ne sont
      plus démenties
- [ ] Un exécutant d'océrisation par défaut, qui est le seul point où un paquet apporterait
      autre chose qu'une commodité
- [ ] L'organisation visuelle des écrans est pensée comme un tout, et non écran par écran
- [ ] Le cheminement complet — de la source au texte cité — est éprouvé de bout en bout
- [ ] La compatibilité Zotero est approfondie : ce qui entre, ce qui ressort, ce qui reste à nous
- [x] Une version publiée porte un numéro et la liste de ce qui a changé
- [x] Les licences des tiers sont vérifiables sans lire `node_modules`

### Ce que la première passe a trouvé
- [x] `rendre.ts` recopiait le type des paragraphes docx, et sa copie avait dérivé
- [x] `delai` était juste dans les valeurs par défaut et absent du type résolu
- [x] La moitié des essais de `corriger` passaient `ctx` à une aide qui ne le prenait pas
- [x] Une interprétation d'essai n'avait pas la forme qu'elle annonçait

## Contexte

`INF` est la seule aire qui n'avait pas de fiche, et c'est cohérent avec ce qu'elle est :
elle n'exporte rien, elle n'a pas de préfixe de chemin, et on ne la remarque que lorsque
quelque chose manque. Il manquait deux choses, et la semaine écoulée l'a démontré plutôt
qu'argumenté.

Le dépôt annonçait du TypeScript et n'en vérifiait rien. Node retire les annotations sans
les lire : elles étaient donc décoratives, et rien n'empêchait une forme d'en contredire
une autre. La première passe a trouvé six dérives dans le noyau — toutes de la même
famille, une forme tenue à la main à deux endroits qui a divergé en silence.

Et rien ne tournait ailleurs que sur la machine de l'auteur. Trois cent trente essais
existent ; ils ne s'exécutaient qu'à la main, sur un seul système, sur une seule version
de Node.

## Décisions du cadrage

**Un contrôle de types, et le réglage qui le justifie à lui seul.**
`erasableSyntaxOnly` refuse exactement ce que le retrait de types de Node ne sait pas
faire : `enum`, espaces de noms, propriétés déclarées dans les paramètres du constructeur.
La note de runtime nommait ces trois pièges ; ils sont désormais refusés à l'écriture au
lieu d'être découverts à l'exécution, sous la forme d'un module qui ne se charge pas. Le
cas s'est produit deux fois.

**Rien n'est compilé, et rien ne le sera.** `noEmit` n'est pas une précaution, c'est la
nature de l'outil ici : `tsc` vérifie, Node exécute. Le jour où le greffon Zotero
demandera une vraie chaîne de compilation, ce sera une décision d'IHM, pas un glissement
de celle-ci.

**Le contrôleur du journal tourne en premier.** Une fiche que l'outil lit mal fausse tout
ce qu'on croit savoir de l'avancement, et ce mensonge-là est plus coûteux qu'un essai
rouge : on le croit.

**Windows est dans la matrice, et ce n'est pas du zèle.** Trois défauts de la semaine
n'existaient que là — des fins de ligne qui entrent dans le schéma, une base laissée
ouverte qu'on ne peut plus effacer, un chemin devenu `C:\C:\Users\…`. Aucun ne se voit sur
Linux, tous se voient à l'exécution des essais, et c'est la machine de l'auteur.

**Deux versions de Node.** `node:sqlite` est expérimental et a changé de surface ; le
dépôt annonce `>=22.18`. Ne vérifier que la version de la machine de développement ferait
mentir cette annonce.

**Deux dépendances de développement, aucune d'exécution.** `typescript` et `@types/node`
ne partent pas avec le produit. La règle du dépôt — une seule dépendance d'exécution,
`citeproc` — est intacte.

**`citeproc` ne publie pas de types : on déclare ce qu'on en utilise, et rien de plus.**
Tout déclarer donnerait à croire qu'on l'a vérifié. Sans rien déclarer, le module entre
dans le noyau en `any`, et tout ce qu'on en tire cesse d'être vérifié — à commencer par
les endroits où une erreur ne sortirait qu'au moment de rendre une référence.

## La dette prise sciemment

**`noUncheckedIndexedAccess` reste dehors.** Il rend `tableau[i]` de type `T | undefined`,
ce qui est vrai et attrape de vrais débordements. Il rend aussi soixante-quatre sites
fautifs d'un coup. Le reprendre vaut une passe à soi ; l'activer dans la même séance que
sa pose aurait noyé six vraies trouvailles sous soixante-quatre corrections mécaniques.

Écrit ici plutôt que dans le seul fichier de configuration, pour que ce soit une case
et non un réglage qu'on cesse de voir.

## Ce que ce chantier ne fait pas

**Pas d'empaquetage.** Le noyau se lance depuis le dépôt, et c'est suffisant tant qu'il
n'a qu'un utilisateur. La question se rouvrira avec la première coque, qui est ce qu'on
installerait.

**Pas de README.** Il en faudra un, et la question ouverte est à qui il parle — à un
contributeur, ou à quelqu'un qui veut se servir de l'outil. Les deux textes ne se
ressemblent pas, et en écrire un avant d'avoir une coque le condamnerait à être réécrit.

## Le balayage du 19 septembre, et pourquoi il a remplacé une passe

Trois passes de suite avaient trouvé la même forme — le locus, la collation, les fichiers :
**le module tient, c'est ce qui y entre qui manque de garde.** À la quatrième, chercher
encore au hasard aurait été moins utile que de regarder toute la surface d'un coup. J'ai
donc passé les seize commandes avec un argument hostile et noté ce qui sortait.

Six piles d'appels à l'écran. Le dépôt portait pourtant la leçon depuis le début, en tête
d'`entree.ts` et pour le seul cas du fichier d'entrée : « un outil qui jette ses entrailles
n'apprend rien à qui s'en sert, et le corriger à un seul endroit vaut mieux qu'à deux ».

**Un vrai défaut parmi les six.** `citer --page ""` faisait échouer l'écriture sur un CHECK
de la base : la chaîne vide n'est pas `undefined`, donc la version partait avec un locator
vide et un type de locator absent. C'est exactement la famille du `?? "fr"` de la langue,
corrigé une heure plus tôt — **une option laissée vide n'est pas une option absente**, et
`??` ne le voit pas.

Les cinq autres avaient déjà la bonne phrase et pas le bon chemin. `supprimer` ne
rattrapait pas son propre `Introuvable`, pourtant nommé et bien rédigé. `citer --systeme`
levait une erreur anonyme — elle nomme maintenant les systèmes que la base connaît, un refus
qui laisse chercher la bonne valeur se payant en allers-retours. `sauvegarder --depuis`
rendait ENOENT brut. `service --port abc` laissait NaN arriver jusqu'à `listen`. Et `ouvrir`
laissait passer « unable to open database file » sans le chemin ni la cause, pour les seize
commandes qui prennent `--base` — la faute la plus banale de tout l'outil.

**Quinze sur seize, et la seizième est notée plutôt que bâclée.** `--base` sur un chemin qui
n'ouvre pas porte maintenant la bonne phrase en première ligne, et garde sa pile derrière.
La fermer demande le même `catch` dans seize lignes de commande : une substitution mécanique
de cette taille a déjà fait des dégâts dans cette session, et le vrai remède est un point
d'entrée partagé — une case, pas un patch.

## Vérifier le chemin heureux, et ce que ça a rapporté

La case laissée ouverte est fermée : `baseOuSortir` vit dans `entree.ts`, dont c'est la
raison d'être écrite en tête, et les seize commandes passent par lui. La substitution était
sûre parce qu'elle a été vérifiée AVANT d'être faite — les seize appels à `ouvrir` vivaient
tous dans un bloc de ligne de commande, aucun dans du code de bibliothèque. Une substitution
mécanique se prépare ; c'est pour l'avoir oublié plus tôt dans la journée que des fiches ont
été abîmées.

Puis j'ai repassé les commandes sur leur chemin heureux — ce qu'aucun essai ne fait, les
essais portant sur les fonctions et non sur les commandes. La sortie disait **« p. p. 273 »**.

**Le locator porte la page NUE.** « 273 », et `annoncerLocator` ajoute l'étiquette au rendu,
parce que lui seul sait qu'une page s'annonce « p. » et qu'un CFI d'EPUB ne s'abrège pas.
L'import Zotero suit cette convention, le rendu aussi, les essais du rendu aussi. **Le jeu
d'essai ne la suivait pas** : il stockait « p. 273 ». C'est la donnée de référence du dépôt
— ce qu'elle montre s'apprend —, et toute référence qui en sortait doublait son étiquette.
La convention n'était écrite nulle part ; elle l'est maintenant, là où on saisit.

**Et le corriger en a découvert un second, plus grave.** Ni `trouver` ni `chercher`
n'appelaient `annoncerLocator`. Le premier affichait le locator nu ; le second en
réimplémentait la moitié, `typeLocator === "page" ? "p. " : ""`. Un emplacement Kindle et une
position EPUB sortaient donc **sans dire ce qu'ils étaient**, dans les deux commandes de
lecture les plus employées.

C'est mot pour mot la faute que `formes.ts` a été extrait pour empêcher, et son propre
en-tête l'annonce : « écrire p. devant n'importe quoi faisait sortir une position EPUB en
fausse page — une référence qu'aucun lecteur ne pourrait suivre ». La règle avait été mise en
commun ; **deux appelants ne l'avaient jamais adoptée**, et rien ne le disait puisque le cas
de la page, le seul qu'on regarde, sortait juste des deux côtés.

## Deux fautes qui s'annulaient

La suite `tests/commandes.test.ts` est née du constat de la veille : les essais portent sur
des fonctions, jamais sur des commandes. Sept cas, lancés comme un utilisateur les lance —
ce que la commande imprime, son code de retour, et le fait qu'elle refuse sans jeter sa
pile. `baseOuSortir` ne s'éprouve d'ailleurs QUE comme ça, puisqu'il sort du processus.

Reprendre l'ancien code fait tomber quatre des sept. **La cinquième ne tombe pas, et c'est
le détail à retenir.**

Le jeu d'essai stockait « p. 273 » au lieu de « 273 » ; `trouver` affichait le locator nu au
lieu de l'annoncer. Une page en sortait donc « p. 273 » — **juste**. Les deux fautes
s'annulaient exactement dans le seul cas que quelqu'un regarde, et c'est pour ça qu'aucune
des deux n'a été vue. Il a fallu en corriger une pour que l'autre devienne visible.

C'est un argument pour la forme de ces essais autant que pour leur existence : le pendant de
cette suite, dans `jeu-essai.test.ts`, épingle la forme STOCKÉE. Les deux ensemble sont
décisifs ; aucun ne l'est seul, et c'est vrai de toute paire de fautes qui se compensent.

## Le drapeau qui ne répare rien, et qu'il fallait quand même activer

`noUncheckedIndexedAccess` était la dernière dette systématique de cette fiche, avec son
compte : soixante-quatre. Le compte était juste.

**Aucun des soixante-quatre ne cachait de défaut.** C'est le résultat, et il faut le dire
tel quel plutôt que de faire semblant d'avoir trouvé quelque chose : le drapeau ne répare
pas le présent, il interdit pour l'avenir une famille entière — celle qui a mordu le plus
souvent cette semaine.

**Dix-sept étaient dans le code**, et la plupart se prouvaient par une garde trois lignes
plus haut. Un seul demandait à réfléchir, et il m'a d'abord trompé. Dans la temporisation du
client Zotero, `attentes[Math.min(essai, len - 1)]` sur une liste vide donne `attentes[-1]`,
donc NaN, donc un `setTimeout` immédiat — une rafale contre l'API qu'on cherche justement à
ménager. J'ai cru tenir un vrai défaut. **La ligne SUIVANTE renonçait avant de dormir.** La
sûreté venait d'après ; elle vient maintenant d'avant, et la preuve est locale — ce qui est
la vraie correction, puisque personne ne devrait avoir à lire la ligne d'après pour se
rassurer.

**Les quarante-sept autres étaient dans les essais**, et c'est là que le drapeau a rendu
autre chose qu'un coût. Dix faisaient `const [t] = retrouver(…)` : prendre le premier d'une
liste sans jamais dire qu'on en attendait un seul. Un point d'exclamation aurait fait taire
le compilateur sans rien apprendre. `tests/seul.ts` fait taire le compilateur **et renforce
l'essai** — une liste de deux résultats devient un échec au lieu de passer sur le premier
venu. Les 459 essais passent, ce qui démontre au passage que chacune de ces requêtes rendait
bien exactement une ligne.

**Une tentative abandonnée**, notée pour ne pas la refaire : typer les clés du jeu d'essai
par son tableau littéral, pour que `jeu.surlignaje` cesse de compiler. `satisfies` sans
`as const` ne garde pas les clés littérales, `as const` casse le reste du fichier, et le
gain était de sept sites. Revenu en arrière plutôt que de déstabiliser la donnée de
référence du dépôt.

## Les deux derniers arbitrages, le 19 septembre 2026

Ils posaient la même question sous deux formes : **pour qui ce dépôt existe-t-il en dehors
de son auteur ?**

**Le README s'adresse à l'auteur dans six mois**, et il est opératoire. Comment lancer les
seize commandes, où vit la base, ce que veut dire chacun des quatre messages qu'on peut
rencontrer quand quelque chose cloche. Le *pourquoi* vit déjà dans `pilotage/`, dans `docs/`
et dans CLAUDE.md : le répéter là l'aurait fait vieillir en double, et c'est toujours la
copie qu'on oublie de corriger.

Il ne décrit donc **pas** le produit à un chercheur qui le découvrirait. Ce document-là
suppose quelque chose d'installable, et rien ne s'installe encore : l'écrire maintenant
serait promettre une porte qui n'existe pas.

**Version 0.1.0, avec un journal des changements** — la discipline sans la distribution. Un
numéro rend les migrations datables et ne promet rien à personne ; le paquet attendra un
premier utilisateur qui ne soit pas l'auteur, et il faudra d'abord régler la dépendance
`git+` vers `pilote`, que TIERS.md note désormais.

Le journal dit aussi **ce qui n'y est pas**, ce qui est la moitié utile d'un premier
numéro : la mémorisation, l'import depuis une liseuse, l'océrisation et la fusion de
passages sont cadrés et pas écrits.

**Une limite de l'environnement, notée pour ne pas la reprendre pour un défaut.**
L'étiquette `v0.1.0` est posée en local et n'a pas pu être poussée : le mandataire qui sert
cet environnement rend 403 sur `refs/tags`, alors qu'il accepte la poussée d'une branche.
Le commit qu'elle désigne est sur `dev` ; l'étiquette se pousse depuis une machine
ordinaire.

## Rouge pendant cinq poussées, et la leçon n'est pas de code

L'intégration continue posée par ce chantier a fait son travail dès le premier jour ; je
ne l'ai pas lue. Cinq poussées rouges de suite, découvertes parce que l'auteur l'a dit.
Une vérification qu'on ne regarde pas coûte le prix d'une vérification et rend le service
d'aucune — pire, elle rassure.

Deux causes distinctes se cachaient derrière ce rouge, et leur différence de nature est
l'argument de toute la fiche.

**`npm test` ne vérifiait pas les types.** Node les retire pour exécuter : une faute de
types laisse les essais verts et ne se voit que si l'on pense à lancer le contrôle
séparément. C'est la même forme que tout ce que cette session poursuit — un état faux qui
ne produit pas une erreur mais un SILENCE. `pretest` lance maintenant `typecheck` :
trois secondes, et « les essais passent » veut enfin dire ce qu'il annonce. Vérifié en
injectant une faute de types dans un fichier d'essai, laquelle arrête bien la suite.

**Et un vrai défaut du produit, que seul Windows pouvait montrer** — l'éditeur d'`oceriser`,
deux fois de suite. Le détail est dans OCR-1 ; ce qu'il prouve est ici : « Windows est dans
la matrice, et ce n'est pas du zèle » était une décision juste, et la machine qu'on n'a pas
sous la main est le seul lecteur sans indulgence pour ce qu'on croit savoir de son système.


## L'empaquetage, différé le 20 septembre, et pourquoi

La question était enfin posable : il y a un écran complet à empaqueter, et l'on sait ce qu'il
lui faut — une base, un port de boucle locale, un verrou, un exécutant d'océrisation désigné
au lancement. Electron ou lanceur, les deux se défendaient.

**Elle reste ouverte, et le motif est meilleur que la réponse.** Ce qui n'est pas encore
réfléchi, c'est l'organisation visuelle des écrans, le portage, la compatibilité Zotero,
l'extraction des citations, le cheminement et la façon dont on travaille vraiment avec. Un
paquet ne fige pas seulement une distribution : il fige une FORME. Empaqueter quatre écrans
dessinés un par un, c'est promettre cette organisation-là à qui l'installera, et la défaire
ensuite coûte plus cher que de ne l'avoir pas promise.

C'est le même raisonnement que celui déjà écrit ici pour le README destiné à un chercheur :
« ce document-là suppose quelque chose d'installable, et rien ne s'installe encore : l'écrire
maintenant serait promettre une porte qui n'existe pas. » Le paquet est cette porte.

**Ce que la question a quand même rendu.** Une contrainte précise, à retenir pour le jour où
elle se reposera : l'écran d'océrisation demande un exécutant au lancement, et aujourd'hui
l'utilisateur doit trouver tesseract et écrire un JSON. C'est le seul point où un paquet
apporterait autre chose qu'une commodité — il peut embarquer un exécutant par défaut, ce
qu'un lanceur ne fait pas tout seul. Ça ne tranche pas entre les deux formes, mais ça dit sur
quoi la comparaison portera.


## Monter Ibid, le 21 septembre, et les vingt-six copies d'un drapeau mort

L'arbitrage différé la veille se tranche par une contrainte, pas par une préférence : **on
ne paie ni Apple ni Microsoft pour l'instant.** Ça retire Electron et le lanceur signé d'un
coup — un `.dmg` non notarisé et un `.msi` non signé s'installent en passant par des écrans
qui disent que le logiciel est dangereux, ce qui est pire que pas de paquet du tout. Node
SEA tombe avec, pour une autre raison : il exige un bundle JavaScript unique, donc un
empaqueteur, donc une étape de construction — que ce dépôt refuse explicitement.

**Reste ce qui était déjà vrai sans qu'on l'écrive.** Mesuré sur une machine nue : une
seule dépendance d'exécution, `citeproc`, 972 ko, 2,3 Mo avec son arborescence, aucune
construction, et toutes les commandes plus la coque qui partent. Le public visé — un
chercheur qui a déjà installé Zotero, souvent Pandoc, parfois LaTeX — sait cloner et taper
`npm install`. Le README dit donc maintenant les quatre lignes, et dit **pourquoi il n'y a
pas d'installeur**, là où la question se pose plutôt que dans une fiche qu'on ne lit pas.

Ce qui répond aussi à la question laissée ouverte plus haut — « à qui il parle, à un
contributeur ou à quelqu'un qui veut se servir de l'outil ». Aux deux, et sans se
dédoubler : la porte existe désormais, donc la décrire ne promet plus rien de faux.

**Et en mesurant, le défaut.** Vingt-quatre scripts de `package.json` et deux harnais
d'essais passaient `--experimental-sqlite`. Node 22.18 — le plancher que le dépôt
annonce — a été téléchargé et lancé pour de bon : `node:sqlite` s'y charge sans drapeau,
et le TypeScript s'y dépouille sans le sien. Les vingt-six copies portaient donc une
connaissance fausse depuis le premier jour du plancher.

**Un drapeau expérimental devenu inutile n'est pas inerte.** C'est tout l'intérêt du cas.
Node ne l'ignore pas quand il le retire : il sort sur « node: bad option », avant
d'exécuter une ligne. Le jour venu, les vingt-quatre commandes meurent ensemble, sur un
message qui nomme Node et pas Ibid, chez quelqu'un dont `engines: >=22.18` invite
précisément la version récente qui vient de le retirer. Autrement dit : la décision de
n'avoir pas d'installeur — se reposer sur le Node de l'utilisateur — rend cette fragilité
structurelle, et c'est en prenant la décision qu'on l'a vue.

C'est encore la forme que cette session poursuit partout, prise à l'envers : d'habitude
une entrée fausse produit un silence ; ici une entrée devenue inutile produira un jour un
refus total, et entre les deux il n'y a rien qui prévienne. Deux essais tiennent la place —
l'un ouvre `node:sqlite` sans drapeau sur la machine qui tourne, et l'intégration continue
en fait tourner une au plancher exactement ; l'autre relit `package.json`. Vérifiés en
remettant le drapeau dans un script : l'essai tombe en le nommant. Les 921 essais passent
sur 22.22 comme sur 22.18, sans aucun drapeau.


## La porte décrite, et la branche qui ne l'a pas

Le README venait d'être écrit ; `npm start` a répondu « Missing script » sur la machine de
l'auteur, vingt minutes après. Le script existait. La copie était sur `main`.

**`main` a quatre-vingt-deux commits de retard sur `dev`**, et c'est `main` que `git clone`
donne. Les quatre lignes d'installation promettaient donc un Ibid qui s'installe, démarre,
et n'a pas ce que le fichier décrit — le pire des trois états, puisque les deux premiers
succès font croire au troisième. Le même retard est ce qui dément déjà les trois fiches
`livré` à l'écran du journal : la cause est une, la conséquence se voit à deux endroits.

Les lignes ont dit `-b dev` pendant une journée, et disaient pourquoi. C'était un
pansement honnête, pas le remède : le remède était que `main` reçoive ce travail, ce qui
se décide et ne se fait pas en passant. Décidé le 22 septembre au soir — `main` avance de
quatre-vingt-dix-huit commits, sans fusion ni rebasage, et le pansement est retiré.

**Ce qui s'éprouve là-dedans, et ce qui ne s'éprouve pas.** La topologie des branches, non :
aucun essai ne tourne sur une branche pour en juger une autre. La forme, oui — un essai
relit le README, relève toute commande qu'il montre et exige qu'elle existe dans les
scripts. Vu depuis `main`, c'est exactement ce qui manquait : le README y nomme une
commande absente, et rien ne le dit. Vérifié en retirant `start` : l'essai tombe en le
nommant.


## Le 22 septembre — vingt-deux lecteurs d'options, et le même trou dans chacun

Une passe sur la porte des éditions écrite la veille, et le défaut n'était pas dans la
porte.

`citer --texte --langue fr` enregistrait une citation dont le TEXTE était « --langue », et
annonçait que tout allait bien. La faute de frappe est banale — on oublie une valeur, on
tape deux options de suite — et son effet est d'écrire du faux dans la base sous les
félicitations de la commande. `--langue` en dernière position ne rendait rien du tout,
donc le défaut s'appliquait : une citation grecque entrait en français, sans un mot.

**Vingt-deux copies d'une ligne de cinq mots**, la même dans chaque commande : la valeur,
c'est « le mot d'après », quel qu'il soit. C'est la famille que ce dépôt poursuit depuis
le premier jour — une entrée fausse qui ne produit pas une erreur mais un SILENCE — et
c'était la porte par laquelle passent toutes les autres.

Un seul lecteur, dans `entree.ts` dont c'est la raison d'être écrite en tête. Il refuse la
valeur qui est une option, refuse l'option en dernière position, et lit `--option=valeur`
— qui est à la fois ce que les gens tapent et l'issue pour une valeur qui commence
vraiment par deux tirets.

**La substitution a été préparée**, et c'est ce que la session a appris à ses dépens. Les
vingt-deux sites ont été relevés, leurs options de valeur séparées de leurs drapeaux par
un relevé mécanique, et deux cas sortaient du lot : `--sans-source`, lu comme une valeur
alors que c'est un drapeau — il aurait été refusé dès qu'une option le suit, c'est-à-dire
toujours —, et `--csl` de `reconnaissance`, qui prend une clé OU rien. Le second a donné
une règle : une option ne devient facultative que parce que quelqu'un l'a décidé pour
elle, jamais parce que le lecteur est indulgent.

Le contrôle de types a rattrapé les quinze imports manquants, un par un, ce qui est
exactement le service qu'on attendait de lui en le posant. Et les vingt-deux commandes ont
été lancées pour de bon après coup, y compris les sept qu'aucun essai ne couvre.


## La suite de la passe, le même jour : ce que « rien » voulait dire

Le lecteur d'options réparé le matin ne couvrait que la moitié du problème. L'autre moitié
s'est vue en tapant `rendre --stlye chicago "Chante"` : la commande cherchait
**« chicago Chante »** et répondait « rien ». `chercher --lange fr` cherchait « fr ».

Cinq commandes sur vingt-cinq refusaient une option inconnue. Les vingt autres la
SAUTAIENT, et sa valeur tombait dans les mots de la requête. La réponse est vide, elle est
plausible, et rien ne distingue « votre citation n'y est pas » de « votre option est mal
tapée ». C'est l'invariant 7 pris à revers : ce qui est donné pour une liste l'est
intégralement — mais d'une question qu'on n'a pas posée. Et le commentaire d'`AVEC_VALEUR`
dans `rechercher.ts` décrivait la moitié de ce défaut depuis le premier jour, pour le cas
inverse.

**Le drapeau valué est le même silence, par l'autre bout.** `--ecrire=oui` passe le
contrôle des options — le nom est connu — puis n'est vu par personne, un drapeau se lisant
par présence. La commande annonce donc ce qu'elle FERAIT à qui vient de demander qu'elle
le fasse. Et `--ecrire=non` donne le même résultat, ce qui est la pire des coïncidences :
l'un des deux avait raison par accident. Refusé plutôt qu'interprété — « oui », « non »,
« true », « 0 », aucune réponse ne vaut mieux que de dire que la question ne se pose pas.

**Ce que la substitution a appris, et que le relevé statique n'avait pas vu.** Deux
familles d'options sont lues INDIRECTEMENT — `adresseDemandee` en lit cinq,
`texteEntrant` deux — et ne figuraient dans aucune liste. Les essais les ont trouvées en
deux échecs : `ranger --liste` et `oceriser --page`. Elles sont nommées une fois, à côté
des fonctions qui les lisent, et la couture de la coque, qui tenait sa propre copie des
cinq champs d'adresse, lit la même. Sans ça, le jour où l'adresse gagne une option, une
porte sur deux la refuse — et le refus est d'autant plus déroutant que l'option EXISTE.

**Vérifié dans les deux sens.** Un garde trop large ferme la porte à qui n'a rien fait de
mal : les trente combinaisons documentées au README ont été lancées, aucune n'est refusée.
