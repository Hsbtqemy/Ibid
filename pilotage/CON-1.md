---
chantier: CON-1
statut: interrompu
---

# CON-1 — finir de concevoir Ibid

**Arrêté sur** — les travaux emboîtés, commit `dbca83c`, 16 décembre : Hugo a choisi,
parmi trois formes (travaux emboîtables, un « projet » au-dessus, rester à plat), celle
des dossiers. Un nom n'est plus unique dans la base mais entre frères ; une thèse garde
ses propres citations et peut s'exporter avec ses chapitres à la suite. Avant lui, le parcours écrit et le glossaire complété, commit `71216c0`, 16 octobre :
un passage suivi de la base vide au document compilé, chaque commande lancée avant d'être
écrite — ce qui a montré `migrer` cassé depuis le 19 septembre (`d30524f`). Avant lui,
l'édition en texte libre tranchée et bâtie, commits `85c2688` et
`24447d8`, 21 septembre : l'arbitrage se répondait seul, et la vraie question était la
frontière de l'invariant 4 — à qui appartient le libellé d'une édition. Avant lui, la
passe adverse sur le garde-fou, commit `ba15b6b`, 21 septembre : le
refus conseillait un remède que le code refusait, et un lien symbolique le contournait.
Avant elle, le garde-fou lui-même, commit `34e5721` : une base dans Dropbox, iCloud ou
OneDrive est refusée, avec ses deux issues. Avant lui, trois des quatre arbitrages bloquants tranchés le même jour, et un
défaut trouvé en vérifiant l'un d'eux plutôt qu'en y répondant : un style CSL exigeait
Zotero, commit `9813949`. Demandé le même jour, après six jours et 300 commits : une vue de
ce qui reste, non pas à écrire, mais à DÉCIDER et à mettre par écrit. Les quinze autres
fiches tiennent chacune son aire ; celle-ci tient ce qui les surplombe et qu'aucune ne peut
trancher seule. Elle ne produira presque pas de code — d'où un chantier qui restera
longtemps à `0 commit` sans que ce soit un retard.

## Reste

### Ce qui n'a pas de réponse et qui bloque le reste
- [x] Ce qu'est la v1 : ce qui existe, plus la passe de QA jouée, plus la licence — voir le contexte
- [x] Le mobile n'est pas dans la v1, et reste au cahier des charges
- [x] Une base par machine en v1 ; un protocole de synchronisation est une question d'échelle, à rediscuter
- [x] Trancher la licence du dépôt — AGPL-3.0-or-later, tranché le 13 décembre : celle
      de Zotero ; aucune dépendance ne s'y opposait, `TIERS.md` le dit, commit `0ca84e7`
- [x] La v1 refuse une base dans un dossier synchronisé, et dit les deux issues
- [x] La reconnaissance se dit heuristique, et un mot permet de passer outre
- [x] L'issue de secours s'ouvre D'ICI : la sauvegarde se lit depuis un dossier synchronisé
- [x] Un lien symbolique vers un dossier synchronisé ne cache rien

### Ce que le modèle ne prévoit pas encore
- [x] Une porte pour une édition nommée en texte libre : OUI — l'arbitrage se répondait
      seul, le schéma la prévoyait depuis la migration 015 et le refus qu'on lisait le
      démentait. `npm run editions`, et le jeu d'essai n'écrit plus de SQL
- [x] Trancher s'il existe un contenant au-dessus de la collection — LES TRAVAUX S'EMBOÎTENT, comme les dossiers ; tranché par Hugo le 16 décembre, migration 035, commit `dbca83c`
- [ ] Ce qu'un index locorum devient quand une thèse s'exporte entière : un seul index pour tous les chapitres aujourd'hui, à éprouver sur une vraie thèse
- [ ] Trancher si une carte de mémorisation pend du passage ou de la version — les deux publics partagent le passage, pas le texte
- [ ] Trancher ce qu'un index locorum devient quand la même collection sert deux documents

### Ce qui doit exister comme document, et n'existe pas
- [x] Un parcours écrit de bout en bout, de la source au texte cité — `docs/2026-10-16-parcours.md`
- [x] Le glossaire couvre les mots du domaine et ignore « collection », « usage », « palier », « feuillet »
- [ ] Une note de conception sur l'index locorum : l'appareil que Zotero ne peut pas produire n'est expliqué que dans une fiche

