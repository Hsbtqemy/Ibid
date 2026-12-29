# ibid

Une base de citations pour les humanités. L'unité première est la **citation**, pas le
document — c'est ce qui la distingue de Zotero, qui gère les sources, et de Readwise, qui
garde des surlignages sans appareil critique.

> *ibid.*, pour *ibidem* : « au même endroit ». C'est la note qu'on écrit quand la
> référence est celle d'avant — le mot le plus court du métier, et celui qui suppose
> qu'on sait de quoi on parlait. Le projet s'appelait Sitacion jusqu'au 19 septembre 2026 ;
> une base nommée `sitacion.db` se renomme `ibid.db`, et les commandes le disent plutôt
> que d'en créer une vide à côté.

> Ce fichier est opératoire. Il dit **comment on s'en sert**, pour le jour où l'on rouvre
> le dépôt après trois semaines. Le *pourquoi* vit ailleurs : les décisions dans
> `pilotage/`, les raisonnements longs dans `docs/`, les règles du dépôt dans `CLAUDE.md`.

## Monter Ibid sur une machine

Node 22.18 ou plus récent, et rien d'autre à installer que les dépendances :

```
git clone https://github.com/Hsbtqemy/Ibid.git
cd Ibid
npm install
npm start                      # l'écran, sur la boucle locale
```

`main` porte ce que ce fichier décrit ; le travail en cours vit sur `dev`. Ces quatre
lignes ont dit `-b dev` pendant une journée, parce que `main` avait alors quatre-vingt-dix-
huit commits de retard : un mode d'emploi qui décrit une porte que la branche par défaut
n'ouvre pas donne un Ibid qui s'installe, démarre, et n'a pas ce qu'on vient de lire.

`npm install` tire **une seule dépendance d'exécution**, `citeproc` — moins d'un
mégaoctet, sans dépendances propres. Tout le reste est Node.

Le noyau tourne en TypeScript **sans compilation** — Node retire les annotations
lui-même. Il n'y a donc pas d'étape de construction, et `npm run typecheck` est un
contrôle, pas un préalable.

**Aucun drapeau expérimental n'est passé à Node**, et c'est voulu : un drapeau devenu
inutile n'est pas inerte, Node sort sur `bad option` le jour où il le retire. Ce qu'Ibid
demande, `engines` le dit une fois et l'intégration continue le vérifie au plancher.

**Il n'y a pas d'installeur.** Pas de `.dmg`, pas de `.msi`, pas d'icône dans le dock :
signer un logiciel coûte un compte développeur chez Apple et un certificat chez
Microsoft, et ce n'est pas ce qu'on achète en premier. Ibid se monte donc comme ci-dessus,
par quelqu'un qui a Node — un chercheur qui a déjà installé Zotero et Pandoc en est
capable, et c'est le public que ces quatre lignes visent. Un installeur signé reste
possible plus tard ; rien dans le code ne l'empêche, et rien ne l'attend.

## La base

Toutes les commandes prennent `--base FICHIER`, et retombent sur `ibid.db` dans le
dossier courant. Elle se crée toute seule au premier usage : chaque commande applique les
migrations qui manquent avant de travailler.

```
npm run migrer -- ma-base.db          # créer ou mettre à jour, sans rien d'autre
npm run sauvegarder -- --vers s.json  # tout sortir dans un JSON lisible
npm run sauvegarder -- --depuis s.json --base neuve.db
```

La sauvegarde refuse d'écrire sur une base, et la relecture exige une base vide :
restaurer, c'est retrouver un état, pas en mélanger deux.

## Saisir et retrouver

