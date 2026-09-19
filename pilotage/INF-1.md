---
chantier: INF-1
statut: interrompu
---

# INF-1 — l'outillage du dépôt

**Arrêté sur** — le contrôle de types et l'intégration continue, commit `7ec55ec`,
19 septembre. Restent l'index non vérifié, l'empaquetage, et un README qui n'existe pas.

## Reste

### Arbitrages
- [x] Trancher si le dépôt se dote d'un contrôle de types, et à quel prix
- [ ] Trancher si le dépôt porte un README, et à qui il s'adresse
- [ ] Trancher si une version se publie, et sous quelle forme

### Vérification
- [x] Le contrôle de types refuse ce que le retrait de types de Node ne sait pas faire
- [x] Trois contrôles tournent à chaque poussée : journal, types, essais
- [x] Les deux versions de Node que le dépôt annonce sont vérifiées, et Windows aussi
- [ ] `noUncheckedIndexedAccess` est activé et ses soixante-quatre sites repris
- [ ] Un essai qui laisse une base ouverte échoue partout, et pas seulement sur Windows
- [ ] Le contrôle de types couvre `coques/` le jour où il y en aura une

### Empaquetage
- [ ] Le noyau se lance sur une machine qui n'a pas le dépôt
- [ ] Une version publiée porte un numéro et la liste de ce qui a changé
- [ ] Les licences des tiers sont vérifiables sans lire `node_modules`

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
