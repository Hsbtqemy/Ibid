---
chantier: IHM-2
statut: interrompu
---

# IHM-2 — le greffon Zotero

**Arrêté sur** — la première tranche, commit `239fe7c`, 13 décembre : le noyau chargé
tel quel dans Zotero par un habillage de mozStorage, le recueil des annotations depuis
le menu Outils — annonce, puis écriture —, et la section « Ibid » qui liste les
citations d'un document dans l'ordre du livre. Éprouvée dans un faux Zotero, paquet
assemblé compris ; jamais dans le vrai, les machines de l'auteur étant éteintes ce jour-là.

Essayée dans le vrai le 24 décembre, Zotero 10.0.10 sur macOS, base d'essai à part nommée
par la préférence `extensions.ibid.base` : l'annonce, l'écriture, un second recueil sans
doublon et la section d'un document tiennent, avec les mêmes citations que `npm run importer`.
Un groupe s'annonce sous son nom. Corrigé dans `e8f59fd` : la page décalée à gauche de sa
citation, et une sélection « Bibliothèques de groupe » qui lisait la bibliothèque personnelle.

## Reste

### Éprouver sur du réel
- [ ] La passe `pilotage/qa/greffon.md` jouée sur la vraie bibliothèque, dans le Zotero installé — commencée le 24 décembre ; restent l'EPUB, le grec et l'hébreu, la note de lecture, la corbeille, la désactivation, et Zotero fermé
- [ ] Un groupe ANNOTÉ recueilli dans le vrai Zotero : ceux de l'auteur n'ont aucune annotation, seule l'annonce a été vue
- [ ] Le temps d'écriture d'un recueil complet mesuré sur la vraie bibliothèque : l'habillage est synchrone, sur le fil principal — environ 0,1 s pour 8 citations le 24 décembre, trop peu pour juger d'une grosse bibliothèque
- [ ] Le plafond `strict_max_version` relevé à chaque version majeure de Zotero, après la passe

### Arbitrages
- [ ] Trancher ce que fait le greffon quand Zotero n'est relié à aucun compte : refuser, comme aujourd'hui, ou nommer la bibliothèque autrement
- [ ] Trancher si le greffon partage par défaut la base de l'écran, ou garde la sienne dans le dossier de Zotero
- [ ] Trancher si les bibliothèques de groupe entrent, et sous quel nom
- [ ] Trancher la langue de l'interface hors de France : la version anglaise du menu est aujourd'hui en français

### Ce qui manque au geste
- [ ] Copier une citation depuis la section, prête à coller dans Word avec sa référence
- [ ] Un verrou périmé se reconnaît — fait pour la base du dossier de données (un verrou de greffon d'un autre processus y est d'une session morte) ; reste une base nommée par la préférence
- [ ] Le garde-fou du dossier synchronisé vaut aussi pour le greffon
- [ ] La section se rafraîchit d'elle-même après un recueil

### Diffuser
- [ ] Une adresse de mise à jour (`update_url`) et un paquet publié, quand le dépôt le sera

## Contexte

**Pourquoi un greffon, et pourquoi maintenant.** La feuille de route du 13 décembre en fait
la première porte de diffusion : le public d'Ibid est déjà dans Zotero, et un greffon s'y
installe en trois clics, sans Node ni terminal. C'est la question « est-ce que des gens
veulent ça ? » posée au moindre coût. Hugo a lancé le chantier le 13 décembre.

**Le noyau n'est pas réécrit, il est rebranché.** C'était la promesse de
`docs/2026-09-16-noyau-portable.md` — un noyau TypeScript parce qu'un greffon Zotero est
du JavaScript dans le processus de Zotero —, et elle tient. Trois pièces :

- `coques/zotero/base.ts` habille une connexion mozStorage en `DatabaseSync`. Elle couvre
  ce que le noyau emploie (mesuré : `prepare` puis `get`, `all`, `run`, `exec`,
  `function`, `close`, paramètres positionnels) et lève sur le reste. Les instructions
  sont gardées une par texte SQL : l'import en prépare une par annotation.
- `coques/zotero/lecteur-interne.ts` lit les items par `Zotero.Items` et leur donne la
  forme de l'API : `item.toJSON()` rend exactement le champ `data`. L'import du noyau
  prend désormais un `LecteurZotero` — la forme dont il se sert — et ne sait pas lequel
  il tient.
- `coques/zotero/construire.ts` assemble le tout avec esbuild, retire les blocs
  « ligne de commande » des modules du noyau, et remplace `node:*` par des modules qui
  lèvent en se nommant.

**Une troisième source de lecture, `interne`.** Les compteurs de version locaux de
Zotero 10 ne sont pas exposés aux greffons sous une forme documentée. Plutôt que d'en
deviner un, le greffon relit tout à chaque recueil — ce qui lui donne la détection des
disparitions à chaque fois — et note sa lecture dans une partition à lui (migration 024),
pour qu'aucune commande `--rapide` ne reparte jamais de son compteur.

**La FTS5 de Gecko n'est plus une question.** La note de septembre demandait de la tester
« depuis un greffon d'essai, dix minutes ». Le noyau ne s'en sert pas : RCH-1 a retenu
l'index maison le 21 septembre. Rien à vérifier.

**Ce que les essais prouvent, et ce qu'ils ne prouvent pas.** `tests/coques/zotero/`
charge le paquet assemblé dans un contexte vide — ni `process`, ni `crypto`, ni rien de
Node — avec un faux Zotero et une fausse connexion mozStorage bâtie sur `node:sqlite`,
volontairement plus stricte que complaisante : elle refuse de fermer avec une instruction
vivante et exige le nombre exact de paramètres. Ils ne prouvent pas que le vrai
mozStorage et le vrai Zotero tiennent les mêmes promesses. C'est l'objet de la passe.

**Trois changements de Zotero 11 pris en compte d'avance**, lus dans la page développeurs :
`loadSubScript` refuse une adresse `jar:` sans `allowUnsafeURL`, `ownerGlobal` devient
`documentGlobal`, et un greffon sans plafond de version finit désactivé.