```
npm run citer -- --sans-source --langue grc --texte "Μῆνιν ἄειδε, θεά"
npm run citer -- --sans-source --texte "Je descendis hier au Pirée" --role translation \
                 --oeuvre "La République" --oeuvre-tri "République, La" --auteur "Platon"
npm run citer -- --sans-source --systeme book-line --composantes "1 1" --jusqu-a "1 7" \
                 --libelle "Il. I, 1–7" --texte "…"
npm run trouver -- "ἄειδε"
npm run voir -- --trouve "ἄειδε"          # tout ce qui pend d'une citation, en un endroit
npm run chercher -- --texte "mimèsis" --tag ID --collection ID --langue grc
npm run chercher -- --auteur "Platon"                # toutes ses œuvres
npm run chercher -- --oeuvre "La République"         # cette œuvre seule
npm run chercher -- --traducteur "Émile Chambry"     # ses traductions, dans ses mots
npm run chercher -- --systeme stephanus --composantes "514" --jusqu-a "541"   # livre VII, dans l'ordre
npm run chercher -- --a-verifier                     # ce qu'une machine a lu, à relire
npm run chercher -- --claim "mimèsis"                # par ce qu'elle a servi à établir
npm run chercher -- --role translation --autorite own   # mes traductions personnelles
```

Le texte peut venir de `--texte`, de `--fichier chemin`, ou de l'entrée standard — le
troisième est le bon pour une longue phrase accentuée, que `cmd` rend pénible à passer en
argument.

**Une option donnée sans valeur est refusée, pas avalée.** `--texte --langue fr` ne fait
pas entrer une citation dont le texte est « --langue » : la commande s'arrête et le dit.
Pour une valeur qui commence vraiment par deux tirets, la forme collée : `--texte=--ceci`.
Les deux écritures disent la même chose partout — `--tag=mimèsis` restreint autant que
`--tag mimèsis`.

**Une option mal tapée est refusée par toutes les commandes**, et c'est ce qui rend « rien »
digne de foi : sans ça, `rendre --stlye chicago "mimèsis"` cherchait « chicago mimèsis » et
répondait « rien pour… ». Un drapeau, lui, ne prend pas de valeur : `--ecrire`, jamais
`--ecrire=oui`, qui n'était vu par personne.

**Le locator se donne NU** : `--page "273"`, jamais `--page "p. 273"`. L'étiquette s'ajoute
au rendu, qui seul sait qu'une page s'annonce « p. » et qu'une position EPUB ne s'abrège
pas ; stockée ici, elle sortirait deux fois. La commande refuse et montre le doublon.

**La langue est une ÉTIQUETTE, pas un nom.** `--langue grc`, jamais `--langue "Grec
ancien"` : l'étiquette décide du sens d'écriture, de la collation et de ce qu'une recherche
par langue rend, donc deux orthographes font deux langues. La forme est contrôlée ; la
langue elle-même ne l'est pas — `hbo`, `xcl`, `akk` passent, et la première fois qu'une
base voit une étiquette qu'ICU ignore, elle le signale une fois.

**Ce que le texte EST se dit à la saisie.** `--role translation` : sans lui toute citation
entre comme l'original de son passage, et entrer d'abord une traduction est le cas
courant. `--oeuvre` et `--auteur` sont ce qui donne à la citation ses niveaux dans un index
locorum ; `--oeuvre-tri` décide de sa place — sans elle « La République » se range sous L.
L'écran demande maintenant les mêmes cinq champs.

**Une adresse porte ses rangs séparément.** `--composantes "514 a"`, jamais `"514-a"` ; un
intervalle se dit par `--jusqu-a`, jamais par un tiret dans une composante — la commande
le refuse et dit pourquoi. Le tiret reste permis dans une composante purement textuelle,
`a-b` ou `p-oxy` : ce qui est refusé, c'est la composante qui a l'AIR numérique et se
rangerait comme du texte.

## Corriger, classer, ranger, supprimer

