---
chantier: MOD-2
statut: livré
---

# MOD-2 — les quatre axes de classement

**Arrêté sur** — le rôle et l'autorité comme axes, commit `abfafcc`, 23 septembre : le crible de la recherche contre le schéma est vide. Avant lui, trois axes de plus, commits `f2511e9` et `f78d831`, même jour : l'adresse dans l'œuvre, qui filtre et ORDONNE — la phrase de l'invariant 6 avait enfin sa porte —, la marque « à vérifier » avec son moteur, et le claim. Avant eux, les deux versions quand une traduction répond, commit `aaa8e3e`, même jour. Avant lui, le traducteur comme axe de version, commit `423c7f0`, même jour : ce
qui répond est sa traduction, pas le texte de base. Avant lui, l'œuvre et l'auteur devenus
deux axes de recherche, commit `4651d34`, même jour : ils s'entraient et se lisaient
ensemble, et ni l'un ni l'autre ne se cherchait. Avant eux, le retrait d'un usage, geste vers lequel `supprimer` renvoyait sans
qu'il existe, commit `c28080f`, 22 septembre. Avant lui : la passe adverse, qui a trouvé qu'un usage
sans version nommée ne protégeait pas la citation qu'il emploie, commit `dd3640d`, 19
septembre. Les quatre axes existent, et deux commandes les exercent : `classer` et
`ranger`.

## Reste

### Arbitrages
- [x] Trancher la profondeur maximale du thésaurus
- [x] Trancher si une facette est une table dédiée ou une colonne sur la version

### Axes
- [x] Une recherche sur un tag parent remonte les citations portant ses descendants
- [x] Une citation appartient à plusieurs collections sans être dupliquée
- [x] Promouvoir un tag libre dans le thésaurus conserve toutes ses affectations
- [x] Renommer un nœud du thésaurus ne casse aucune affectation existante
- [x] Les facettes se filtrent sans passer par le nuage de tags
- [x] Une affectation survit au renommage parce qu'elle pointe un identifiant et jamais un libellé

### Usage
- [x] La même citation portée par deux collections y porte deux `claim` distincts
- [x] Supprimer une collection ne supprime aucune citation
- [x] Une citation sans aucun usage déclaré reste retrouvable
- [x] Un usage se retire par un geste nommé, qui annonce ce qui part avec lui et laisse la citation entière

### Ce que la question du 23 septembre a ajouté
- [x] « Mes citations de Platon » et « mes citations de la République » sont deux questions, et chacune a son axe
- [x] Un traducteur n'est pas un auteur : chercher par auteur ne rend jamais les traductions comme telles
- [x] Une œuvre ou une personne disparue s'annonce avec les manquants d'une recherche, comme un tag
- [x] Les deux facettes de l'écran comptent en citations, et le compte est celui qu'un clic rend
- [x] Le traducteur comme axe à part, de VERSION : « dans la traduction de Chambry » rend les mots de Chambry, jamais le texte de base
- [x] Une traduction qui répond vient avec le texte de base : la citation est le passage, et on lit les deux versions
- [x] « Mes citations du livre VII, dans l'ordre » : l'adresse filtre par les mêmes rangs qu'à la saisie, et la liste sort dans l'ordre du texte — invariant 6
- [x] Une cote se cherche par son libellé, à l'identique, et refuse des rangs ; les refus d'adresse sont nommés avant la requête
- [x] « Ce qu'il me reste à relire » et « ce que ce moteur a lu » se demandent, par la même sous-requête que la marque affichée
- [x] Le claim se cherche, casse indifférente et accents tels quels : la citation par ce qu'elle a servi à établir
- [x] « Mes traductions personnelles » : le rôle et l'autorité sont deux axes, et un mot hors du vocabulaire du schéma est refusé nommément

### Ce que la passe adverse a ajouté
- [x] Un usage qui ne nomme aucune version protège tout de même la citation qu'il emploie

### Ce que la seconde pose a ajouté
- [x] Un usage ne rend que des versions du passage qu'il cite
- [x] Un passage cité deux fois dans la même collection n'y figure qu'une fois
- [x] Le noyau s'exerce en ligne de commande, thésaurus et collections compris
- [x] Une citation désignée par ses mots ne se tranche pas toute seule quand plusieurs répondent

