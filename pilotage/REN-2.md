---
chantier: REN-2
statut: interrompu
---

# REN-2 — l'index des passages cités

**Arrêté sur** — l'index lu depuis la base et rendu dans l'ordre du texte, plus les champs
`XE` et `INDEX` posés dans le docx, commit `3d61381`, 21 septembre. Reste l'épreuve de ces
champs dans Word — la seule chose qui donne de vraies pages — et l'arbitrage sur ce qu'un
usage doit savoir de sa place dans le document.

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

### Les champs que Word assemble
- [x] Chaque citation est marquée d'un champ `XE` portant l'œuvre et le locus
- [x] Les entrées survivent aux DEUX sorties du paragraphe, appel de note avant ou après la ponctuation
- [x] Le deux-points d'un titre est échappé, et ne coupe pas l'entrée au mauvais endroit
- [x] Un passage sans locus n'est pas indexé
- [x] L'index est nommé à part, et ne se mêle pas à un index des matières
- [x] Le champ d'assemblage affiche ce qu'il faut faire : un résultat vide se lit comme un bogue
- [ ] Un champ `XE` écrit par nous est reconnu par Word, et l'index s'assemble avec ses pages — vérifié DANS Word
- [ ] Un index assemblé donne les mêmes pages après repagination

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