```
npm run corriger -- --trouve "un morceau du texte" --texte "le texte recoupé"
npm run mettre-en-forme -- --trouve "…" --italique "Cratyle"   # ou --gras, --je-souligne, --surligne
npm run classer -- --tag "mimèsis" --trouve "…"        # poser un tag
npm run classer -- --promouvoir "mimèsis" --sous "rhétorique"
npm run ranger -- --dans "chapitre II" --trouve "…"    # un usage dans une collection
npm run ranger -- --usages --trouve "…"                # où elle est déjà citée
npm run ranger -- --retirer IDENTIFIANT --ecrire       # défaire un rangement
npm run dossiers -- --creer "République" --sous "Platon"   # un dossier, emboîté
npm run dossiers -- --ranger "Platon > République" --trouve "…"   # y ranger une citation
npm run dossiers -- --liste                            # l'arbre, avec ses comptes
npm run versionner -- --trouve "…" --langue fr --texte "…" --traducteur "Émile Chambry"
npm run supprimer -- --trouve "…"                      # annonce
npm run supprimer -- --trouve "…" --ecrire             # et fait
```

**Une collection se désigne pareil partout** — `chercher --dans`, `rendre --collection`,
`passages --collection`, `reviser --creer --collection` — par son libellé, son identifiant,
ou un fragment qui n'en désigne qu'une ; sinon la commande refuse en nommant les
candidates. Se tromper de chantier, c'est écrire dans le mauvais chapitre.

Les commandes qui détruisent annoncent d'abord et n'agissent qu'avec `--ecrire`. Celles
qui ne touchent qu'à des données dérivées — `indexer` — agissent tout de suite.

## Zotero

```
export IBID_ZOTERO_KEY=…                    # seulement pour l'API web
npm run reconnaitre -- --bibliotheque 2979700   # lire et rendre compte, sans rien écrire
npm run importer -- --bibliotheque 2979700              # annonce
npm run importer -- --bibliotheque 2979700 --ecrire     # et écrit
npm run importer -- --bibliotheque 2979700 --ecrire --rapide
npm run importer -- --disparues                 # ce qui n'est plus dans sa bibliothèque
```

Zotero ouvert, l'API locale répond et la clé est inutile ; fermé, le client bascule sur
l'API web et la réclame. **Rien n'est jamais écrit dans Zotero.**

`--rapide` reprend au compteur de la dernière lecture : la seconde exécution ne coûte
qu'un aller-retour. En échange elle ne peut rien dire de ce qui a **disparu** — d'où le
défaut inverse, et le rappel daté qu'affiche l'import.

Un numéro de bibliothèque entré de travers se répare avec `npm run oublier`.

## Une édition que Zotero ne connaît pas

Une photocopie faite en salle de lecture, un tiré à part, une édition ancienne qu'aucune
notice ne couvre. Elle se nomme ici, et les deux portes de saisie la prennent.

```
npm run editions                                       # celles qu'on a
npm run editions -- --nommer "Photocopie, salle Labrouste" --de "La République"
npm run editions -- --decrire "Mille plateaux" --lieu Paris --editeur Minuit --date 1980
npm run editions -- --decrire "Mille plateaux" --auteurs "Deleuze, Gilles ; Guattari, Félix"
npm run citer -- --edition "Photocopie, salle Labrouste" --langue grc --texte "…"
npm run versionner -- --trouve "…" --edition "Photocopie" --texte "…" --langue fr
```

L'édition se donne par son **libellé**, entier ou par un fragment — un fragment qui en
désigne deux refuse en les nommant. L'œuvre suit : une citation entrée avec une édition
rattachée à « La République » est de La République, sans qu'on le redise.

**Ce qui vient d'une notice Zotero porte `[Zotero]` dans la liste, et son libellé ne se
reprend pas ici** : il se recalcule depuis le cache à chaque import, donc un nom donné à
la main tiendrait jusqu'au prochain `npm run importer`, puis disparaîtrait sans rien dire.
C'est l'invariant 4. Le corriger dans Zotero, et réimporter.

Une édition nommée à la main aujourd'hui et rapatriée de Zotero demain feront deux lignes
pour un même livre. Les rapprocher est une fusion, et la fusion n'est pas écrite.

## Citer pour de bon