### Ce que la première pose a ajouté
- [x] Une boucle dans le thésaurus est refusée, y compris celle qu'une contrainte de table ne voit pas
- [x] Supprimer un concept retire ses affectations et aucune citation
- [x] Supprimer un nœud dont d'autres pendent est refusé
- [x] L'ordre alphabétique des concepts est celui de la langue, et non celui des octets

## Contexte

### Le geste qui manquait, 22 septembre

La vérification de ce qui pend d'une citation (voir MOD-1, même jour) a trouvé que deux
refus du noyau — celui de `supprimer`, celui d'`oublier` — renvoyaient vers « retirer
l'usage d'abord », et que rien ne le faisait. Supprimer une collection détache ses usages,
exprès, parce qu'un claim est du travail qui survit au chapitre ; c'était la seule chose
qui touchait un `passage_use`. Une citation citée une fois était donc ineffaçable.

`retirerUsage` suit la forme de `supprimer` : annoncer, n'écrire que sur demande. Il n'a
rien à refuser — un usage n'a pas de dépendant qu'on ne puisse perdre — mais il dit ce qui
part : le claim, la carte de thème. Commit `c28080f`. Reste hors de ce chantier : l'écran ne
liste pas les usages d'une citation et ne sait donc pas en retirer un, ce qui est à IHM-1.


Quatre mécanismes distincts, parce qu'ils ne se comportent pas pareil : les collections
sont des contenants de travail qui naissent et meurent ; le thésaurus est hiérarchique et
contrôlé, il se stabilise et se partage ; les tags libres sont la soupape indispensable
pour capturer à 23 h sans rien valider ; les facettes sont des champs structurés qui
n'ont rien à faire dans un nuage de tags.

`quote_use` est la pièce centrale : l'usage d'une citation dans un contexte, avec le
`claim` qu'elle sert à établir. Pour le chercheur c'est son appareil critique vivant — il
interroge sa base par les idées, pas par les auteurs. Pour l'étudiant c'est le recto de
la carte de révision. Un seul objet, deux produits.

## Décisions du cadrage

**Le tag libre et le nœud de thésaurus sont la MÊME ligne**, posé le 19 septembre 2026.
Le cadrage le demandait sans tout à fait le dire : « promouvoir un tag libre devient un
changement de nature du nœud et non un déplacement de données ». Ce n'est réalisable
qu'à une condition — qu'ils ne se distinguent que par ce qu'ils déclarent d'eux-mêmes.

Deux tables séparées auraient obligé, à la promotion, à créer une ligne ailleurs et à
repointer toutes les affectations. C'est exactement l'opération qui perd des données un
jour où elle est interrompue, et la case « conserve toutes ses affectations » aurait
reposé sur la prudence du code plutôt que sur la forme des données. Ici, promouvoir est
un `UPDATE` d'une colonne, et les affectations n'ont aucune raison de bouger.

**L'affectation porte sur le PASSAGE et non sur la version.** Invariant 2 : le passage
est le lieu textuel dans l'œuvre. « Mimèsis » qualifie ce que le passage dit, pas la
traduction par laquelle on le lit — sans quoi le même thème devrait être réaffecté à
chaque version, et une recherche par tag manquerait les autres.

**Les boucles longues se refusent dans le noyau, pas dans la base.** Un `CHECK` ne
regarde qu'une ligne : il attrape « A est son propre parent » et rien d'autre. Rattacher
un ancêtre sous son descendant demande de descendre l'arbre, donc du code. C'est écrit
ici parce que la garantie n'est pas là où on la chercherait.

**L'ordre alphabétique se fait après lecture, jamais en SQL.** `noyau/typo/collation.ts`
annonçait la conséquence ; c'est le premier endroit où elle se paie. Un `ORDER BY`
placerait « étude » et « œuvre » après « zèbre ». Et `sort_label` n'est pas une clé de
collation — JavaScript n'en produit pas — mais une forme à trier, qui sert quand elle
diffère du libellé : « Rhétorique, La » pour « La Rhétorique ».

