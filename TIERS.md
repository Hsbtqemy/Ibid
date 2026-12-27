# Composants tiers

Ce que le dépôt embarque ou dépend, et ce que leurs licences exigent de nous.

Le noyau a vocation à être publié ; ce fichier existe pour que cette vocation ne se
heurte pas un jour à une obligation qu'on aurait contractée sans la noter. Il se relit
avant chaque ajout de dépendance.

---

## `citeproc` — le moteur CSL

**Version** 2.4.63 · **Licence** `CPAL-1.0 OR AGPL-1.0` · **Auteur** Frank Bennett,
copyright 2009-2019 · **Dépendances propres** aucune

C'est `citeproc-js`, l'implémentation de référence de CSL : celle qui passe la suite de
tests du projet CSL, et celle que Zotero embarque. Sans elle, aucune référence
bibliographique ne peut sortir dans le style choisi par l'utilisateur, et le produit
n'accomplit pas ce qu'il promet à son second public.

**Nous retenons CPAL-1.0**, l'alternative que la licence offre. C'est du copyleft *par
fichier*, sur le modèle de la MPL : l'obligation porte sur les fichiers de `citeproc`
eux-mêmes — les modifier oblige à publier la modification — et non sur le code qui s'en
sert. Le code de ce dépôt reste donc sous sa propre licence, l'AGPL-3.0-or-later
(voir `LICENSE`).

**Ce que ça nous impose, concrètement :**

- ne pas modifier `citeproc_commonjs.js` sans publier la modification. Nous ne le
  modifions pas : il est pris tel quel depuis npm ;
- conserver sa notice de copyright et sa licence, qui voyagent dans le paquet ;
- afficher une mention d'attribution. Elle est dans l'aide des commandes qui rendent
  une référence, et dans ce fichier.

**Mention d'attribution :**

> Références bibliographiques produites par citeproc-js, © 2009-2019 Frank Bennett,
> sous licence CPAL-1.0.

**Ce qu'on a écarté, et pourquoi.** Réécrire un moteur CSL : plusieurs mois pour un
résultat inférieur, sur une spécification que l'implémentation de référence sert déjà.
Déléguer le rendu à Zotero : ce serait choisir le greffon comme première coque sans le
dire — décision prise ailleurs, voir `docs/2026-09-16-noyau-portable.md`.

**Ce qui renverserait la décision.** Un moteur CSL sous licence permissive qui passe la
suite de tests du projet CSL. Il n'en existe pas au 18 septembre 2026.

---

## Les localisations CSL

**Fichiers** `noyau/rendu/locales/locales-fr-FR.xml`, `locales-en-US.xml` ·
**Licence** CC-BY-SA 3.0 · **Origine** `citation-style-language/locales` ·
**Traduction française** Grégoire Colly

Un style CSL ne porte pas ses mots. Il dit « mettre ici le terme *editor* », et c'est une
localisation qui décide si ça s'écrit « éd. », « ed. » ou « Hrsg. ». Sans elle, une
référence française sort en anglais — « in » pour « dans », « trans. by » pour
« trad. par » — ce qui est pire qu'une référence absente : elle a l'air juste.

**Pourquoi versées ici plutôt que lues chez Zotero.** Mesuré sur une installation réelle
le 18 septembre 2026 : le dossier de données n'en contient aucune, et rien ne répond dans
le dossier d'installation — Zotero les empaquette dans une archive interne. Un chemin
deviné changerait à la prochaine version de Zotero ; ces fichiers changent une fois tous
les cinq ans.

**Ce que ça nous impose.** Attribution — elle est ci-dessus et dans chaque fichier, qui
porte son propre `<rights>`. Partage à l'identique : une localisation que nous
modifierions resterait sous CC-BY-SA. Nous ne les modifions pas ; elles sont prises
telles quelles.

**`en-US` est là bien que personne ne la demande** : `citeproc` s'en sert de repli et
s'arrête sans elle.

---

## FSRS — l'ordonnanceur de révision

**Origine** `open-spaced-repetition/py-fsrs` 6.3.2 (FSRS-6) · **Licence** MIT ·
**Copyright** 2022 Open Spaced Repetition · **Forme** portage, pas dépendance

`noyau/memo/fsrs.ts` est un **portage en TypeScript** du code Python de `py-fsrs`, lu le
19 septembre 2026. Rien n'est installé, rien n'est appelé : le code est ici, et c'est
précisément ce qui crée l'obligation. Une dépendance qu'on n'ouvre pas ne pose aucune
question de licence ; du code qu'on recopie en pose une.

**Pourquoi porter plutôt que dépendre.** Il n'y a pas de choix : le noyau est en
TypeScript pour tenir dans le processus d'un greffon Zotero et sur un téléphone, et une
dépendance Python n'y entre pas. `ts-fsrs` existe et est MIT, mais ajouter une dépendance
de sortie à un projet qui n'en a qu'une — `citeproc`, qui est irremplaçable — pour trois
cents lignes d'arithmétique se défend mal. Le portage est petit, il ne bouge que lorsque
FSRS change de version, et il est éprouvé contre les valeurs de l'original.