```
npm run styles -- --liste                       # les styles installés dans Zotero
npm run rendre -- "mimèsis" --style "chicago-note-bibliography"
npm run rendre -- "mimèsis" --docx citations.docx
npm run rendre -- "mimèsis" --latex citations.tex   # puis : lualatex citations.tex
npm run rendre -- "mimèsis" --profil francais-insecables
```

Le fichier LaTeX dit les mêmes paragraphes que le docx — bloc, note, appel avant la
ponctuation, index des passages cités — et se compile avec **LuaLaTeX**, deux fois s'il
porte un index. La note y est le texte que le style a produit : LaTeX n'a pas de champ
Zotero à garder à côté.

Un profil règle ce qui s'applique **au rendu** : espaces avant les signes doubles et pour
quelles langues, seuil de bloc, isolants bidi, place de l'appel de note. Jamais au texte —
`text_raw` ne bouge pas.

## Océriser une page qu'on ne peut pas emporter

En salle de lecture, devant un ouvrage qui ne sort pas. On photographie la page, et c'est
tout ce qu'on emporte.

```
npm run oceriser -- --executant outils/ocr/moteurs/ibid-ocr.json --langue de --image page514.jpg
npm run oceriser -- … --oeuvre "La République" --auteur "Platon" --edition "Belles Lettres"
npm run oceriser -- … --image page514.jpg --lignes 3-5 --ecrire
npm run oceriser -- … --image page514.jpg --rediger --ecrire --page 514
```

`ibid-ocr.json` branche RapidOCR et Tesseract, et choisit l'un ou l'autre d'après la
langue. Les deux s'installent à part : le guide est dans
[`outils/ocr/moteurs/LISEZMOI.md`](outils/ocr/moteurs/LISEZMOI.md). Tout autre programme
qui respecte le contrat se désigne de la même façon.

Un seul mouvement : la page est lue, le texte proposé s'affiche numéroté, on choisit le
passage, on le corrige, on l'enregistre. `--rediger` ouvre le texte dans `$VISUAL` ou
`$EDITOR` — on y coupe le passage et on y corrige ce que la machine a mal lu ; **cette
correction EST la relecture**. L'image ne reste pas : ni quand ça réussit, ni quand ça
échoue, ni quand on renonce.

> Si votre éditeur ne bloque pas — `code`, et quelques autres —, il lui faut son option
> d'attente (`code --wait`). Sans elle il rend la main aussitôt : la commande s'en aperçoit
> et refuse, plutôt que d'enregistrer la page entière comme si vous l'aviez choisie.

L'œuvre, son auteur, l'édition et le rôle se donnent ici comme à la saisie — c'est la
porte où l'œuvre est le plus évidente, puisqu'on photographie un ouvrage qu'on a sous les
yeux. L'édition se désigne par son **libellé**, comme partout ailleurs.

`--langue` n'a pas de défaut, et c'est la seule option qui n'en a pas : aucun moteur ne
devine, et celui qui suppose se trompe sans le dire.

Plusieurs `--image` font un lot, dans l'ordre de lecture. **Une page qui tue le moteur** —
un JPEG tronqué, une image trop grande pour sa mémoire — **ne perd pas les autres** : le
lot repart page par page, l'échec est nommé sur sa page, et le reste passe.

Écrire exige de choisir. Une page porte son en-tête, sa pagination, ses appels de note et
souvent la fin du paragraphe d'avant : enregistrée telle quelle, elle donne une citation
qu'on ne peut pas citer. `--tout` existe pour le cas où la page EST le passage, en le
disant.

**Un contrat, pas un moteur.** Un exécutant est un fichier JSON qui dit comment invoquer
un programme — un binaire local, un conteneur sur un serveur à soi, l'océrisation intégrée
d'un téléphone :

```json
{ "nom": "tesseract-local", "commande": ["ocr-ibid"], "langues": ["grc", "la", "fr"] }
```