**Aucune profondeur maximale dans le schéma.** Liste d'adjacence et `WITH RECURSIVE`, que
SQLite sait faire. Une limite, s'il en faut une, est une décision d'interface — pas une
contrainte à graver dans les données.

**Les affectations pointent des identifiants, jamais des libellés.** Ça fait tomber trois
cases d'un coup : le renommage d'un nœud ne casse rien, promouvoir un tag libre devient un
changement de nature du nœud et non un déplacement de données, et la recherche sauvegardée
de RCH-1 survit au renommage — à condition d'être elle aussi un prédicat structuré qui
référence des identifiants, et non une chaîne de requête.

**Une collection contient des USAGES, pas des citations**, posé le 19 septembre 2026.
C'est ce qui rend la case « deux `claim` distincts » réalisable sans dupliquer quoi que
ce soit : ce qui appartient à un chapitre est l'acte de citer, avec ce qu'il sert à
établir ; le texte cité n'appartient à personne. Si la collection tenait la citation, les
deux raisonnements devraient cohabiter sur une seule ligne — ou l'un des deux se perdrait.

`passage_use` existait depuis MOD-1 et portait déjà son `claim`. Il ne lui manquait qu'une
colonne : dans quel travail il s'inscrit. Elle est en `ON DELETE SET NULL` et non
`CASCADE` — supprimer une collection ne supprime aucune citation, la case l'exige, mais ne
doit pas non plus emporter les usages. Un `claim` est du travail de chercheur ; il survit
au chapitre qui l'a fait naître et se rattache ailleurs. C'est le raisonnement de
l'invariant 5, appliqué entre nos propres tables : ce qui contient ne détruit pas ce
qu'il contenait.

**La langue est la facette, et elle n'est pas un tag.** Elle vit dans une colonne de la
version, et se filtre sans thésaurus, sans affectation, sans qu'un tag ait jamais été
posé. Les deux ne se confondent pas : l'affectation porte sur le PASSAGE — le thème
qualifie ce que le passage dit, pas la traduction par laquelle on le lit —, la langue
porte sur la VERSION, puisque le même passage est grec et français à la fois. Les
mélanger rendrait « mes citations grecques sur l'éthos » indécidable.

**Deux commandes, parce que le noyau s'exerce en ligne de commande.** `classer` et
`ranger`. Sans elles, le thésaurus n'aurait existé que pour les tests, et la première
question qu'on se pose devant sa base — « qu'est-ce que j'ai tagué, et sous quoi ? » —
serait restée sans réponse. Ce qu'elles partagent — refuser l'ambiguïté plutôt que de
prendre « la première qui répond », annoncer un index périmé (invariant 7) — vit dans
`noyau/modele/designer.ts` plutôt que dans chacune.

**Un usage qui ne nomme aucune version protège la citation**, corrigé le 19 septembre.
« Une citation employée dans un travail ne s'efface pas sous le travail qui l'emploie » ne
tenait que pour l'une des deux formes du même fait : `supprimer` comptait les usages dans
`passage_use_version`, alors que citer sans nommer de version est la forme ORDINAIRE d'un
usage — le schéma le dit, « liste vide : on retombe sur le texte de base ». Ces usages-là
ne laissaient aucune trace, donc ne bloquaient rien, et le `claim` survivait en pointant
un passage devenu muet.

Un essai affirmait le défaut — « la version peut partir, le passage non ». Il sonnait juste
et c'est lui qui l'a fait passer. À retenir : une case cochée par un essai qui raisonne
faux est plus dangereuse qu'une case restée ouverte.

**Pas de mécanisme de facettes pour l'instant.** Une seule facette est imposée par les
invariants et par RCH-1 : la **langue**, portée par la version, sans laquelle « une requête
restreinte à une langue ignore les autres versions du passage » est infaisable. Les autres
— siècle, genre, type d'œuvre — sont pour l'essentiel dérivables de ce que Zotero possède
déjà. Poser un mécanisme générique avant de savoir lesquelles survivent à l'usage, ce
serait de l'EAV par anticipation. La question se rouvrira avec des données réelles sous les
yeux.