### Ce qui doit être éprouvé sur du réel avant de parler de conception finie
- [ ] La passe `pilotage/qa/cheminement.md` — 58 points, jamais jouée
- [ ] Un vrai chapitre indexé : REN-2 refuse de trancher son arbitrage de schéma sans ça
- [ ] Une vraie bibliothèque Zotero avec ses annotations d'EPUB et de PDF — ZOT-2 et MOD-3 en dépendent
- [ ] Un vrai fichier de liseuse : IMP-1, 32 cases, ne commence pas avant

### Ce qui est refusé, et qu'il faut écrire pour ne pas y revenir
- [ ] Écrire pourquoi la bibliographie-champ n'est pas de notre ressort, et ce qui la rouvrirait
- [ ] Écrire ce que « ne pas refaire Zotero » veut dire en pratique, puisque la question est revenue trois fois

## Les trois arbitrages tranchés le 21 septembre

**La v1 est ce qui existe, plus la passe de QA jouée, plus la licence.** Vingt-six
commandes couvrent le chemin complet d'un chercheur, éprouvé dans Word six fois le même
jour. Ce qui manque — l'import de liseuses, l'océrisation mesurée, l'écriture vers Zotero,
le rapprochement — sont tous des chantiers d'ENTRÉE ou de CONFORMITÉ : aucun ne manque au
geste « écrire un chapitre », tous manquent au geste « constituer une base sans taper ».
Ce sont deux produits, et le second est une v2.

Conséquence sur quatre fiches : IMP-1, OCR-1, ZOT-3 et MOD-3 passent de `interrompu` à
`différé`. Le mot change de sens : non plus « arrêté en plein travail », mais « mis en
attente exprès parce que la v1 n'en a pas besoin ».

**Vérifié plutôt que supposé.** La question posée avec l'accord — « on peut enregistrer une
citation sans traduction ? constituer sa base tranquillement, avec ou sans Zotero ? » — a
été conduite en commandes réelles. Une citation nue entre, sans traduction, sans adresse,
sans source ; elle se retrouve, se range, s'indexe. Et le chemin entier marche sans Zotero.
À un défaut près, que la vérification a trouvé : `--style` exigeait une installation de
Zotero pour tout rendu CSL. Réglé le même jour.

Ce qui reste vrai et qu'il faut savoir : une citation saisie `--sans-source` n'a pas de
notice, donc la référence ne porte que son locus. La partie bibliographique demande un
cache Zotero — c'est l'invariant 4, et c'est délibéré.

**Le mobile n'est pas dans la v1, et reste au cahier des charges.** Il ferme RCH-1 : sa
seule case ouverte disait « FTS5 est disponible dans les trois cibles, OU l'index inversé
maison est décidé et son coût accepté », et la seconde branche était déjà mesurée le
19 septembre — 43 ms sur cent mille citations, seuil de 100 ms tenu jusqu'à environ deux
cent mille, sans index. La case attendait une décision, pas un travail.

Le mobile hors v1 ne remet pas en cause le TypeScript : le greffon Zotero et le
local-first suffisent à l'imposer. Mais c'est « un vrai travail », noté comme tel, et qui
demandera son propre chantier.

**Une base par machine en v1.** Le verrou de `coques/web/verrou.ts` protège contre deux
processus sur une même base ; rien ne protège contre deux machines, et le transfert passe
par `sauvegarder` / `restaurer`, qui existent. Un vrai protocole de synchronisation est
jugé souhaitable SI le projet trouve une autre échelle : c'est donc une question d'échelle
et non de v1, à rediscuter, et elle n'entre pas au `Reste` comme une tâche.

Le danger immédiat, lui, est traité : quelqu'un mettra
`ibid.db` dans un dossier Dropbox ou iCloud, parce que c'est le geste évident. Ces services
synchronisent des fichiers entiers sans connaître le journal de SQLite, et le verrou ne
voit rien — il est lui aussi dans le dossier, avec un pid qui ne signifie rien sur l'autre
machine. Le refus vit dans `baseOuSortir`, la porte que les vingt-six commandes
empruntent, et il nomme les deux issues : déplacer la base et transporter par
`sauvegarder`, ou passer outre si le dossier n'est pas vraiment synchronisé.

Un défaut à l'arrivée, qui dit quelque chose du dépôt : les quatre commandes qui refusent
une option inconnue ont refusé `--malgre-la-synchro` le jour même de son arrivée. Un
garde-fou global refusé par un garde-fou local. Les options que la porte lit sont
maintenant exportées par la porte — c'est la même leçon que la journée entière : **une
règle ne se tient pas aux portes, elle se tient à la porte.**

