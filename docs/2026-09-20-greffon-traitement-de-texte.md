# Le greffon de traitement de texte — ce que la source de Zotero en dit

*20 septembre 2026. Lecture de `zotero/zotero-word-js-integration`, avant toute décision.*

Aucune décision n'est prise ici. Ce document note ce qui a été **lu dans la source** de
Zotero, ce qui en est **inféré**, et ce que ça changerait pour ce projet — de façon qu'un
cadrage ultérieur parte de faits plutôt que de souvenirs.

> **Précaution.** Tout ce qui suit a été lu sur la branche `master` du dépôt public, le
> 20 septembre 2026. Zotero 10 est sorti le 17 août. Ce complément n'est **pas publié** :
> l'équipe l'annonce en attente de correctifs côté Microsoft. Ce qu'on lit est donc un
> état de travail, pas un produit — et c'est une information en soi.

## Ce qui a été lu, et qui est vérifié

**Le complément parle directement au service local.** `src/commands/config.js` tient une
seule adresse :

```js
const ZOTERO_CONFIG = {
	CLIENT_NAME: 'Zotero',
	ZOTERO_URL: 'http://127.0.0.1:23119/', // TODO: configuration
}
```

et `src/commands/http.js` est un `XMLHttpRequest` nu. **Aucun pont par extension de
navigateur dans ce code.** Le forum en discute pour Word Online ; sur Word de bureau, le
volet de tâches tourne dans une vue web locale et joint `127.0.0.1` sans détour.

**Le protocole est un RPC INVERSÉ**, et c'est le point le plus important de toute cette
lecture. Deux points d'entrée :

- `POST connector/document/execCommand`, avec `{ command, docId }` ;
- `POST connector/document/respond`, avec le résultat.

La boucle : le complément annonce une commande et l'identifiant du document ; **Zotero
répond en nommant la méthode que le complément doit exécuter** ; le complément l'exécute
sur le document et renvoie le résultat ; et ainsi de suite jusqu'au bout.

Les méthodes vues sont des gestes de document, pas de bibliographie : `insertField`,
`setText`, `delete`, `convertPlaceholdersToFields`, `importDocument`, `exportDocument`.

**Le complément ne sait rien des citations.** Ni CSL, ni styles, ni tri, ni abréviations.
Il sait ouvrir un champ, y écrire, le retrouver, l'effacer. Toute l'intelligence reste
dans l'application.

**Les citations sont de vrais champs Word.** `src/commands/wordJs.js` — qui est une suite
d'essais de l'API, non l'intégration finie — montre `insertField('Replace', 'Addin')` puis
`field.code = 'ADDIN test'`, et `field.track()` pour les modifications suivies. C'est le
mécanisme du greffon historique : un champ `ADDIN` dont le code porte la citation sous
forme lisible par la machine.

**Les préférences du document vivent dans les propriétés personnalisées**, préfixées
`ZOTERO_PREF` et **découpées en tranches de 255 caractères**, Word ne permettant pas plus
long par propriété.

**Le manifeste** demande `WordApi 1.5`, la permission `ReadWriteDocument`, l'hôte
`Document`, et sert son code depuis `https://127.0.0.1:3000/commands.html` en
développement — donc en **HTTPS sur la boucle locale**, avec ce que ça suppose de
certificat.

**Et le dépôt est un échafaudage.** `src/commands/zotero.js` ne contient que `debug`,
`logError` et `getString`. Il y a `src/commands` et `src/dialog`, un manifeste, un
webpack. Ce n'est pas une intégration terminée qu'on lit : c'est une sonde sur l'API de
Word.

## Ce qui en est inféré, et qui reste à vérifier

- **Pourquoi `WordApi 1.5`** : c'est le niveau où l'API JavaScript de Word expose les
  champs. Si c'est exact, ça explique à la fois la tardiveté du complément et l'attente
  de correctifs — le mécanisme central n'est disponible que sur les versions récentes, et
  pas sur toutes les plateformes.
- **Le pont par extension de navigateur** ne concernerait que Word Online, où le volet est
  servi depuis une origine Microsoft dans un vrai navigateur. À confirmer sur le fil du
  forum plutôt que déduit.
- La forme exacte du code de champ — ce que `ADDIN ZOTERO_ITEM …` porte réellement — n'a
  pas été lue ici.

## Ce que ça change pour ce projet

**Le RPC inversé est une forme que ce dépôt connaît déjà.** C'est, trait pour trait, le
contrat d'exécutant d'OCR-1 : le noyau décrit ce qu'il veut, un programme extérieur
l'exécute, et le noyau reste le seul à décider. Un greffon Word ne serait donc pas un
second cerveau à écrire, mais **un second exécutant** — avec son contrat, sa validation, et
la même règle : ce qui décide vit dans le noyau.

C'est une bonne nouvelle sur le coût, et une meilleure encore sur la cohérence : la moitié
chère d'un greffon de traitement de texte — connaître CSL, les styles, les profils — est
déjà écrite dans REN-1.