**Ce que ça nous impose.** Conserver la notice de copyright et le texte de la licence MIT
dans toute distribution. La ligne ci-dessus et l'en-tête de `noyau/memo/fsrs.ts` la
portent ; le jour où le noyau se publie, le texte intégral de la licence MIT
d'Open Spaced Repetition doit voyager avec lui. Rien d'autre : MIT n'impose pas de
partage à l'identique, et notre code reste sous sa propre licence.

**Ce qui n'est pas repris.** L'optimiseur — la partie qui réentraîne les vingt-et-un
paramètres sur l'historique d'un utilisateur — dépend de PyTorch et n'est pas portée. Les
paramètres par défaut, entraînés sur environ 700 millions de révisions, sont ceux du
projet ; les rendre réglables est une case ouverte de MEM-1, les réentraîner n'est pas au
programme.

**L'algorithme lui-même n'est pas la question.** FSRS est publié et décrit ; ce qui est
emprunté ici, c'est une *implémentation* — l'ordre des clauses, les bornes, les cas de
bord des paliers. C'est elle qui est sous MIT, et c'est elle qu'on crédite.

**Ce qui renverserait la décision.** FSRS-7, ou un changement de forme de l'état par
carte. Le portage se reprend alors sur la nouvelle version de référence, et les valeurs
d'épreuve de `tests/memo/fsrs.test.ts` se reprennent avec lui — elles viennent de la
suite d'essais de `py-fsrs`, et c'est délibéré : c'est elle qui fait foi, pas notre
lecture des formules.

---

## Electron — la fenêtre de l'appli de bureau

**Version** 45.8.2 · **Licence** MIT, et celles de Chromium et de Node qu'il embarque

Déclaré en développement, parce qu'Ibid lancé d'un terminal s'en passe ; mais il PART avec
l'appli que `npm run appli` assemble, et en fait presque tout le poids. Ses licences
demandent que leurs notices suivent : le paquet Mac les porte dans l'appli, sous
`Contents/Resources/licences`, et les autres à côté de l'exécutable.

**Ce que ça nous impose** : suivre ses versions. Une majeure sort toutes les huit semaines
et trois seulement sont entretenues ; une appli figée garde un navigateur qui ne reçoit
plus de correctifs.

---

## L'outillage de développement

Relevé le 19 septembre 2026 dans les paquets installés, et non supposé d'après leur
réputation.

| Paquet | Version | Licence | Ce qu'il fait ici |
|---|---|---|---|
| `typescript` | 5.9.3 | Apache-2.0 | Le contrôle de types. Rien n'est compilé : Node retire les annotations lui-même. |
| `@types/node` | 22.20.4 | MIT | Les types de la bibliothèque standard, sans lesquels le contrôle ne dit rien. |
| `pilote` | 0.1.0 | MIT | Le journal de bord. Dépendance `git+`, hors registre — c'est l'outil de l'auteur. |
| `esbuild` | 0.28.2 | MIT | Assemble le greffon Zotero en un seul fichier (`npm run greffon`). Ajouté le 13 décembre 2026. |
| `@electron/packager` | 20.3.1 | BSD-2-Clause | Assemble l'appli de bureau (`npm run appli`). Rien de lui n'y voyage. Ajouté le 25 décembre 2026. |
| `electron-builder` | 26.18.0 | MIT | Emballe l'appli en installeur Windows et en paquet Linux. L'installeur Windows porte le lanceur de NSIS (licence zlib/libpng), qui n'impose rien à ses utilisateurs. Ajouté le 25 décembre 2026. |

**Aucun des six n'entre dans ce que le produit livre.** TypeScript ne produit pas de
sortie — `noEmit` —, les types disparaissent au chargement, et `pilote` ne lit que
`pilotage/`. esbuild, lui, PRODUIT le greffon, mais rien de son code n'y voyage : il
assemble le nôtre, et n'ajoute qu'une dizaine de lignes d'aiguillage entre nos modules,
qui ne portent aucune notice de droits. Une version publiée d'ibid ne contient donc rien d'eux, et leurs
licences n'imposent rien à ses utilisateurs.

C'est le seul motif pour lequel elles sont notées ici sans y être discutées comme celle de
`citeproc` : **ce qui ne part pas n'oblige à rien**. La ligne reste utile le jour où l'une
d'elles cesserait d'être un outil pour devenir une dépendance de sortie ; il faudrait
alors la reprendre dans la section du dessus.

**`pilote` est une dépendance `git+`**, donc sans version figée par un registre. C'est
volontaire — l'outil et le dépôt avancent ensemble — et c'est aussi ce qui la rend fragile
pour quelqu'un d'autre : une installation depuis un clone frais dépend de l'accès à ce
dépôt-là. Le jour où le noyau se publie, cette dépendance devra sortir des
`devDependencies` ou devenir facultative.

---

## Les moteurs d'océrisation

Rien n'est embarqué : `outils/ocr/moteurs/` les lance dans un autre processus, et chacun
les installe sur sa machine. Aucune obligation ne pèse donc sur ce que nous distribuons.

| Composant | Version | Licence |
|---|---|---|
| RapidOCR, et ses modèles PP-OCRv6 | 3.10.1 | Apache-2.0 |
| ONNX Runtime | 1.32.0 | MIT |
| Pillow | 13.0.0 | MIT-CMU |
| pillow-heif | 1.9.0 | BSD-3-Clause |
| Tesseract, et ses modèles `tessdata_best` | celui de la machine ; 4.1.0 | Apache-2.0 |