**Et la passe adverse a trouvé le pire cas possible.** Le refus conseillait « transporter
le travail par `npm run sauvegarder` » — et `sauvegarder` était refusée comme les autres.
Le message envoyait donc vers une porte qu'il venait de fermer, et enfermait exactement
les gens pour qui le garde-fou existe : ceux dont la base est DÉJÀ dans un dossier
synchronisé. Un message qui conseille un remède que le code refuse est pire qu'un message
absent, parce qu'on le suit.

La sauvegarde est la SORTIE : elle passe outre, sans écriture, et elle le dit. Le second
trou était un lien symbolique — `resolve` rend un chemin absolu, il ne traverse pas les
liens.

Vérifié aussi, et juste sans rien changer : la coque, seul écrivain de longue durée donc
cas le plus dangereux, est bien refusée ; et une commande lancée depuis le dossier
lui-même, sans `--base`, l'est aussi — c'est le cas le plus fréquent.

## Contexte

**Ce qui est acquis et ne se rouvre pas.** Les sept invariants de `CLAUDE.md`. Le noyau
portable en TypeScript, avec un seul écrivain, dont `docs/2026-09-16-noyau-portable.md`
donne les raisons, le prix et ce qui renverserait la décision. L'unité première, qui est la
citation et non le document. Le cache Zotero en lecture seule. Rien de tout cela n'est
dans le `Reste`, et c'est voulu : une fiche de conception qui rouvre ses fondations ne
conçoit rien.

**Pourquoi cette fiche n'est pas un doublon des quinze autres.** Chaque aire tient ses
propres arbitrages — vingt et un au total le 21 septembre. Ceux-là sont des questions
posées DANS une aire : « le repli des accents grecs est-il optionnel », « la base Kobo se
lit-elle en place ». Les quatorze cases ci-dessus n'appartiennent à aucune aire, et c'est
précisément pourquoi personne ne les avait écrites : la licence n'est le travail de
personne, le contenant au-dessus de la collection non plus.

**Ce que la mesure du 21 septembre a montré, et qui a fait ouvrir cette fiche.** Sur les
99 items ouverts du dossier, la grande majorité n'attend pas du code : ils attendent une
décision, un fichier réel, ou un logiciel qu'on ne peut pas éprouver d'ici. Le dépôt n'est
plus bloqué par ce qui reste à écrire — il est bloqué par ce qui reste à répondre et à
mesurer sur du réel. Une fiche qui ne dit pas ça laisse croire qu'il suffit de continuer.

**Le mot « conception » plutôt que « cadrage ».** Le cadrage a eu lieu : il est dans les
fiches, et `docs/2026-09-20-ecart-au-cadrage.md` mesure ce qui s'en est écarté. Ce qui
reste n'est pas de cadrer un projet neuf, c'est de finir de concevoir celui-ci — de
décider les choses qu'on a pu remettre tant qu'on écrivait du code, et qui empêchent
maintenant de dire qu'une version tient debout.


## L'édition en texte libre, tranchée le 21 septembre

**L'arbitrage se répondait seul, comme celui de la désignation dans MOD-4.** Le schéma la
prévoyait depuis la migration 015, qui l'écrit en toutes lettres — « une édition SANS
notice Zotero — saisie à la main, déposée en PDF seul — doit pouvoir exister en nombre ».
Il n'y avait donc rien à décider sur le principe : il manquait une porte, et le produit
disait le contraire du schéma à qui la cherchait.

**Ce qui demandait vraiment une décision était ailleurs : à qui appartient le libellé
d'une édition.** Invariant 4, Zotero fait foi pour les métadonnées bibliographiques — et
le libellé d'une édition rapatriée en est une, `libelles.ts` le recalcule à chaque import.
La réponse est donc une frontière et non une permission : ce qui vient d'une notice ne se
renomme pas chez nous, ce qu'on a nommé soi-même nous appartient comme les personnes et
les œuvres. Le refus le dit et renvoie à Zotero.

**Et ce que ça laisse ouvert est nommé plutôt que bâclé.** Une édition nommée à la main
aujourd'hui et rapatriée demain feront deux lignes pour un livre. Les rapprocher est une
FUSION — repointer les versions, garder les citations, décider laquelle des deux notices
fait foi — et la fusion est MOD-3, qui est différé. L'écrire à la va-vite sur le seul cas
de l'édition, c'est ce que ce dépôt appelle une règle qui vit dans une fonction : elle
tient jusqu'à la deuxième fonction.