`langues` est en étiquettes BCP 47 comme le reste de la base, pas dans les codes du moteur
— c'est à l'exécutant de traduire. Un exécutant qui fait sortir les pages de la machine le
déclare par `"distant": true`, et il faut alors le dire à chaque fois : jamais un repli
automatique.

**Ce qui en revient est marqué « à vérifier ».** Un texte océrisé est fidèle à ce qu'une
machine a cru lire, pas à la source. La marque se voit partout — recherche, écran, rendu —
et se lève en corrigeant le texte, ou par `corriger --relu` pour ce qu'on accepte tel quel.

## Mémoriser

```
npm run reviser                                 # ce qui est dû, et le recto de la première
npm run reviser -- --carte ID --verso           # retourner
npm run reviser -- --carte ID --note bien       # encore · difficile · bien · facile
npm run reviser -- --reglage                    # le paramétrage de FSRS
npm run reviser -- --retention 0.85 --paliers "1,10,25"
```

Trois gestes séparés plutôt qu'une boucle interactive : chacun est rejouable, et une
séance interrompue ne l'est jamais au milieu d'un état en mémoire.

Cinq modes de révision, et l'ancrage n'est pas le même pour tous — un texte à trous pend
d'une version, un thème pend d'un usage, une confrontation de deux versions. `text_raw` ne
bouge jamais : un masque qui pointe sur un texte corrigé se déclare périmé, et la carte
attend qu'on le refasse au lieu d'interroger les mauvais mots.

Le paramétrage vit **dans la base** et non dans un fichier de profil : les vingt-et-un
paramètres se réentraînent sur l'historique de ce corpus-là, et appliqués à un autre ils
ne veulent rien dire. Les changer ne réécrit aucune carte — seules les révisions à venir
suivent le nouveau réglage.

Poser des cartes — par lot pour les trois modes qui se déduisent de la citation, un geste
pour les deux qui se décident :

```
npm run reviser -- --creer quote_to_source --collection ID          # annonce
npm run reviser -- --creer quote_to_source --collection ID --ecrire
npm run reviser -- --creer cloze --version ID                       # propose un masque
npm run reviser -- --creer cloze --version ID --trous "23-27" --ecrire
npm run reviser -- --creer version_confrontation --version ID --contre ID --ecrire
```

Un masque ne survit pas à une correction, et il ne se replace pas tout seul : les mots ont
bougé. La carte se déclare périmée, refuse de se présenter, et attend qu'on la redécoupe —
`--trous` sur une carte existante refait le masque et la remet en jeu, sans toucher à son
histoire de révision. `--reprendre` lève une mise de côté faite à la main.

Une carte qui ne peut pas se présenter n'éteint pas la séance : elle est enjambée, nommée,
et la suivante s'affiche.

Le masque se propose — les mots longs, un sur cinq au plus, jamais deux de suite — et se
confirme. Pas de dictionnaire ni de liste de mots vides : la longueur suffit là où le
domaine va, « le », « τὸ », « γὰρ », « in », « ad » étant courts et ce qui porte le sens
étant long. C'est une régularité, pas une loi, et c'est assez pour une proposition.

## L'écran

```
npm run coque -- --base ma-base.db
npm start -- --base ma-base.db        # le même, pour qui arrive sans la liste
```

Quatre écrans : **citer** — chercher, lire, copier —, **saisir** — entrer une citation,
avec sa langue, sa page et son adresse dans l'œuvre —, **océriser** — la photo d'une page,
le texte que la machine en tire, le passage qu'on y coupe — et **réviser**, qui sert les
cartes dues, les retourne et prend la note. Les trois derniers écrivent dans la base ; le
service accepte donc `POST`, sur l'API seulement, avec les mêmes quatre gardes et un
plafond de corps.

```
npm run coque -- --base ma-base.db --executant outils/ocr/moteurs/ibid-ocr.json
```

**L'écran d'océrisation demande un exécutant**, donné au lancement comme la base : c'est un
programme qu'on invoque, et le désigner depuis une page servie reviendrait à laisser cette
page lancer ce qu'elle veut. Sans lui, les trois autres écrans marchent et celui-là dit ce
qui manque. La page reste sous les yeux pendant qu'on coupe le passage — affichée par le
navigateur, depuis le fichier choisi : côté service, elle ne survit pas à la lecture.

