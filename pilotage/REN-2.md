---
chantier: REN-2
statut: interrompu
---

# REN-2 — l'index des passages cités

**Arrêté sur** — l'index construit par nous et paginé par le traitement de texte, commit
`15034bd`, 21 septembre : nos clés de tri pour l'ordre, des champs `PAGEREF` sur des
signets pour les pages. C'est l'épreuve dans Word qui a imposé ce partage — son propre
index trie alphabétiquement sur ce qui s'affiche. Reste l'épreuve des renvois, et
l'arbitrage sur ce qu'un usage doit savoir de sa place dans le document.

## Reste

### Arbitrages
- [ ] Trancher si un usage porte sa place dans le document, ou si elle se recalcule à chaque export
- [ ] Trancher ce qui fait entrée d'index quand un passage n'a pas de locus : rien, ou une entrée nommée autrement
- [ ] Trancher si l'index sort aussi en annexe de notre main, avec les rangs, en plus du champ que Word assemble

### L'index depuis la base
- [x] Une commande rend l'index des passages cités par une collection
- [x] L'ordre est celui du TEXTE, par la clé de tri du locus, et non celui de la saisie
- [x] L'index est groupé par ŒUVRE, et non par édition : deux tirages ne scindent pas une œuvre
- [x] Un passage cité plusieurs fois porte toutes ses occurrences, et leurs rangs
- [x] Ce qui n'a pas de clé de tri est rendu à part, et ne se glisse pas dans la liste ordonnée
- [x] Un passage sans locus se reconnaît à son texte, puisqu'aucun locus ne le nomme
- [x] Le rendu dit que ses nombres ne sont pas des pages
- [x] Une collection qui ne cite rien le dit

### L'index dans le document : notre ordre, ses pages
- [x] Chaque citation porte un signet, dont l'index donne la page
- [x] Le signet survit aux DEUX sorties du paragraphe, appel de note avant ou après la ponctuation
- [x] L'identifiant d'un signet est dérivé de son nom : deux documents rendus dans le même processus ont les mêmes octets
- [x] L'ordre de l'index est celui des clés de tri, et non l'ordre alphabétique de ce qui s'affiche
- [x] Les œuvres suivent leur titre de TRI : « La République » se range sous R
- [x] Un passage cité trois fois porte ses trois renvois, séparés par une virgule
- [x] Une tabulation sépare le libellé de sa première page — une virgule ne convient pas, un locus en contient déjà
- [ ] Les renvois `PAGEREF` donnent les bonnes pages — vérifié DANS Word
- [ ] Les pages restent justes après repagination, sans intervention

### Ce que l'index ne doit pas faire
- [x] Aucune migration : l'index LIT, il n'ajoute rien au schéma
- [ ] Un passage fusionné ne laisse pas deux entrées dans l'index — dépend de MOD-3
- [ ] Un index sur une collection supprimée ne perd pas ses usages, qui survivent orphelins

## Contexte

**Pourquoi ce chantier existe, et pourquoi il n'est pas de la dérive.** Il est né d'une
question posée le 21 septembre, après deux jours passés sur REN-1 à écrire des choses que
Zotero fait déjà : « on n'est pas en train de refaire Zotero ? ». La mesure disait oui en
partie — trois des cinq choses construites étaient sur son terrain. Puis la question
suivante a retourné le tableau : un tableau d'occurrences de citations, en philosophie, où
l'on cite plusieurs fois les mêmes passages, avec en annexe les pages du document où
chacun sert.

C'est l'appareil que Zotero ne peut pas produire, et pas par manque de soin : **son unité
est la source**. Il ne saura jamais qu'on cite trois fois le même endroit de la
*République*, ni dans quel ordre textuel ces endroits se suivent. Notre unité est la
citation, et un passage est un lieu textuel.

**Le champ et la relecture de REN-1 cessent d'être de la conformité.** Le champ marque
l'occurrence dans le document ; la relecture permet l'index d'un chapitre qu'on n'a pas
écrit avec l'outil. Ce sont les rails de ce chantier. La bibliographie, elle, reste ce
qu'on n'aurait pas dû faire.

