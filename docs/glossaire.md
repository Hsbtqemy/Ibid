# Glossaire

Ce document définit **les mots**, pas les colonnes. Le schéma se lit dans le SQL des
migrations, qui est nu exactement pour ça : deux descriptions d'un même schéma finissent
par diverger, et celle qui dérive est toujours la prose.

À lire avant d'écrire une ligne : le domaine est la philologie, plusieurs mots y ont un
sens technique qui n'est pas celui de la langue courante, et deux d'entre eux sont des
faux amis entre le français et l'anglais.

---

## Les objets

**`passage`** — un lieu textuel dans l'œuvre, indépendant de toute édition. C'est
l'ancrage de tout le reste. « Rép. 514a » désigne un passage ; il existe avant qu'on
sache dans quelle édition on le lit, et il survit au changement d'édition.

**`locus`** — l'adresse du passage : la référence qui le désigne. Le passage est
l'entité, le locus est son adresse. Il se décrit par deux colonnes distinctes, parce que
deux choses s'y cachent : la **forme** (`locus_form`), qui commande comment la valeur se
parse et s'ordonne, et qui est un ensemble fermé ; et le **système** (`locus_system`), le
nom conventionnel de la numérotation — Stephanus, Bekker, Diels-Kranz, BHS —, qui est
ouvert et que l'utilisateur peut étendre. Un locus porte toujours une clé de tri
(invariant 6) : sans elle, « le livre VII dans l'ordre du texte » est infaisable.

Un passage peut n'avoir **aucun** locus, et ce sera le cas le plus fréquent : un
surlignage de PDF n'apporte qu'une page, et la page appartient à la version.

**`text_version`** — une réalisation particulière du passage : l'original, une traduction
publiée, une traduction personnelle, une translittération, une orthographe modernisée.
Les versions ne forment pas une liste plate sous le passage mais un petit graphe : une
translittération est dérivée d'une version, pas du passage — on translittère *le grec*.

Plusieurs versions peuvent être en langue originale sans que ce soit une anomalie : un
texte grec perdu mais conservé en syriaque et en arménien, une auto-traduction, deux
recensions. Aucune contrainte d'unicité ne s'y oppose ; ce qui est unique, c'est le
**texte de base** du passage, celui qui s'affiche par défaut.

**`passage_use`** — l'acte de citer : l'emploi d'un passage dans un contexte, avec le
`claim` qu'il sert à établir. Il s'ancre sur le **passage**, parce qu'un profil « grec et
traduction en regard » est un seul acte de citation pour deux versions rendues, et parce
que le raisonnement survit au changement d'édition alors que la traduction citée n'y
survit pas. Les versions effectivement rendues sont listées à part, dans l'ordre ; le
locator cité suit ces versions, jamais l'usage.

**`claim`** — ce que la citation sert à établir. Pour le chercheur, c'est l'appareil
critique vivant : il interroge sa base par les idées, pas par les auteurs. Pour
l'étudiant, c'est le recto de la carte de révision. Un `claim` n'est jamais obligatoire —
réviser une version contre une autre n'en demande aucun.

**`text_raw`** — le texte fidèle à la source, jamais modifié (invariant 1). Toute mise en
forme s'applique au rendu. Tout ce qui est calculé à partir de lui — clé de pliage, clé
de collation — vit ailleurs et se recalcule.

---

## Deux faux amis

**« citation » / `citation`.** En anglais, *quotation* est le texte cité et *citation*
est l'acte de citer ; en français, « citation » désigne le texte. Les deux lectures
restant plausibles en contexte, le mot serait un piège quotidien dans un projet qui parle
les deux langues. D'où : le schéma dit **`passage_use`** pour l'acte — moche et sans
piège — et « citation » garde son sens français dans le pilotage, les notes et les
libellés d'interface. La phrase du dépôt reste juste : l'unité première est la citation,
au sens français, c'est-à-dire le texte.

**« témoin » / `witness`.** Le mot a été envisagé pour `text_version`, puis écarté — et
il faut dire pourquoi, sans quoi quelqu'un le reproposera. En critique textuelle, un
témoin est un objet documentaire qui **atteste** un texte : un manuscrit, un papyrus, une
édition ancienne. Une traduction moderne n'atteste rien, et une édition critique est
constituée *à partir de* témoins, elle n'en est pas un. Le mot promettrait donc un
apparat critique que le schéma ne livre pas, au lecteur le mieux armé pour le relever. Et
il coûterait une option : si l'apparat arrive un jour, le mot juste serait déjà pris.

---

## La règle des mots importés

**Le mot nu appartient au domaine ; tout sens importé porte le préfixe de son système.**

Le mot `version` seul est proscrit comme nom de colonne. Le domaine garde `text_version`.
Zotero, qui a deux compteurs sans rapport entre eux, les porte explicitement :
`zotero_library_version` pour la version de bibliothèque, `zotero_item_version` pour
celle d'un item. Le cache local des champs bibliographiques est `zotero_item_cache`.

La règle vaut pour la prochaine source qu'on branchera.

---

## Les deux clés dérivées, à ne jamais confondre

**La clé de pliage** sert à *rapprocher*. Elle a le droit de sur-rapprocher, jamais de
sous-rapprocher : une correspondance en trop se voit et s'écarte, une correspondance
manquante se cache et fait croire que le mot n'est pas dans la base. Elle porte le numéro
de la règle qui l'a produite, pour qu'un changement de règle rende les lignes périmées
repérables.

**La clé de collation** sert à *ordonner*. Elle respecte l'orthographe : « å » après « z »
en suédois, « ñ » après « n » en espagnol, « ı » et « i » distincts en turc.

Si un seul artefact servait aux deux, le pliage serait indéfendable. Séparés, ses limites
sont bornées et assumées.