L'écran de saisie ne dit pas « enregistré » : il relit la citation depuis la base et
montre ce qui y est entré, **clé de tri comprise — celle de l'adresse et celle de
l'œuvre**. C'est la seule chose qui distingue une
adresse qui s'ordonnera comme on l'espère d'une adresse qui s'ordonnera après tout le
reste — le libellé, lui, est impeccable dans les deux cas. Les sources qu'il propose sont
celles que le cache local tient déjà : rapatrier depuis Zotero demande le réseau et reste
`npm run importer`.

Un service sur la boucle locale, qui imprime une adresse portant le jeton de la session.
Elle ne vaut que pour elle et s'éteint avec le service. Une seule coque par base à la
fois : un verrou à côté du fichier le garantit, et dit où est l'autre.

**Les commandes, elles, restent libres** pendant que l'écran est ouvert — `indexer`,
`importer`, `sauvegarder` sont justement ce qu'on lance sans vouloir tout fermer. Une
commande est le noyau, et le noyau est l'écrivain ; deux écritures qui se croisent
s'attendent.

## Le greffon Zotero

```
npm run greffon
```

Assemble `construit/ibid-<version>.xpi`, à installer dans Zotero 8 ou suivant : Outils →
Greffons → roue dentée → Installer depuis un fichier. Le greffon embarque le noyau tel
quel ; rien ne demande Node chez qui l'installe.

Il ajoute deux choses à Zotero. **Outils → Recueillir mes annotations dans Ibid** lit la
bibliothèque de l'intérieur — sans l'API locale, sans clé —, annonce ce qui entrerait, et
écrit si on confirme. Une réimportation ne double rien, et un document mis à la corbeille
garde ses citations. **Une section « Ibid »** dans le panneau d'un document liste, dans
l'ordre du livre, les citations qu'Ibid en tient.

La base est `ibid.db` dans le dossier de données de Zotero, ou celle que nomme la
préférence `extensions.ibid.base`. Les commandes s'en servent avec `--base`. Le greffon
pose le même verrou que l'écran : l'un des deux à la fois sur une même base. Après un
plantage de Zotero, le greffon reprend de lui-même le verrou laissé sur la base du dossier
de données ; sur une base nommée par la préférence, il le respecte et nomme le fichier à
effacer.

Zotero doit être relié à un compte zotero.org : la bibliothèque porte dans Ibid le numéro
de ce compte, le même que `npm run importer -- --bibliotheque` emploie.

## L'appli de bureau (à l'essai)

```
npm run appli                                   # pour cette machine, dans construit/
npm run appli -- --installeur                   # et le fichier à installer : .dmg, .exe ou .deb
node coques/bureau/eprouver.ts construit/…/Ibid # la lance sur une base jetable et la conduit
```

Les mêmes écrans dans leur propre fenêtre, sans Node ni terminal chez qui s'en sert. Au
premier lancement, l'appli propose de créer une base ou d'en ouvrir une ; ensuite, elle
rouvre la dernière. Fermer la fenêtre quitte et rend la base. L'océrisation n'y est pas
encore branchée.

**La saisie rapide.** Copier un passage dans n'importe quel logiciel, presser Ctrl+Maj+Y
(Cmd+Maj+Y sur Mac) : une petite fenêtre s'ouvre, le texte dedans, avec le livre et la langue
de la dernière saisie à la main. Ibid doit être ouvert. Le presse-papier n'est lu qu'à ce
moment-là. Le raccourci se coupe dans le menu Fichier ; sous Linux avec Wayland il peut ne
pas répondre, et « Saisie rapide » reste dans ce menu.

