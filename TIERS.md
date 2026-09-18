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