**La page est le seul point dur.** Un `.docx` ne stocke aucune pagination — les pages
n'existent qu'après mise en page, et c'est le traitement de texte qui les calcule. D'où
deux voies, qui ne sont pas au même niveau de certitude.

La première est acquise : l'index depuis la base, dans l'ordre du texte, avec les rangs
des usages. Exact, vérifiable ici, et utile pour travailler — mais les rangs ne sont pas
des pages, et le rendu le dit en clair.

La seconde attend une épreuve : les champs `XE` et `INDEX`, que Word sait assembler avec
de vraies pages et recalculer à chaque repagination. La syntaxe est écrite de mémoire.
C'est exactement le statut qu'avait le champ `ADDIN ZOTERO_ITEM` avant d'être essayé sur
une machine réelle — et il s'est avéré juste à une convention près, les espaces qui
l'entourent. Tant que l'essai n'a pas eu lieu, cette voie est une proposition.

**Ce qu'un usage ne sait pas encore.** Où il tombe dans le document. Aujourd'hui l'index
se recalcule à chaque export, depuis l'ordre de création des usages — ce qui suffit pour
un document qu'on écrit, et ne suffit pas pour un document qu'on relit. C'est le premier
arbitrage, et il touche le schéma : le trancher avant d'avoir vu un vrai chapitre indexé
serait décider sans données.

## L'épreuve du 21 septembre, et ce qu'elle a renversé

La voie proposée la veille était de laisser Word assembler l'index lui-même, par des
champs `XE` et un champ `INDEX`. L'épreuve a eu lieu sur une machine réelle, et le
mécanisme marche : Word reconnaît les entrées, les groupe par œuvre — le deux-points fait
le sous-niveau — et applique ses styles `Index 1` et `Index 2`, que nous ne fournissons
pas et qu'il tire de ses propres défauts.

**Et il trie alphabétiquement sur ce qui s'affiche.** Mesuré :

| | |
|---|---|
| ordre du texte, par `sort_start` | Il. IX, 1 · **Rép. 9a** · Il. X, 1 · Rép. 10a · Rép. 514a |
| ordre de Word, alphabétique | Il. IX, 1 · Il. X, 1 · Rép. 10a · Rép. 514a · **Rép. 9a** |

« Rép. 10a » et « Rép. 514a » avant « Rép. 9a », parce que « 1 » et « 5 » précèdent « 9 »
dans l'alphabet. C'est exactement la faute que l'invariant 6 existe pour empêcher, et un
index locorum dans le désordre n'est pas un index locorum. Word range aussi « La
République » sous L, là où l'usage français ignore l'article initial. **Il ne peut pas
faire autrement** : nos clés de tri ne lui sont pas accessibles.

**D'où le renversement.** Chacun fait ce qu'il sait faire : nous ordonnons, Word compte.
Les pages viennent de champs `PAGEREF` renvoyant à des signets posés sur les citations —
le mécanisme de sa propre table des matières —, et l'ordre vient de nos clés. Les champs
`XE` et `INDEX` sont retirés : garder une voie dont on sait qu'elle produit le mauvais
ordre serait livrer une option fausse.

L'épreuve a aussi signalé des sauts de section avant et après l'index. Ils venaient de
`\c "1"`, et il n'y a plus de champ `INDEX` du tout.

**Ce que l'épreuve apprend au-delà de ce chantier.** Un mécanisme qui « marche » peut
produire exactement le mauvais résultat, et la différence ne se voit pas sur un document
d'essai à une page — les quatre entrées y étaient trop peu nombreuses et trop bien rangées
pour que le désordre apparaisse. Ce sont les clés de tri qui ont montré le défaut, pas la
sortie : on a comparé ce que Word rendait à ce que l'invariant 6 exige, et les deux
divergeaient. **Sans invariant écrit, ce défaut se découvrait à l'impression.**

Et un rappel de méthode, contre soi : l'instrument de mesure employé pour lire le document
produit était faux. `<w:t[^>]*>` attrape aussi `<w:tab/>`, donc la tabulation qu'on venait
d'ajouter paraissait absente. On a corrigé un code qui n'avait rien — avant de s'aviser
que c'était le regard qui mentait.