**L'appli n'est pas signée.** Sous Windows, SmartScreen affiche « Windows a protégé votre
ordinateur » : « Informations complémentaires », puis « Exécuter quand même ». Sur un Mac, elle est bloquée la
première fois : Réglages Système → Confidentialité et sécurité → « Ouvrir quand même ». Une
appli Mac s'assemble sur un Mac, ou ailleurs avec `rcodesign` désigné par la variable
`RCODESIGN`.

**Les mises à jour.** « Vérifier les mises à jour… » est dans le menu Ibid sur Mac, dans le
menu Aide ailleurs. L'appli le fait aussi au lancement, une fois par jour au plus ; « Vérifier
au lancement » le coupe. Elle demande à GitHub quelle est la dernière version publiée, et
n'envoie rien d'autre. Un bandeau en haut de la fenêtre annonce la nouvelle version ; après un
oui, elle télécharge l'installeur, vérifie son empreinte, se
remplace et se rouvre. Sous Linux, elle ouvre le paquet : l'installer demande un mot de passe.
Si un Mac refuse le remplacement, elle ouvre le disque, et il reste à glisser l'appli.

**Publier une version** : monter le numéro dans `package.json` et dater `CHANGELOG.md`, puis
lancer le workflow `appli` en cochant « brouillon ». GitHub fabrique et essaie les installeurs,
et les dépose dans un brouillon de version. Personne ne se la voit proposer avant que le
brouillon soit publié. Quand GitHub n'a pas de Mac libre, le `.dmg` manque au brouillon : le
fabriquer sur un Mac, au même commit, avec `npm run appli -- --installeur`, et l'y ajouter
avant de publier, sans changer son nom.

## Les surlignages d'une liseuse

```
npm run relever -- --clippings "My Clippings.txt"
npm run relever -- --kobo KoboReader.sqlite
```

Lit un fichier de liseuse et rend compte de ce qu'il porte : combien d'entrées, quelles
tournures de métadonnées, quels ouvrages, et ce que l'identité devra affronter. **N'écrit
rien** — il n'y a pas de `--base`, le fichier lu n'est pas touché, et la base d'un Kobo
s'ouvre en lecture seule.

**Aucun texte surligné n'en sort** : des comptes, des longueurs et des formes. Le relevé
d'une liseuse est le relevé d'une lecture.

Sur un Kobo branché, la base est dans `.kobo/KoboReader.sqlite` à la racine du volume — un
dossier caché. Sur un Kindle, `documents/My Clippings.txt`.

```
npm run recueillir -- --clippings "My Clippings.txt" --langue fr
npm run recueillir -- --kobo KoboReader.sqlite --ecrire
```

Fait entrer les surlignages comme des citations, et **annonce d'abord** : sans `--ecrire`,
rien n'est enregistré. Le même geste existe à l'écran, page « importer » de `npm run coque` :
on choisit le fichier, on voit ce qui entrerait, on confirme — l'appareil se reconnaît au
fichier. Le fichier n'est jamais modifié, et la base Kobo est copiée avant
d'être lue. Une réimportation ne double rien et ne retire rien ; une citation corrigée ici
depuis reste telle qu'on l'a corrigée. La note du lecteur est gardée à côté de la citation,
jamais dans son texte. Chaque ouvrage devient une édition, nommée par son titre.

Kindle ne dit ni la langue ni l'identité d'un surlignage : `--langue` donne la première
(sinon `und`, non déterminée), et l'identité est fabriquée à partir de l'ouvrage, de
l'emplacement et du texte. Un surlignage étendu depuis la dernière lecture remplace
l'ancien dans le fichier ; s'il était déjà en base, l'ancien est signalé, jamais retiré.

```
npm run recueillir -- --carnet "Notebook - La République.html" --langue fr
npm run recueillir -- --apple-books --ecrire
npm run recueillir -- --apple-books --seulement "La République" --ecrire
```

