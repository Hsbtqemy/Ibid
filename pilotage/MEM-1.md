---
chantier: MEM-1
statut: interrompu
---

# MEM-1 — mémoriser une citation

**Arrêté sur** — l'ordonnanceur, le schéma des cartes, leur présentation, la commande, la création, puis une passe adverse. Commits `4ecc3b8` (FSRS-6 porté de `py-fsrs` 6.3.2 et éprouvé contre les valeurs de l'original), `8535ad8` (la table `card`, ses quatre liaisons, le journal des révisions), `ca0340a` et `90438ca` (l'invariant 1 et l'interruption d'une séance), `41ba5e9` (les cinq modes se présentent), `cb10b11` (`reviser`, et le paramétrage dans la base), `e526fae` (poser des cartes, par lot ou par un geste), `c20defb` (sept défauts, tous silencieux, aucun trouvé en relisant). Six arbitrages tranchés, tous écrits en bas de fiche. Le piège à retenir : le masque indexe `text_raw`, donc il s'applique AVANT la typographie — dans l'autre ordre les trous glissent d'autant de caractères invisibles que la règle en insère, et le texte troué garde une allure parfaitement normale. Ne restent que les deux mesures, qui demandent une base réelle et une correction réelle : rien qui s'écrive d'ici.
citation, chacun avec son propre état ; FSRS dans le noyau, la révision se fait ici. Rien
n'est écrit.

**Depuis**, le 25 décembre — les cartes se créent à l'écran, commit `f4208d5` : « Apprendre »,
sur la fiche, au reçu de la saisie et sur une sélection. `noyau/memo/apprendre.ts` dit ce qui
a un sens pour une citation et ce qui existe déjà.

## Reste

### Arbitrages
- [x] Trancher de quoi pend une carte, sachant que l'ancrage change avec le mode
- [x] Trancher comment un texte à trous survit à une correction du texte qu'il masque
- [x] Trancher qui choisit le masque d'un texte à trous, et selon quelle règle
- [x] Trancher si une carte se crée par un geste, par lot, ou les deux
- [x] Trancher ce que devient une carte dont la citation est supprimée
- [x] Trancher le sort de l'export `.apkg`, mis de côté et non abandonné

### Les modes
- [x] Une même citation porte plusieurs modes de révision, chacun avec son état propre
- [x] Le texte à trous restitue la formulation exacte, mot pour mot
- [x] Le thème au recto donne la citation au verso, quand un `claim` existe
- [x] La citation au recto donne sa source au verso
- [x] La source au recto donne la citation au verso, et c'est une autre carte que la précédente
- [x] Une version contre une autre se révise sans qu'aucun `claim` soit formulé
- [x] Un mode qui ne s'applique pas à une citation ne lui est jamais proposé

### L'ordonnancement
- [x] L'état FSRS d'une carte vit dans la base, et nulle part ailleurs
- [x] Une révision met à jour l'état de la carte révisée, et d'elle seule
- [x] Le paramétrage de FSRS est lisible et modifiable sans toucher au code
- [x] Une séance interrompue ne perd aucune des réponses déjà données
- [x] Ce qui est dû aujourd'hui se calcule sans parcourir toute la base

### Ce que la révision n'a pas le droit de faire
- [x] Aucun masque, aucune carte, aucune révision ne modifie `text_raw`
- [x] Un texte corrigé ne laisse jamais un masque porter sur les mauvais mots en silence
- [x] Une citation supprimée ne laisse pas une carte qui interroge le vide
- [x] Une carte affiche le texte avec la typographie du rendu, jamais une forme à elle

### Ce qu'il faut mesurer avant de choisir
- [ ] Le coût d'une séance sur une base réelle : combien de cartes dues, en combien de temps
- [x] Ce que FSRS demande vraiment comme état par carte, et ce qu'il rend
- [ ] La forme d'un masque qui survit à une correction, éprouvée sur une correction réelle

## Contexte

Le produit a deux publics et deux verbes sur le même objet. *Citer* est servi de bout en
bout : on importe, on cherche, on rend, on colle dans Word. *Mémoriser* n'existe pas.
C'est la moitié manquante, et c'est celle qui vise l'étudiant en dissertation, en prépa, en
agrégation — quelqu'un pour qui une citation n'est pas une pièce d'appareil critique mais
quelque chose qu'il faut avoir en tête le jour de l'épreuve.

Le modèle a été construit en sachant que ce chantier viendrait. MOD-1 s'est donné trois
contraintes pour lui, écrites avant qu'aucune ligne de MEM n'existe : l'usage est une entité
de plein droit avec une identité stable, un passage et une version restent référençables
sans passer par un usage, et **une carte ne peut pas pendre du seul usage** — « l'helléniste
qui révise l'original contre sa traduction n'a aucun `claim` à formuler ». MOD-3, qui est
différé, prévoit déjà qu'une fusion de passages déplace « les usages, les cartes et les
tags ». La place est faite.

## Décisions du cadrage

**Plusieurs modes sur la même citation, et c'est la décision qui commande tout le reste.**

La question posée était « quel exercice la première carte sert-elle ». La réponse est qu'il
n'y en a pas un : le texte à trous et le thème comptent tous les deux, la citation et sa
source dans les deux sens aussi, et la version contre l'original compte moins sans compter
pour rien. Ce n'est pas une réponse évasive, c'est la bonne : **ces exercices n'enseignent
pas la même chose.**

Savoir qu'un passage est de Platon ne dit rien de sa formulation. Savoir le réciter mot pour
mot ne dit pas à quelle idée il sert. Un étudiant peut tenir l'attribution sans tenir le
texte, et l'inverse. D'où la conséquence, qui n'est pas un confort mais une exigence :
**chaque mode porte son propre état d'ordonnancement.** Une seule échéance pour « cette
citation » mélangerait des savoirs indépendants, et FSRS espacerait la révision d'une chose
sur la foi de la réussite d'une autre. C'est la contrainte principale que ce chantier impose
au schéma.

Une carte est donc un couple : une citation, et un mode. Cinq modes se dégagent, et ils ne
pendent pas tous du même objet — c'est le premier arbitrage :

Le **texte à trous** pend d'une VERSION : la formulation exacte est une propriété de la
version, une traduction n'ayant pas les mots de l'original. Le **thème** pend d'un USAGE,
puisque le `claim` y vit et que le glossaire le dit déjà — « pour l'étudiant, c'est le recto
de la carte de révision ». La **citation vers sa source** pend d'une version, dont l'édition
porte la réponse. La **source vers la citation** en est une autre : reconnaître n'est pas
restituer, et l'inversion d'une carte est une carte, pas un affichage. La **version contre
version** pend d'un couple de versions — c'est le cas que MOD-1 avait nommé pour interdire
que la carte pende du seul usage.

Un ancrage qui change avec le mode se règle mal par une référence polymorphe, que le schéma
STRICT de ce projet n'aime pas. La piste à instruire : une carte porte son passage, plus une
version et un usage facultatifs, et une contrainte dit par mode lesquels doivent être là.
C'est la forme qu'ont déjà les autres tables de ce dépôt, où le schéma refuse ce qui n'a pas
de sens plutôt que de le laisser passer.

**FSRS dans le noyau, et la révision se fait ici.** Anki est mis de côté, et le dire
franchement vaut mieux que de prétendre l'inverse : c'est un choix de produit, pas une
contrainte technique. Il a un prix connu — l'étudiant qui a déjà un rythme Anki ne le
retrouvera pas — et il achète la seule chose qui compte pour l'instant : **un seul
ordonnanceur, donc un seul état vrai.** Exporter vers Anki tout en tenant FSRS ici, c'est
deux sources de vérité sur le même état, exactement ce que l'invariant 4 refuse pour Zotero,
et réconcilier deux historiques de révision divergents est un chantier à lui seul.

L'export `.apkg` reste au périmètre — le vocabulaire du dépôt le nomme — mais **mis de côté,
pas abandonné**. Il redeviendra intéressant le jour où quelqu'un d'autre que l'auteur se
servira de l'outil, et il sera alors ce qu'il aurait dû être depuis le début : un tirage à
sens unique, qu'on emporte sans prétendre le reprendre.

**Le texte à trous porte un défaut qui coûte cher s'il est trouvé tard**, et il vaut mieux
l'écrire ici que le découvrir dans six mois.

Un masque est un intervalle dans le texte d'une version — on ne peut pas le poser autrement
sans toucher à `text_raw`, ce que l'invariant 1 interdit. Or ce texte se corrige : `corriger`
existe, et le schéma a même un déclencheur qui efface la clé de recherche dès que `text_raw`
change, parce qu'« une clé fausse ne doit pas survivre une seconde à son texte ». Un masque,
lui, survivrait : ses positions désigneraient d'autres mots, la carte masquerait n'importe
quoi, et **rien ne le dirait**. L'étudiant réviserait une phrase à trous fausse sans avoir
aucune raison de s'en méfier.

La leçon de cette semaine s'applique mot pour mot : ce qui se calcule à partir de `text_raw`
doit pouvoir se savoir périmé. La piste à instruire est celle de la clé de repli — garder
avec le masque le texte qu'il masquait, pour que le décalage se CONSTATE au lieu de se
subir, et que la carte se signale plutôt que d'interroger de travers.

**Ce que MEM va forcer, et qu'il faut voir venir.** MOD-1 a repoussé le journal de
synchronisation en le disant : « les identifiants globaux coûtent quelques octets par ligne ;
un journal coûte davantage ». Il a aussi dit pourquoi ce serait MEM qui le rattraperait —
« le mobile écrira, puisque l'état FSRS change à chaque carte révisée, et amputer la révision
sur téléphone viderait MEM de son sens pour la moitié du public ». Réviser dans le métro
est le cas d'usage de ce chantier, pas un bonus. Le jour où une coque mobile existera, MEM
sera le chantier qui écrit depuis deux appareils — et la question différée reviendra par
cette porte-là.

## Arbitrages tranchés le 19 septembre 2026

**De quoi pend une carte.** D'un objet qui CHANGE avec le mode, et il n'y a pas moyen d'y
couper : un texte à trous pend d'une version, parce que la formulation exacte est ce qu'on
restitue — un trou dans la traduction n'est pas un trou dans le grec ; un thème au recto
pend d'un usage, seul porteur du `claim`, et le même passage peut être cité pour deux
thèmes ; une confrontation pend de deux versions, et il n'y a pas de « la » version à
désigner.

Trois formes étaient possibles. Une table par mode, chacune avec son état FSRS : clés
étrangères parfaites, mais l'état recopié cinq fois, donc cinq endroits à tenir d'accord,
et « ce qui est dû aujourd'hui » devenu une union de cinq requêtes. Une seule table à
colonnes nullables : rien à joindre, mais une carte « thème » sans usage devient
représentable, et la cohérence retombe entièrement sur le code. **Retenue : une carte qui
porte l'état, une liaison par mode qui porte l'ancrage.** C'est la seule où la base peut
encore exiger quelque chose — le couple `UNIQUE (id, mode)` et des clés étrangères
composées font qu'une ligne de `card_claim` ne peut pendre que d'une carte dont le mode
*est* `claim_to_quote`.

**La limite est nommée dans la migration** plutôt que tue : SQLite ne sait pas exiger
l'inverse, qu'une carte de mode `cloze` ait sa ligne de `card_cloze`. Un sous-type
obligatoire ne s'exprime pas par une clé étrangère. La création passe donc par un seul
chemin, et `cartesSansAncrage()` existe pour le démentir si un chemin futur oubliait la
moitié du geste.

**Le masque ne survit pas à une correction, et il le dit.** Un masque qui se replacerait
tout seul se tromperait en silence, ce que l'invariant 1 rend inacceptable : le texte est
fidèle, c'est ce qui pointe dessus qui doit se déclarer périmé. Deux mécanismes, et ce
n'est pas de la redondance — un déclencheur sur `text_version` suspend la carte à
l'écriture, donc aucun chemin d'écriture n'y échappe, pas même un import futur qui ne
passerait pas par `corriger` ; et une empreinte du texte, recalculée à la lecture, dément
si le déclencheur a été contourné.

**Le masque se propose, il ne s'impose pas.** L'automatique sans confirmation permettrait
la création par lot sur une collection entière, et c'est justement ce qui le disqualifie :
un trou qui tombe sur « et » ou sur « τὸ » ne s'apprend pas, et rien ne le signalerait.
Le tout-à-la-main coûte un geste par carte, ce qui est tenable pour une dissertation et
pas pour un corpus de dix ans. **Retenu : proposer, puis confirmer.** Reste à écrire la
règle de proposition, qui doit tenir en grec, en latin et en français — c'est une case
ouverte, et elle mérite d'être éprouvée sur du texte réel avant d'être arrêtée.

**Une citation supprimée emporte sa carte, pas son journal.** La carte n'a plus rien à
demander ; la garder reviendrait à interroger le vide. Ce n'est pas la cascade que
l'invariant 5 interdit — celui-là protège d'une disparition venue de Zotero, pas d'une
suppression voulue ici. Le journal, lui, reste : `card_id` y est une clé de regroupement
et non une référence, et la suite de réponses d'une carte supprimée reste une suite
d'apprentissage parfaitement valable pour réoptimiser les paramètres. L'effacer
amputerait des années d'historique pour honorer une intégrité dont personne n'a besoin.

**Le paramétrage vit dans la base, pas dans un fichier.** Un profil typographique se prête,
se reçoit, s'applique à n'importe quelle base : il appartient au document qu'on écrit. Les
vingt-et-un paramètres de FSRS, non — ils se réentraînent sur l'historique de CE corpus, et
appliqués à celui d'un autre ils ne veulent rien dire. Ils voyagent donc avec lui, sauvegarde
comprise. Les changer ne réécrit aucune carte : la stabilité et la difficulté déjà calculées
restent, seules les révisions à venir suivent le nouveau réglage — recalculer tout
l'historique serait lourd, irréversible, et déplacerait des échéances déjà annoncées.

**Une carte se crée par les deux, et c'est le mode qui décide.** Trois modes se déduisent
entièrement de la citation — si elle a une source, on peut demander sa source ; si un usage
formule un thème, on peut le demander. Rien à choisir, donc rien à confirmer, donc le lot,
sur une collection. Les deux autres se décident : le texte à trous, parce que l'arbitrage
sur le masque avait déjà dit qu'on ne confirme pas deux mille masques à la chaîne ; la
confrontation, parce qu'un passage à trois versions donne trois couples et que rien ne dit
lequel on veut réviser. Un lot qui choisirait à notre place poserait des cartes qu'il
faudrait défaire.

Un lot **annonce avant d'écrire**, comme `importer` et `supprimer`, et compte à part ce qui
en avait déjà une et ce à quoi le mode ne s'applique pas — un lot qui pose deux cartes là
où on en attendait trois doit dire pourquoi, ou on le croit cassé.

**La règle de proposition du masque** : les mots longs, un sur cinq au plus, jamais deux de
suite. Pas de dictionnaire ni de liste de mots vides — une liste par langue serait à tenir
pour le français, le latin, le grec, l'hébreu et l'allemand, elle vieillirait, et elle
serait fausse pour un corpus particulier. La longueur marche partout où le domaine va :
« le », « τὸ », « γὰρ », « καὶ », « in », « ad » sont courts, ce qui porte le sens est long.
C'est une régularité et non une loi, et c'est assez pour une proposition, puisqu'elle se
confirme toujours. Elle reste à éprouver sur du texte réel — c'est une des deux mesures
encore ouvertes.

**L'export `.apkg` est différé, pas abandonné.** Le déclencheur est nommé : quelqu'un qui
tient déjà son paquet Anki et ne veut pas en changer. Tant que personne ne le demande, il
ne se fait pas — et la porte de sortie que ce projet doit à ses utilisateurs est ailleurs,
dans la sauvegarde JSON, qui emporte déjà les cartes, leur ancrage et l'historique entier
des révisions. Un `.apkg` ne survivrait pas mieux ; il perdrait l'appareil critique, qui
est tout l'intérêt.

## Ce que la passe du 19 septembre a appris

Sept défauts, aucun trouvé en relisant le code, tous en tapant la commande ou en conduisant
les fonctions. Six sur sept relèvent d'une seule famille : **une entrée fausse ou un état
cassé qui ne produit pas une erreur mais un silence.** `--mode cloz` rendait « rien n'est
dû », qui ressemble à une bonne nouvelle. Une carte de thème cassée éteignait la séance
entière en rendant inatteignables toutes les cartes saines derrière elle. `--retention 0.85`
gravait au passage les vingt-et-un paramètres du jour, de sorte qu'une future version de
FSRS n'atteindrait plus jamais cette base.

**Le plus instructif est le troisième.** Le module annonçait dans son en-tête une seconde
ligne de défense — « le déclencheur suspend à l'écriture, l'empreinte dément à la lecture »
— et la présentation calculait cette empreinte puis l'ignorait. La garantie était écrite,
commentée, testée par ailleurs, et ne défendait rien à l'endroit où elle comptait. Un
commentaire qui décrit une protection n'est pas la protection.

**Le deuxième défaut a été créé par la correction du premier**, et c'est l'essai qui l'a
attrapé : `fixer`, réparé pour ne plus graver ce qu'on ne lui demandait pas, préservait
désormais jusqu'aux colonnes qu'il ne savait plus lire — donc écrivait une ligne qu'il
refuserait de relire, laissant la base bloquée par le geste même que le message d'erreur
recommande. La règle qui en sort : ce que l'appelant DEMANDE se refuse, ce que la base
GARDE se répare. On ne corrige pas en silence ce qu'on vient de taper.

Et une garantie déplacée de la façade vers l'opération, pour la quinzième fois de la
semaine : les paliers se vérifient dans `verifierReglage` et non dans `reglage.ts`. Une
garantie qui vit dans la façade ne vaut que pour ceux qui passent par la façade.
