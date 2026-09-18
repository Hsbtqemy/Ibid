# Le noyau portable — décision de runtime

*16 septembre 2026. Prise au cadrage, avant le premier commit de code.*

## La décision

Le noyau est écrit en **TypeScript** et tourne partout : bureau, greffon Zotero, mobile.
L'**océrisation** sort du processus — un outil invoqué sur des fichiers, dans le langage
qui lui convient. Le stockage est **SQLite**, un seul écrivain, qui est le noyau.

## Ce qui a été corrigé

Le cadrage affirmait que l'étanchéité `core/` ↔ `coques/` rendait réversible le choix de
la première coque, et reportait la décision à REN-1. C'était faux, et la phrase a été
réécrite.

L'étanchéité organise le code ; elle ne franchit pas une frontière de runtime. Un greffon
Zotero 7 est du JavaScript qui vit dans le processus de Zotero : il ne chargera jamais un
noyau Python. L'option « greffon » supposait donc, sans que ce soit dit, l'une de ces
trois choses — embarquer un interpréteur par plateforme, faire parler le greffon à un
service local, ou réécrire le noyau. Aucune n'était gratuite, et aucune n'était reportable
à REN-1 sans avoir déjà écrit du rendu qu'il faudrait jeter.

## Les contraintes, et pourquoi elles ne laissent qu'une réponse

Quatre, et elles sont toutes fermes : le local-first n'est pas négociable — quelqu'un qui
confie vingt ans de lectures à cet outil ne les met pas chez un hébergeur ; le mobile est
au cahier des charges ; le greffon Zotero doit rester possible ; un seul processus écrit
dans le fichier.

Le service local sur la boucle locale résout le greffon de bureau et ne résout rien du
mobile : on ne fait pas tourner un service sur un téléphone. Le serveur distant fait
tomber le local-first. Reste un noyau qui tourne dans le runtime commun aux trois cibles.

## L'avantage Python, mesuré

La question posée était : cet avantage porte sur quoi, exactement ? Repris composant par
composant, il ne résiste qu'à un seul endroit.

`citeproc-py` joue même contre le camp qu'il défendait : l'implémentation de référence de
CSL est **citeproc-js**, c'est elle qui passe la suite de tests du projet, et c'est elle
que Zotero embarque. Le rendu bibliographique gagne au changement de runtime.

L'extraction PDF a `pdf.js`, qui est de Mozilla, qui est solide, et qui est déjà le moteur
du lecteur de Zotero. L'EPUB est du XHTML dans un zip. La génération docx n'est pas un
verrou non plus : le banc de mesure du cadrage donnait l'OOXML assemblé à la main à
1,6 ms contre 171 ms pour `python-docx` — assembler du XML dans un zip, n'importe quel
langage sait le faire.

Reste l'**océrisation**, où la chaîne sérieuse est en Python ou en binaire natif. Ce n'est
pas une bibliothèque qu'on appelle en boucle : c'est un traitement par lots, sur un
fichier, qui rend un fichier. Il sort du noyau sans rien lui coûter.

## L'argument qui a emporté la décision

Une scission en deux langages était défendable et le découpage était propre. Son coût réel
n'est pas la double chaîne d'outillage : c'est que les règles qui ne doivent jamais
diverger — le pliage de TYP-1, le tri des locus — existeraient en deux exemplaires, avec
deux suites de tests. Cet écart-là ne se voit pas. Il se manifeste par une recherche qui
rate silencieusement, c'est-à-dire par le défaut exact que TYP-1 existe pour éliminer.
L'architecture aurait réintroduit le problème que le chantier doit résoudre. Pour une aire
réduite à l'océrisation, c'est très cher payé.

## Deux points qui n'avaient pas été posés

**La collation.** Trier correctement du grec, de l'hébreu ou du français demande ICU.
JavaScript l'a en standard avec `Intl.Collator`, présent dans Node, dans les navigateurs
et dans les runtimes mobiles ; Python exige PyICU, une extension C pénible à installer sur
les trois plateformes. Pour une clé de tri de locus montée au rang d'invariant, ce n'est
pas un détail.

**Les unions fermées.** `locus_form`, les rôles de version, les profils de rendu sont des
ensembles finis. Un `switch` non exhaustif devient une erreur de compilation — c'est la
classe de défaut qu'on ne voit pas autrement, le cas oublié au moment de rendre.

## Ce que ça coûte

**La courbe d'apprentissage.** Le noyau s'écrit dans le langage le moins maîtrisé de la
maison. Compter deux à trois mois avant d'être rapide, et l'accepter dans le planning
plutôt que d'en être surpris au troisième chantier. Deux choses l'adoucissent : le coût
est dans l'écosystème, pas dans le langage — rester au style de `pilote`, Node ESM sans
dépendances, réduit l'inconnu au système de types ; et l'ordre des chantiers aide, MOD-1
étant surtout du SQL nu et TYP-1 étant petit, pur et massivement testable.

**Le retrait de types de Node n'accepte pas tout TypeScript.** Il enlève les
annotations sans jamais compiler, ce qui interdit ce qui produirait du code — `enum`,
espaces de noms, propriétés déclarées dans les paramètres du constructeur — et, mesuré
sur ce dépôt, une requête de type sur un champ privé (`typeof this.#cfg`). La parade est
toujours la même : nommer le type au lieu de le dériver. C'est le prix de l'absence de
chaîne d'outillage, et il se paie à l'écriture plutôt qu'au démarrage.

**Le pliage ne s'hérite plus du langage.** JavaScript n'a pas d'équivalent de
`str.casefold()` : `"ς".toLowerCase()` reste `"ς"`. La règle doit s'écrire. C'est en
réalité la confirmation qu'elle ne devait être déléguée à la bibliothèque standard
d'aucun langage — elle est un objet du domaine, versionné et testé.

**Trois choses à refaire.** Le banc docx est à refaire dans le runtime retenu, le chiffre
`docxtpl` ne valant plus. L'arbitrage CSL de REN-1 se réécrit autour de `citeproc-js`. Et
la cible de veille de l'inventaire change de fichier, avec un seuil à réévaluer : le
TypeScript est plus verbeux, 800 lignes n'y représentent plus le même volume de règles.

## Ce qui reste à vérifier

Le socle Gecko de Zotero expose-t-il **FTS5** ? Personne ne le sait ici. L'inférence
tentante — le lecteur PDF de Zotero indexe le plein texte — penche probablement du mauvais
côté : Zotero semble avoir construit son propre index de mots, ce qui suggère plutôt que
FTS n'était pas disponible. Aucune inférence ne remplace le test : créer une table
virtuelle FTS5 depuis un greffon d'essai, dix minutes.

Si FTS5 manque, la réponse n'est pas de renoncer au greffon. La clé de recherche étant une
colonne à nous, la tokenisation nous appartient déjà ; un index inversé maison reste
possible. Il faut savoir ce qu'on y perd : les positions, la recherche de locution, la
mise à jour incrémentale et le classement. Plan B assumé, pas équivalent.

## Ce qui ferait revenir sur la décision

Que le mobile sorte du cahier des charges — la scission en deux langages redeviendrait
alors la meilleure option, l'essentiel du gain Python revenant à l'import.

Rien d'autre. En particulier, ni l'absence de FTS5 dans Gecko, ni l'abandon du greffon :
dans les deux cas la question mobile demeure, et la réponse ne change pas.
