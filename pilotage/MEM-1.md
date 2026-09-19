---
chantier: MEM-1
statut: interrompu
---

# MEM-1 — mémoriser une citation

**Arrêté sur** — l'ordonnanceur, et lui seul. Commit `4ecc3b8` : FSRS-6 porté de `py-fsrs` 6.3.2 et éprouvé contre les valeurs de l'original, pas contre ma lecture de ses formules. La mesure que la fiche réclamait est faite — FSRS demande six champs par carte et ne lit jamais l'historique des réponses, ce qui décharge le schéma d'avoir à le rendre interrogeable pour lui. Le module ne connaît ni la base ni une citation, exprès : le premier arbitrage — de quoi pend une carte — reste entier, et c'est lui qui vient ensuite, avec la migration qui en découle.
citation, chacun avec son propre état ; FSRS dans le noyau, la révision se fait ici. Rien
n'est écrit.

## Reste

### Arbitrages
- [ ] Trancher de quoi pend une carte, sachant que l'ancrage change avec le mode
- [ ] Trancher comment un texte à trous survit à une correction du texte qu'il masque
- [ ] Trancher qui choisit le masque d'un texte à trous, et selon quelle règle
- [ ] Trancher si une carte se crée par un geste, par lot, ou les deux
- [ ] Trancher ce que devient une carte dont la citation est supprimée
- [ ] Trancher le sort de l'export `.apkg`, mis de côté et non abandonné

### Les modes
- [ ] Une même citation porte plusieurs modes de révision, chacun avec son état propre
- [ ] Le texte à trous restitue la formulation exacte, mot pour mot
- [ ] Le thème au recto donne la citation au verso, quand un `claim` existe
- [ ] La citation au recto donne sa source au verso
- [ ] La source au recto donne la citation au verso, et c'est une autre carte que la précédente
- [ ] Une version contre une autre se révise sans qu'aucun `claim` soit formulé
- [ ] Un mode qui ne s'applique pas à une citation ne lui est jamais proposé

### L'ordonnancement
- [ ] L'état FSRS d'une carte vit dans la base, et nulle part ailleurs
- [ ] Une révision met à jour l'état de la carte révisée, et d'elle seule
- [ ] Le paramétrage de FSRS est lisible et modifiable sans toucher au code
- [ ] Une séance interrompue ne perd aucune des réponses déjà données
- [ ] Ce qui est dû aujourd'hui se calcule sans parcourir toute la base

### Ce que la révision n'a pas le droit de faire
- [ ] Aucun masque, aucune carte, aucune révision ne modifie `text_raw`
- [ ] Un texte corrigé ne laisse jamais un masque porter sur les mauvais mots en silence
- [ ] Une citation supprimée ne laisse pas une carte qui interroge le vide
- [ ] Une carte affiche le texte avec la typographie du rendu, jamais une forme à elle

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
