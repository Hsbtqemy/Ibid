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
sert. Le code de ce dépôt reste donc sous sa propre licence.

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

## L'outillage de développement

Relevé le 19 septembre 2026 dans les paquets installés, et non supposé d'après leur
réputation.

| Paquet | Version | Licence | Ce qu'il fait ici |
|---|---|---|---|
| `typescript` | 5.9.3 | Apache-2.0 | Le contrôle de types. Rien n'est compilé : Node retire les annotations lui-même. |
| `@types/node` | 22.20.4 | MIT | Les types de la bibliothèque standard, sans lesquels le contrôle ne dit rien. |
| `pilote` | 0.1.0 | MIT | Le journal de bord. Dépendance `git+`, hors registre — c'est l'outil de l'auteur. |

**Aucun des trois n'entre dans ce que le produit livre.** TypeScript ne produit pas de
sortie — `noEmit` —, les types disparaissent au chargement, et `pilote` ne lit que
`pilotage/`. Une version publiée de Sitacion ne contient donc rien d'eux, et leurs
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