**Ce qui manque vraiment est le champ.** `noyau/rendu/docx.ts` écrit du texte statique : il
n'y a ni `w:fldChar` ni `w:instrText`. Tant que la citation collée n'est pas un champ qui
porte de quoi se reconstruire, changer de style ne reformate rien et corriger une source ne
met rien à jour. **C'est ça, la valeur d'un greffon**, et ce n'est pas du formatage.

**Trois contraintes à porter, et elles sont dures.**

1. Le complément est **servi**, donc hébergé : un manifeste pointe une URL. Zotero s'en
   sort en développement avec `https://127.0.0.1:3000` et un certificat. Pour un produit
   qui promet de fonctionner sans réseau, c'est une friction à regarder en face, pas à
   contourner par l'astuce.
2. `WordApi 1.5` borne les versions de Word atteignables.
3. **Zotero n'y est pas arrivé.** Une équipe qui connaît Word mieux que quiconque a
   construit ce complément et ne l'a pas publié. Viser Word Online avant Word de bureau
   serait ignorer ce signal.

## Ce que je ferais, si la question revient

Ne pas commencer par Word. Commencer par **le champ** : apprendre à `docx.ts` à écrire un
champ `ADDIN` porteur de ce qu'il faut pour reconstruire la citation, et à le relire. C'est
utile tout de suite — un docx exporté devient reformatable — ça ne dépend d'aucune
plateforme, ça s'éprouve avec les essais qui existent déjà, et c'est le préalable de tout
greffon, quel que soit celui qu'on écrira un jour.

Le reste — manifeste, hébergement, dialogue, boucle `execCommand` — vient après, et sera
plus court qu'il n'en a l'air une fois que le champ existe.

## Sources

- `zotero/zotero-word-js-integration`, branche `master`, lue le 20 septembre 2026 :
  `manifest.xml`, `src/commands/{config,http,session,zotero,wordJs}.js`, `src/dialog/`.
- Fil du forum Zotero, « Exploring Zotero integration for Word Online (Word on the web) ».
- `zotero.org` n'était pas joignable depuis l'environnement de lecture ; le blog de la
  version 10 n'a donc pas été lu directement.

---

## Post-scriptum du 20 septembre : un document réel

Les pages ci-dessus sont écrites d'après la source du greffon. Un `.docx` produit par
Zotero 10.0.3 est arrivé depuis, et il corrige ou précise trois choses.

**Le champ est bien un `ADDIN`, et son contenu est du JSON CSL.** Le code de champ
s'écrit `ADDIN ZOTERO_ITEM CSL_CITATION {…}`, et le JSON porte `citationID`,
`properties`, `citationItems`, `schema`. Rien n'est écrit dans une note ni dans un
signet quand `fieldType` vaut `Field`.

**`properties.formattedCitation` est du RTF, pas du texte.** `{\scaps Bréan}` pour les
petites capitales, `{\i{}…}` pour l'italique, `n\super o\nosupersub{}` pour l'exposant,
et tout caractère hors ASCII en `\uc0\uNNN{}` — y compris U+00A0 et U+202F, qui sont
donc conservés dans le code de champ et pas seulement dans le texte affiché. Un
`plainCitation` en texte nu l'accompagne ; il aplatit l'exposant.

**La notice voyage avec le document.** Chaque `citationItem` porte son `itemData`
complet, en plus de ses `uris`. Un document se recompose donc sans la bibliothèque qui
l'a produit — ce qui est une bonne nouvelle pour l'interopérabilité, et la raison pour
laquelle un champ Zotero est lourd.

**Les préférences sont coupées en morceaux de 255 caractères.** Elles vivent dans les
propriétés personnalisées du document, sous `ZOTERO_PREF_1`, `ZOTERO_PREF_2`… parce
qu'une propriété Word ne porte pas davantage. Les lire veut dire les recoller dans
l'ordre du suffixe, et écrire un greffon veut dire les recouper. On y trouve
`zotero-version`, l'identifiant du style, `hasBibliography`, `fieldType` et `noteType`.

**Le `noteIndex` est dans le champ.** C'est lui qui permet à `position` de fonctionner :
l'état n'est pas dans le moteur au moment de la relecture, il est dans le document. Un
document rouvert se recompose donc intégralement, et c'est ce qui rend `Ibid.` stable
quand on insère une note au milieu.

---

## Second post-scriptum : le champ tient

« Ce que je ferais, si la question revient » disait : ne pas commencer par Word,
commencer par le champ. C'est fait, et **Zotero reconnaît les champs que nous
écrivons** — vérifié dans Word, sur une machine réelle, le 20 septembre.

Les trois contraintes dures listées plus haut — l'hébergement du complément,
`WordApi 1.5`, et le fait que Zotero lui-même n'ait pas publié le sien — portaient sur
le GREFFON. Aucune ne porte sur le champ, et c'est ce qui rend l'ordre de marche juste :
la valeur qu'on attendait d'un greffon (une citation qui se reformate, une source qui se
corrige) est acquise sans en écrire un seul, et par une pièce qui ne dépend d'aucune
plateforme.

Ce qui reste d'un greffon, maintenant que le champ existe : insérer une citation SANS
quitter le traitement de texte. C'est de l'ergonomie, pas de la capacité — et c'est une
décision à prendre en connaissance du prix, plutôt qu'un manque à combler.