**L'appli Kindle** (téléphone, tablette, ordinateur) n'écrit pas de `My Clippings.txt`. Dans
le livre, ouvrir le carnet de notes et « Exporter le carnet » : l'appli l'envoie par
courriel, en HTML (parfois un CSV à côté). `--carnet` lit l'un ou l'autre, un livre par
fichier, et le range sous l'appareil `kindle` : un surlignage déjà recueilli depuis la
liseuse est reconnu au lieu d'être doublé, quand les deux écrivent l'ouvrage de la même
façon. Amazon peut tronquer le carnet d'un livre, selon la limite fixée par l'éditeur.

**Apple Books** n'exporte rien. Sur un Mac, `--apple-books` lit ses deux bases dans
`~/Library/Containers/com.apple.iBooksX/Data/Documents/` — copiées avant d'être ouvertes,
Apple Books peut rester ouvert. L'identité est l'UUID de chaque annotation ; une
annotation supprimée dans Apple Books est comptée, jamais recueillie. macOS protège ce
dossier : s'il refuse, activer Ibid (ou le Terminal d'où il est lancé) dans Réglages Système ›
Confidentialité et sécurité › Accès complet au disque, le quitter et recommencer. L'écran a un
bouton qui y mène. L'appli n'étant pas signée, une nouvelle version peut demander de retirer
Ibid de cette liste et de l'y remettre. Les surlignages faits sur
iPhone n'arrivent sur le Mac que si Books est synchronisé par iCloud. À l'écran, c'est le
bouton « Relire », sur la ligne Apple Books : rien à choisir.

**Écrit avant d'avoir vu un vrai fichier.** La forme reconnue est la forme publique du
format, en sept langues. Ce qui ne se reconnaît pas est compté et montré, jamais deviné :
le relevé d'un vrai fichier dira ce qu'il faut ajouter.

## Quand quelque chose cloche

**« N citations ont une clé périmée »** — la règle de rapprochement a changé et les listes
sont incomplètes. `npm run indexer` les recalcule.

**« N citations ne se retrouvent par aucun mot »** — leur texte ne porte que des signes que
la règle retire, un tiret ou un ornement. Elles restent citables ; les recouper sur un
fragment qui porte des mots les rendrait trouvables.

**« Cette base est déjà ouverte par le processus N »** — une autre coque la tient. Si c'est
faux, le message nomme le fichier de verrou à effacer.

**« X ne s'ouvre pas comme une base »** — un chemin de `--base` mal tapé : un dossier au
lieu d'un fichier, ou un dossier parent absent.

## Le journal de bord

```
npm run journal        # localhost:4123, l'état des chantiers
npm run verifier       # avant de clore une session
npm run arreter
```

## Éprouver

```
npm test               # plus de mille essais, dont les commandes lancées pour de bon
npm run typecheck
```

## Où est quoi

```
noyau/      le noyau portable, sans dépendance d'interface
  modele/     schéma, migrations, saisie, suppression, sauvegarde
  typo/       normalisation et collation
  zotero/     client, import, cache
  recherche/  prédicats, recherches sauvegardées
  rendu/      profils, CSL, docx, LaTeX
coques/web/ l'écran, servi sur la boucle locale
tests/
docs/       notes de conception
pilotage/   les chantiers et leur état
```

**Rien dans `noyau/` n'importe quoi que ce soit de `coques/`, et tout dans `noyau/`
s'exerce en ligne de commande.** Ce n'est pas une élégance : c'est ce qui a permis
d'éprouver le modèle entier avant qu'aucun écran n'existe.

## Licence

Ibid est distribué sous la **GNU Affero General Public License, version 3 ou toute
version ultérieure** (`AGPL-3.0-or-later`) — le texte est dans `LICENSE`. C'est la
licence de Zotero. Qui reprend ce code, y compris pour le servir en ligne, doit en
publier les modifications.

Les composants tiers gardent leur propre licence, et `TIERS.md` dit ce qu'elle exige :
`citeproc-js` sous CPAL-1.0, les localisations CSL sous CC-BY-SA 3.0, l'ordonnanceur
FSRS d'après `py-fsrs`, sous MIT.
