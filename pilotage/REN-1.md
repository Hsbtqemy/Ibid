---
chantier: REN-1
statut: interrompu
---

# REN-1 — profils de rendu et presse-papier

**Arrêté sur** — la mise en forme au rendu, commit `ce35157`, 26 décembre (PR séparée vers `dev`) : italique, gras et
« je souligne » sortent, le surlignage jamais. Avant elle, l'export LaTeX, commit `9216d1d`, 16 octobre : le même document que le
docx, compilé pour de bon sous LuaLaTeX, grec et hébreu compris. Avant lui, le saut de
ligne, tranché et rendu, commit `97f553e`, 20 septembre : une
citation en vers reste en vers, dans le presse-papier comme dans le docx. Avant lui, un
caractère de contrôle qui rendait l'export docx illisible, commit `95f05e3`. Avant lui, la validation d'un profil, qui refusait les valeurs
fausses et acceptait les noms faux, commit `6a545a2`. Avant elle, l'export docx, qui pouvait
écraser une base et remplaçait le document précédent avant d'avoir produit le nouveau,
commit `b1ab8f0`. Avant lui : le
montage d'une citation sorti de la ligne de commande pour qu'une coque puisse l'appeler, et
le collage dans Word vérifié sur une machine réelle, appel de note compris. Reste le collage
dans LibreOffice.

## Reste

### Arbitrages
- [x] Trancher ce qu'un saut de ligne de `text_raw` devient au rendu : un vers, ou une coupure de page océrisée
- [x] Trancher les options d'espace avant les signes doubles et laquelle est le défaut
- [x] Trancher si les profils sont des enregistrements en base ou des fichiers éditables
- [x] Trancher le point d'entrée CSL
- [x] Trancher si la licence de `citeproc-js` est acceptable pour un noyau destiné à être publié

### CSL
- [x] Les styles installés dans Zotero sont recensés, avec leur format de citation
- [x] Une notice est rapatriée dans la forme que le moteur CSL sait lire
- [x] Une citation sort avec sa référence dans le style choisi par l'utilisateur
- [x] Les localisations nécessaires sont dans le dépôt, avec leur licence

### Rendu
- [x] Un locator s'annonce pour ce qu'il est — page, emplacement, CFI — ou ne s'annonce pas
- [x] Et il est STOCKÉ nu : les deux portes refusent « p. 273 », qui sortait « p. p. 273 »
      — la convention existait depuis le 19 septembre et aucune porte ne la tenait
- [x] Un profil français produit les insécables aux emplacements attendus selon l'option retenue
- [x] Une version en hébreu est encadrée par des isolants directionnels
- [ ] Une citation hébraïque collée dans Word conserve sa ponctuation du bon côté
- [x] Le seuil de bloc bascule la citation en retrait au-delà du seuil configuré, et les guillemets disparaissent
- [x] Une version dont la typographie est déclarée figée traverse le rendu sans modification
- [x] `text_raw` est inchangé après un rendu
- [x] Un profil qui déclare un réglage inconnu ou une langue qui n'en est pas une est refusé, et non appliqué de travers

### Ce que la préparation d'IHM-1 a ajouté
- [x] Le montage d'une citation s'appelle : il ne vit plus dans la ligne de commande
- [x] Ce qui doit se dire d'un rendu voyage avec lui, au lieu de s'imprimer au passage

### Sortie
- [x] Le presse-papier porte simultanément une représentation HTML et une représentation texte
- [x] Un collage dans Word conserve les italiques et les insécables
- [x] L'italique et le gras d'une citation sortent en HTML, docx et LaTeX, et le surlignage ne sort d'aucune façon
- [x] « je souligne » s'écrit après la référence, dans la langue du style, et reste dans le champ Zotero
- [ ] « je souligne » tient dans Word après un « Refresh » du greffon Zotero — le suffixe est écrit dans le champ, à voir dans Word
- [ ] Un collage dans LibreOffice donne le même résultat que dans Word
- [x] Un export docx de 500 citations s'exécute en moins de 100 ms
- [x] Un export LaTeX produit un fichier qui compile sans intervention
- [x] Une citation en vers collée dans Word garde ses vers
- [x] Le texte d'une citation passe par UN seul échappement, celui que le docx exige
- [ ] Un collage dans Word est vérifié dans Word, et non seulement dans le XML qu'on lui envoie
- [x] Une citation exportée en docx est un CHAMP qui se reconstruit, et non du texte statique — voir `docs/2026-09-20-greffon-traitement-de-texte.md`
- [x] Un champ écrit par nous est reconnu par le greffon de Zotero, vérifié DANS Word — en note ET dans le texte
- [x] « Add/Edit Citation » aboutit DANS Word sur un document exporté après la correction des `uris`
- [x] La référence se pose là où le style la veut : en note, ou dans le corps
- [x] Un champ posé dans le corps, pour un style auteur-date, est reconnu lui aussi
- [x] Le document porte une bibliographie, dans l'ordre que le style impose
- [x] Un style sans `<bibliography>` ne fait tomber aucune commande
- [x] La surface du moteur CSL est décrite à un seul endroit

### Relire un document
- [x] Une commande retrouve les citations d'un `.docx` et n'écrit rien, nulle part
- [x] Un code de champ réparti sur plusieurs runs est recollé avant d'être lu
- [x] Un champ imbriqué dans le résultat d'un autre ne lui vole pas son code
- [x] Le code entouré d'espaces, comme Word l'écrit, se lit — et s'écrit
- [x] Une archive abîmée, chiffrée ou ZIP64 se dit au lieu de rendre des octets faux
- [x] Les citations, les autres champs et les champs illisibles se comptent à part
- [x] Un document qui range ses citations en SIGNETS se dit, au lieu de rendre « 0 citation »
- [x] Une archive qui n'est pas un document Word se dit, et ne se relève pas comme un document vide
- [x] Un champ simple — `w:fldSimple` — est lu comme un champ complexe
- [x] Les préférences du document sont recollées avant d'être lues, tranche par tranche
- [x] Les ouvrages d'un document se rapprochent de ceux que la base connaît, par leur clé Zotero
- [x] Un ouvrage que la base ne connaît pas se distingue d'un ouvrage qu'on n'a pas cherché
- [x] L'URI d'un champ est gardée à la lecture : c'est la seule identité qui ne bouge pas
- [ ] Trancher ce qu'un champ relu peut devenir en base, puisqu'il ne porte pas de texte cité — REN-2 en dépend
- [x] Une bibliothèque Zotero porte son type, et une `uris` peut s'écrire dans nos champs
- [ ] La bibliographie est un CHAMP qui se met à jour, comme les citations — demande d'avoir vu un `ADDIN ZOTERO_BIBL`
- [x] Le document porte la mise en forme que son propre champ déclare : petites capitales, exposant, romain dans l'italique
- [x] Une bibliothèque Zotero porte son type, et une URI d'item peut s'écrire
- [x] Le banc docx est refait dans le runtime retenu, et le chemin choisi tient le seuil
- [x] L'export docx refuse d'écraser une base, et une écriture interrompue laisse le document précédent entier
- [x] Un caractère que le format ne sait pas porter est retiré au rendu, sans rendre le document illisible

### Ce que le document de Zotero a montré
- [x] Une suite de notes produit « Ibid. » : un document tient son moteur, là où la référence unitaire en fait un par appel
- [x] Une notice absente du cache coupe la suite au lieu d'être enjambée par elle
- [x] Deux notices sans identifiant ne deviennent pas le même ouvrage
- [x] Le profil typographique atteint la référence, et pas seulement le texte de la citation
- [x] La règle d'espacement appliquée à une sortie HTML n'abîme ni une balise ni une entité
- [x] Un profil qui promet « l'insécable partout » n'en laisse aucune, quel que soit le titre
- [x] « --suite » sans style dit qu'il ne fait rien, au lieu de ne rien faire

## Ce que la préparation d'IHM-1 a changé, le 19 septembre 2026

IHM-1 pose que « l'écran ne porte aucune décision ». Le montage d'une citation rendue —
quelle référence on retient, ce que CSL a laissé dehors, le seuil de bloc, l'espacement,
les isolants — vivait entièrement dans la ligne de commande. Une coque aurait dû le
refaire, donc le refaire autrement ; deux assemblages parallèles ne restent pas longtemps
d'accord.

Trois fichiers désormais : `formes.ts` pour les formes pures, `sortie.ts` pour le montage
qui décide et rend des données, `rendre.ts` pour la façade qui lit des arguments et
imprime. Le découpage n'est pas une coquetterie : un module qui porte une ligne de
commande porte aussi un `await` de haut niveau, donc un cycle d'imports le jour où la
bibliothèque et son appelant se citent — le cas s'est produit deux fois cette semaine.

**Les avis sont rendus, plus imprimés au passage.** « Cette source n'a pas sa forme CSL en
cache » doit s'afficher dans une coque, qui n'a pas d'erreur standard. Une référence
appauvrie ne se distingue pas d'une complète à la lecture ; c'est toute la raison de
l'annoncer.

Et le montage n'avait aucun essai : il n'était atteignable qu'en lançant la commande. Il
en a six.

## Contexte

C'est le premier moment où le produit sert à quelque chose : une citation sort
correctement formatée dans un document en cours de rédaction.

Le geste unitaire — insérer une citation dans le chapitre qu'on écrit — représente
l'essentiel de l'usage réel, et il ne passe pas par un fichier. Il passe par le
presse-papier, avec une représentation HTML que Word, LibreOffice et Google Docs
consomment tous en préservant la mise en forme. Latence nulle, aucun greffon requis.

Sur la génération docx, mesuré au cadrage sur 500 citations : `python-docx` 171 ms,
`docxtpl` 35 ms, OOXML brut assemblé à la main 1,6 ms. `docxtpl` est le bon compromis —
largement sous le seuil de perception, et ses gabarits restent éditables par un
non-développeur, ce qui ouvre la personnalisation des modèles par l'utilisateur.

Sur les insécables : la règle de l'Imprimerie nationale distingue la fine insécable
U+202F devant les signes doubles et l'insécable U+00A0 devant le deux-points. Mais des
éditeurs utilisent U+00A0 partout, Word applique ses propres corrections, et certaines
polices n'ont pas de glyphe pour U+202F. D'où un réglage à trois options, jamais une
règle en dur.

Sur le bidi : trois caractères invisibles règlent un défaut rageant et invisible qu'aucun
outil concurrent ne traite.

## Décisions du cadrage

**Le point d'entrée CSL est `citeproc-js`**, et la bonne option n'était pas au menu que
cette fiche proposait. L'implémentation de référence de CSL est en JavaScript : c'est elle
qui passe la suite de tests du projet, et c'est elle que Zotero embarque. `citeproc-py` en
est un portage partiel. Le choix d'un noyau portable ne coûte donc rien sur ce terrain, il
gagne — et il évite de déléguer le rendu à Zotero, ce qui aurait été choisir le greffon
sans le dire.

**La licence de `citeproc-js` est acceptée, le 18 septembre 2026.** Le paquet npm
`citeproc` est en `CPAL-1.0 OR AGPL-1.0` — vérifié, et sans aucune dépendance propre :
le « zéro dépendance » du dépôt devient « une dépendance », pas quarante. On retient
CPAL, qui est du copyleft par fichier : le code du dépôt reste sous sa propre licence,
et l'obligation porte sur les fichiers de `citeproc` et sur une mention d'attribution à
afficher. C'est le seul endroit où la vocation à publier se paie, et le prix est jugé
faible au regard de l'alternative — réécrire un moteur CSL, qui est plusieurs mois pour
un résultat inférieur.

**Le style de l'utilisateur décide, et il a été mesuré.** Sur la première installation
réelle : seize styles, dont quinze installés par Zotero et un seul choisi —
`Le Lyonnais-ÉcrituresFR`, en `[note, fr-FR]`. Trois conséquences.

Le rendu attendu est une NOTE de bas de page, pas un appel auteur-date. Or on ne colle
pas une note : Word ne lit pas « ceci est une note » dans un collage HTML. Le format RTF
le sait, et Word comme LibreOffice le lisent depuis le presse-papier — mais y déposer du
RTF demande une API système, que `clip.exe` n'a pas. **Ce geste-là appartient donc à une
coque, pas à une commande** : la fiche le supposait sans le dire. En ligne de commande,
les deux morceaux sortent séparément.

Un style à notes a de la MÉMOIRE : référence complète la première fois, forme abrégée
ensuite. Le rendu dépend donc de ce qui a déjà été cité dans le document — ce qu'une
commande « copier une citation » ignore par construction. La forme complète est le défaut ;
la forme abrégée attend que `passage_use` porte le document, ce qui est exactement son
objet.

Et le style se déclare `fr-FR`, ce qui règle l'arbitrage des espaces avant les signes
doubles sans qu'on ait à le débattre : la règle de l'Imprimerie nationale devient le
défaut cohérent, les deux autres options restant pour les chaînes de publication qui
imposent autre chose.

**Les fichiers de localisation ne sont pas sur le disque.** Mesuré aussi : le dossier de
données n'en contient aucun, et rien ne répond dans le dossier d'installation — Zotero
les empaquette. Ils seront donc versés au dépôt, `locales-fr-FR.xml` et
`locales-en-US.xml`, que `citeproc` exige comme repli. Deux fichiers publics qui changent
une fois tous les cinq ans, contre un chemin d'installation qui change à chaque version
de Zotero.

**Les profils sont des FICHIERS JSON, tranché le 18 septembre 2026.** Un profil est de
la configuration : il dépend de la machine et de la destination — ce qu'on écrit, pour
quelle revue, avec quelle police — et non du corpus. Le mettre en base le ferait voyager
avec les citations, qu'il ne concerne pas.

Et il se partage : un laboratoire, un directeur de thèse, une revue peuvent en faire
circuler un. C'est pour ça qu'il est en JSON et non en module exécutable — un profil venu
d'ailleurs ne doit pas s'exécuter. Le prix est la perte des commentaires, d'où un champ
`note` qui dit pourquoi un profil est réglé ainsi.

Ce qui a été écarté : la base. L'argument pour elle était réel — une base copiée sur une
autre machine rendrait exactement pareil — mais il vaut pour un corpus qu'on déplace, pas
pour un réglage qui dépend de la police installée et de la revue visée.

**Trois profils sont livrés, et le défaut est `francais`.** La règle de l'Imprimerie
nationale : fine insécable devant `; ! ?`, insécable ordinaire devant `:`.
`francais-insecables` met l'insécable partout, pour les chaînes de publication qui
l'imposent et pour les polices sans glyphe pour U+202F — où la fine sort en carré blanc.
`aucun` ne touche à rien, ce qui sert à vérifier qu'une règle est bien la cause de ce
qu'on voit.

Le défaut s'assume : un outil pour les humanités françaises qui sortirait « il dit: » par
défaut demanderait un réglage pour être correct.

**Un profil dit pour quelles LANGUES sa règle d'espacement vaut**, et c'est une
correction du même jour : sans elle, la règle française s'appliquait à tout. « he said:
hello » devenait « he said : hello », « ¿Verdad? » devenait « ¿Verdad ? ». Pour une base
de citations en humanités, le multilingue est le cas normal — c'étaient l'anglais,
l'allemand et l'espagnol qui étaient abîmés, pas un cas limite.

Un profil qui déclare `espaces` sans dire pour qui est refusé. C'est la façon dont le
défaut se serait reproduit : sans langue déclarée, la règle s'applique à tout ou à rien
selon le défaut qu'on aurait choisi, et les deux sont muets.

Et `und` — ce que l'import pose quand la notice ne déclare aucune langue — traverse
intact : ne pas savoir n'autorise pas à réécrire.

**L'appel de note précède la ponctuation finale**, et reste dans les guillemets :
« …quelque chose de plus positif¹ » et non « … »¹. C'est l'usage français, relevé par
l'utilisateur sur le premier document produit.

Ce réglage ne suit PAS la langue de la citation, contrairement à l'espacement — et la
distinction vaut d'être notée, parce qu'elle n'est pas intuitive. L'espacement appartient
au texte cité, donc à sa langue. L'appel de note appartient au document qu'on écrit : une
thèse française qui cite l'anglais place ses appels à la française. D'où un réglage simple
sur le profil, et non une seconde liste de langues.

Le défaut du réglage lui-même reste l'usage anglais, qui est aussi le comportement d'avant
son existence : un profil qui ne dit rien ne doit pas se mettre à déplacer des appels de
note.

**Une version peut déclarer sa typographie FIGÉE**, et le rendu la laisse alors telle
quelle. Il y a des textes dont l'espacement EST le texte : une édition critique dont on
reproduit la ponctuation à l'identique, un vers dont l'espacement porte du sens, une
inscription. Les réécrire selon l'usage courant, c'est les dénaturer au moment précis où
l'on prétend les citer.

Un drapeau par VERSION et non par langue : deux citations de la même langue peuvent
appeler des traitements différents, et c'est celle qui a été relevée avec soin qu'on
protège, pas toutes celles qui partagent son étiquette.

Les isolants directionnels restent posés sur une version figée, et c'est délibéré : ils
ne modifient pas le texte, ils le protègent de ce qui l'entoure — ce qu'une version figée
demande précisément.

**L'export LaTeX reste ouvert, et sans échéance.** L'utilisateur n'en fait pas — dit le
19 septembre 2026 — donc personne ici ne peut vérifier qu'un fichier produit compile, ce
qui est précisément ce que la case demande. L'écrire sans pouvoir l'éprouver reviendrait à
cocher une case sur une promesse. La question se rouvrira le jour où quelqu'un compilera.

**Rouverte et close le 16 octobre 2026, sur la raison même qui la tenait ouverte.** Elle
attendait quelqu'un pour compiler ; un LuaLaTeX s'est installé dans l'environnement de
travail, et la case s'éprouve désormais par une vraie compilation, deux passes, et non
par la forme du fichier. L'auteur a demandé ce chantier avant la passe. Trois décisions,
chacune apprise d'une épreuve :

- **LuaLaTeX, et les langues par `\babelprovide`.** L'option `french` du paquet demande un
  fichier que l'installation n'avait pas, et la première compilation a échoué là-dessus.
  La description `.ini` vient avec babel. Une langue que babel ne connaît pas se compose
  dans celle du document : une liste fermée, parce qu'une langue inconnue de babel fait
  échouer la compilation.
- **Seul le texte cité change de langue.** La première épreuve mettait la référence d'une
  citation hébraïque à gauche de la ligne, et les guillemets français dans le passage en
  hébreu. Ni l'un ni l'autre n'appartient à la citation.
- **Pas de champ, pas d'isolants.** La note est le texte que le style a produit — ce
  qu'elle était dans le docx avant les champs. Les isolants servent un collage ; ici, babel
  dit le sens d'écriture.

L'essai de compilation se saute là où LuaLaTeX manque, en le disant — y compris dans
l'intégration continue, qui ne l'installe pas.

**La passe adverse du même jour** a trouvé ce que la compilation ne pouvait pas voir :
une écriture de droite à gauche hors de la liste de babel — un yiddish, un mot hébreu dans
une phrase française — sortait lettres à l'envers, et le fichier compilait quand même.
Le bidi s'allume désormais sur le texte, pas sur l'étiquette, commit `038ab78`. La leçon
est celle du collage dans Word : pour la direction d'écriture, compiler ne prouve rien, il
faut regarder la page.

**La garde est plus importante que la règle.** On ne pose une espace que si le signe est
suivi d'un blanc, d'une fermeture ou de la fin. Sans elle, « http://exemple.org » devenait
« http :// » et « 14:30 » devenait « 14 :30 » : la règle censée embellir abîmait toute
adresse citée. Le deux-points d'une URL est suivi d'une barre, celui d'une heure d'un
chiffre — la distinction ne demande aucun dictionnaire.

**Les mesures docx du cadrage étaient périmées, et le banc a été refait le 19 septembre
2026.** Elles portaient sur des bibliothèques d'un autre runtime : `python-docx` 171 ms,
`docxtpl` 35 ms, OOXML brut 1,6 ms. Deux de ces chiffres sont morts avec le choix du
TypeScript ; le troisième a survécu parce qu'il ne mesurait aucune bibliothèque — du XML
dans un zip, c'est la même chose partout.

Refait ici, sur 500 citations et leurs 500 références, soit mille paragraphes et 658 Ko de
texte : **26 ms de médiane**, min 25, max 40. Le seuil de 100 ms tient avec une marge de
quatre.

Le texte du banc VARIE, et ce n'est pas un détail : la première version répétait la même
phrase, se comprimait à un taux qu'aucune bibliothèque réelle n'atteint, et donnait 9,8 ms.
Un banc qui mesure un cas qui n'existe pas ne mesure rien.

Où passe le temps, mesuré séparément : 4,8 ms pour le XML, 18 ms pour le zip. C'est donc la
COMPRESSION qui domine, et c'est elle qu'il faudrait régler le jour où la marge ne
suffirait plus — `deflateRawSync` prend un niveau. Le XML n'est pas le sujet, contrairement
à ce que le cadrage laissait supposer.

**Le choix de la première coque ne se prend plus ici.** Cette fiche le portait sans le
dire, puisque déléguer le rendu à Zotero revenait à choisir le greffon. Il est pris, avec
ses raisons, dans `docs/2026-09-16-noyau-portable.md`.

**Ce qui reste ouvert ici est intact** : les trois options d'espace avant les signes
doubles et laquelle est le défaut, les profils en base ou en fichiers éditables. Le geste
unitaire — le presse-papier — reste le cœur, et il est portable par construction.

## Le premier rendu, du 18 septembre 2026

La forme la plus pauvre du geste unitaire est posée : une citation sort prête à coller,
avec sa référence dans l'ordre où on la lit — la source, le lieu dans le texte, la page.
En HTML aussi, et sous Windows un tube vers `clip` la met au presse-papier.

**Aucune règle typographique n'est appliquée, et c'est délibéré.** Les trois options
d'espace avant les signes doubles, leur défaut, la forme des profils : ce sont les
arbitrages encore ouverts de cette fiche. Les appliquer d'autorité les trancherait en
douce. Le texte sort donc tel qu'il est entré — ce que l'invariant 1 exige de toute façon
— et un test le vérifie sur une fine insécable et une ponctuation qu'un profil français
réécrirait.

Ce qui reste est donc l'essentiel de la fiche : les profils, les insécables, les isolants
directionnels, le seuil de bloc, docx et LaTeX. Mais le circuit est fermé : une citation
peut entrer et ressortir, ce qui n'était pas vrai il y a une heure.

## Ce qu'écrivait `--docx`, le 19 septembre 2026

La passe menée sur les fichiers de MOD-1 a demandé où ailleurs le noyau écrivait sur le
disque. Trois endroits, dont celui-ci : `writeFileSync(docxVers, docx(pages))`, sans
regarder la cible.

Donc `rendre --docx sitacion.db` détruisait la base — vérifié sur une vraie base, le
fichier cesse d'être lisible par SQLite.

**Et le cas du docx est pire que celui de la sauvegarde**, contre toute attente. Quand
`sauvegarder --vers` écrasait la base, ce qui l'écrasait était une sauvegarde complète
d'elle-même : rien n'était perdu, par hasard. Ici, ce qui écrase un chapitre de thèse est
une liste de citations, et l'original n'est nulle part. L'écriture directe remplaçait de la
même façon le document de la veille avant d'avoir produit celui du jour.

**La garde est extraite plutôt que recopiée.** `noyau/modele/fichier.ts` porte les deux
règles pour les deux commandes : deux copies de la même garde divergent toujours, et il
reste un troisième site d'écriture — le verrou de la coque.

**Ce qu'elle ne refuse pas** mérite d'être écrit, parce que c'est le genre de garde qui
s'emballe : un fichier existant quelconque passe. Rendre, relire, rendre de nouveau est le
geste normal ; s'en protéger rendrait la commande inutilisable pour éviter une frappe. Une
base, elle, n'est jamais une cible légitime.

**Un essai qui n'avait pas lieu d'être tant que seul du JSON passait par là** : le contenu
binaire doit traverser octet pour octet. Un docx est un zip, et une écriture qui le
prendrait pour du texte le corromprait sans qu'aucune erreur ne se produise — le fichier ne
s'ouvrant que chez le destinataire.

## Un profil pouvait mentir sur ce qu'il produit

La passe cherchait un repli silencieux sur un profil par défaut quand un profil est absent
ou mal formé. **Il n'y en a pas** : `valider` refuse plutôt que de compléter, et le module
s'était donné la bonne règle dès le début — « ce qu'il déclare de faux doit se dire, et non
produire un rendu silencieusement différent de ce qu'il annonce ».

Il l'appliquait aux VALEURS seules. Deux façons d'y échapper, l'une et l'autre vérifiées en
comparant les points de code produits — et non à l'œil, l'espace fine U+202F étant
indiscernable d'une espace ordinaire dans un terminal, ce que le module dit lui-même des
polices sans glyphe.

**Une clé mal orthographiée passait.** `"espces"` au lieu de `"espaces"` laissait le défaut
« aucune » s'appliquer : le rendu sortait sans une seule espace fine pendant que le fichier
déclarait la règle de l'Imprimerie nationale. `"seuilbloc"` faisait disparaître le bloc sans
qu'aucune autre ligne ne bouge. C'est la façon la plus ordinaire dont un profil reçu
d'ailleurs échoue — le module existe pour qu'ils circulent — et c'était la seule qui ne se
disait pas.

**Une étiquette de langue qui n'en était pas une passait aussi.** `"espacesPour":
["français"]` était accepté et ne correspondait à aucune citation. Le module exige déjà de
dire POUR QUI la règle vaut, au motif qu'une règle sans langue s'appliquerait à l'anglais et
au grec ; **une langue qui ne peut correspondre à rien est le même silence par l'autre
bout.** On vérifie donc la FORME — BCP 47 — et non l'appartenance à une liste de langues
connues : un profil a le droit de nommer une langue absente de votre corpus, et « zz »
passe.

**Le prix du refus des clés inconnues, assumé et écrit dans le code.** Un profil venu d'une
version future de l'outil, portant un réglage qu'elle ne connaît pas, sera refusé en bloc
plutôt qu'appliqué à moitié. C'est le bon sens ici — appliquer à moitié un profil qu'on ne
comprend pas produit un rendu que personne n'a demandé — et le jour où la question se posera
vraiment, elle se réglera par un numéro de format, comme la sauvegarde en porte un.

**Et un essai sur les profils livrés eux-mêmes** : ils se valident tous, et chacun porte sa
note. Un profil livré qui ne passerait pas sa propre validation ne se verrait qu'à l'usage
de quelqu'un d'autre. Le JSON n'ayant pas de commentaires, la note est le seul endroit où se
dit POURQUOI un profil est réglé ainsi — l'exiger des trois qui existent est le seul moyen
que ça reste vrai du quatrième.

## Le zip tient ; c'est le texte qui ne passait pas

J'avais annoncé `zip.ts` comme « sans essai propre ». **C'était faux, et il faut le
corriger** : il n'a pas de fichier à son nom, mais il est éprouvé dans `docx.test.ts` par
un harnais qui compte parmi les choses les plus soignées du dépôt — un lecteur ZIP
indépendant qui SE PROUVE sur une archive témoin au lieu d'être supposé, avec les deux
tentatives ratées écrites en commentaire.

Le format tient, donc, et je l'ai vérifié une fois de plus à côté du dépôt avec un lecteur
ZIP et un analyseur XML indépendants : les CRC se vérifient, chaque partie est du XML bien
formé, aucun type de contenu n'est orphelin, aucune relation ne pointe dans le vide — pour
les trois formes que le module produit, avec notes, sans notes, et document vide. Les
limites du format sont hors d'atteinte : cinquante mille citations font 0,6 Mo, contre un
plafond de quatre gigaoctets.

**Le défaut était dans le texte.** XML 1.0 n'accepte aucun caractère sous l'espace hormis
la tabulation, le saut de ligne et le retour chariot — et ceux-là ne s'échappent PAS :
`&#1;` est tout aussi interdit que l'octet lui-même. Une seule citation ainsi ponctuée
rendait le document ENTIER illisible. Word annonce un fichier corrompu sans dire où ni
pourquoi, et l'export d'une thèse est perdu pour un caractère invisible.

**Et il arrive pour de bon.** U+000C est ce qu'un extracteur de PDF laisse à la place d'un
changement de page ; l'océrisation en sème d'autres. Le chemin d'import de ce projet passe
précisément par là — IMP et OCR n'ont pas encore de fiche, et ce défaut les attendait.

**Les retirer au rendu et nulle part ailleurs est l'invariant 1 dans sa lettre.** `text_raw`
garde ce que la source portait ; c'est le rendu qui s'arrange avec ce que son format sait
écrire. La recherche, la sauvegarde et le presse-papier continuent de voir le texte tel
qu'il est. Le retrait est placé APRÈS le décodage des entités, sans quoi il ne servirait
qu'aux caractères déjà littéraux.

**Une erreur de méthode, notée parce qu'elle se reproduira.** Mon premier jet cherchait le
caractère dans les octets du document. Il ne l'y trouvait évidemment pas : le contenu d'un
zip est compressé. Les essais portent donc sur `echapper`, qui est le niveau où la règle
vit. Un essai qui cherche au mauvais endroit passe pour un essai qui ne trouve rien.


## Le saut de ligne, constaté puis tranché

Trouvé en conduisant l'écran de saisie le 20 septembre, écrit ici sans être corrigé, et
tranché le jour même. **Décision : le rendu respecte les sauts, et l'océrisation cesse d'en
mettre.** Ce qui suit est le constat tel qu'il était posé ; la décision est au-dessous.

`text_raw` garde les sauts de ligne — c'est l'invariant 1, et il est tenu : une citation
saisie sur quatre lignes ressort sur quatre lignes de la base. **Le rendu, lui, les perd.**
La forme HTML du presse-papier met le texte dans un `<p>` avec ses `\n` dedans, et un `\n`
dans un `<p>` est une espace : collée dans Word, une citation en vers devient de la prose.
L'export docx ne connaît pas non plus `w:br`. Les écrans les collapsent de la même façon.

Pour un projet dont les sources sont Homère, les Psaumes et les tragiques, c'est une perte
qui n'est pas décorative : un vers n'est pas une unité de mise en page, c'est une unité du
texte, et le numéro de vers est la moitié de l'adresse.

**Ce n'est pourtant pas une correction évidente, et c'est pour ça que la case reste
ouverte.** Un saut de ligne de `text_raw` n'a pas toujours le même sens. Il vaut un vers
quand la citation vient d'un poème ; il vaut une ligne IMPRIMÉE quand elle vient d'une
océrisation, où `oceriser` joint les lignes retenues par `\n` — une page de prose océrisée
porterait alors ses coupures de composition, qui n'appartiennent pas au texte. Rendre tous
les sauts en `<br/>` réglerait le premier cas et abîmerait le second.

Ce qui demande une décision, donc, et probablement un réglage de profil — ou une marque
portée par la version, comme la typographie figée en porte déjà une. Écrit ici plutôt que
corrigé au passage.


**Tranché : un saut de ligne est un saut de ligne.** Le presse-papier écrit `<br/>`, le docx
`w:br`, les quatre écrans les affichent. Deux formats pour une règle, et non deux règles :
chaque commentaire nomme l'autre.

L'autre moitié de la décision vit dans OCR-1, et c'est elle qui rend celle-ci sûre : **une
page océrisée cesse de mettre ses coupures de colonne dans `text_raw`.** Sans elle, respecter
les sauts aurait fait sortir en colonne tout paragraphe de prose venu d'une photo — on aurait
échangé une perte contre une autre.

Ce qui n'a PAS été fait, et qui aurait été le troisième chemin : une marque portée par la
version, qui dirait d'elle-même si ses sauts sont des vers. C'est le plus juste au sens du
modèle — une propriété du texte, pas du rendu — et c'est une migration plus un choix à faire
à chaque saisie, y compris pour les citations en prose, qui sont l'écrasante majorité. La
décision prise donne le même résultat sans rien demander : le saut qui est dans `text_raw`
est celui qu'on a voulu y mettre.

**Et une chose trouvée en chemin, qui n'avait rien à voir.** `echapper` existait en deux
exemplaires, alors que le commentaire de l'original dit pourquoi il est exporté : « en
recopier un second ferait deux règles pour une ». La copie de `formes.ts` n'échappait pas le
guillemet droit. L'étiquette de langue vient de `--langue` et part dans un ATTRIBUT : un
guillemet dedans sortait de l'attribut et cassait le balisage de la citation, dans la sortie
même qui va vers Word.

## Le document de Zotero, lu le 20 septembre 2026

Un `.docx` produit par le greffon Word de Zotero 10.0.3, avec son style — six cents
lignes, macros, conditions, petites capitales, exposant. Ce qu'il apprend, et que ni la
lecture du code du greffon ni nos essais à seize lignes ne donnaient.

**L'anatomie du champ.** Trois notes de bas de page, trois champs `ADDIN ZOTERO_ITEM
CSL_CITATION` suivis d'un objet JSON : `citationID`, `properties`, `citationItems`,
`schema`. `properties` porte le `formattedCitation` en **RTF** — `{\scaps …}`, `{\i{}…}`,
`\uc0\u233{}` pour « é », `\uc0\u8239{}` pour la fine insécable —, le `plainCitation`
en texte nu, et le `noteIndex`. Chaque `citationItem` porte son `locator`, son `label`,
ses `uris` — et son **`itemData` complet**. La notice bibliographique voyage donc dans le
document : il se recompose sans Zotero et sans nous.

Les préférences du document vivent ailleurs, dans les propriétés personnalisées :
`ZOTERO_PREF_1` et `ZOTERO_PREF_2`, **coupées en deux** parce qu'une propriété Word ne
porte pas plus de 255 caractères. Les lire veut dire les recoller dans l'ordre. On y
trouve `zotero-version`, l'identifiant du style, `fieldType` (`Field`, donc des champs et
non des signets) et `noteType` (`1`, notes de bas de page).

**La typographie vient du moteur, pas de la notice.** La notice porte « échecs : quels »
avec une espace ordinaire et « 75-85 » avec un trait d'union ordinaire. Ce que Zotero
affiche porte U+202F devant les signes doubles, U+00A0 dans les guillemets, U+2011 dans
la pagination. C'est la locale française de CSL qui les pose, et elle les posera quoi que
dise notre profil — `referenceCsl` ne reçoit pas le profil et n'a aucun moyen de le
recevoir aujourd'hui.

D'où la seconde case ci-dessus, et elle n'est pas théorique : `francais-insecables`
existe précisément « pour les polices sans glyphe pour U+202F, où la fine sort en carré
blanc ». Le profil qui existe pour éviter la fine ne peut pas empêcher la référence d'en
contenir une. Une même ligne rendue porterait alors deux insécables différentes, sans que
rien le signale.

**« Ibid. » exige un document.** Les trois notes sont la référence entière, puis
`Ibid., p. 12`, puis `Ibid.` — sans la page, parce que le locator est le MÊME qu'à la
note précédente : `position="ibid"` et non `ibid-with-locator`. Cette suite ne se produit
qu'avec un seul moteur portant l'état du document et un `noteIndex` par note. Le
commentaire de `reference.ts` l'avait prévu — « le jour où l'on rendra un document
entier, c'est ce document qui tiendra son moteur » — ; le document montre que ce jour est
la condition du mot qui donne son nom au projet.

## « Ibid. » produit, le 20 septembre 2026

`document.ts` : un moteur tenu pour toute la suite, un `noteIndex` par note. `monter`
prend `suite`, `rendre` prend `--suite`, et sans le mot rien ne change — chaque citation
reste rendue seule, parce qu'un « Ibid. » dans un presse-papier désignerait ce qui a été
collé avant, que ce montage ne connaît pas.

Deux défauts écartés en chemin, tous deux de la famille que ce dépôt connaît trop bien :
une sortie fausse que rien ne signale, parce qu'elle se lit au lieu de se voir.

Le repli d'identifiant de `reference.ts` est une **constante** : deux notices sans `id` y
portent le même nom. Un rendu unitaire s'en accommode — un moteur, une note, aucune suite
à calculer. Dans une suite, la même constante fait sortir « Ibid. » entre deux livres
d'auteurs différents. Mesuré avant d'être corrigé, et c'est la mesure qui décide : « Un,
Premier, s.l., 2001 » puis « Ibid. » pour le livre de Deux.

Et la chaîne se coupe à chaque notice absente du cache. Sans cette coupure, l'« Ibid. »
qui suit un trou désigne l'ouvrage d'AVANT le trou, pendant que le lecteur le rapporte à
la référence minimale qu'il vient de lire. L'essai a été vérifié en cassant le code
exprès : il échoue quand la chaîne enjambe.


## Le profil atteint la référence, le 20 septembre 2026

L'autre moitié de ce que le document de Zotero avait montré. La langue qui décide est
celle du **style** et non celle de la citation : une citation grecque dans un style
`fr-FR` a une référence française, et c'est elle qu'il faut espacer. Un style sans
`default-locale` est rendu en `en-US` par le moteur, où la règle française ne
s'applique pas — ce que le profil décide seul, puisqu'il dit pour quelles langues il vaut.

La règle appliquée telle quelle au HTML abîmait deux choses, mesurées sur la sortie
réelle de `citeproc` avant d'être corrigées, et aucune des deux ne se voit dans le XML.

`<span style="font-variant:small-caps;">` devenait `small-caps ;`. Une insécable
n'est pas un blanc CSS — seuls l'espace, la tabulation et les fins de ligne le sont —,
donc la valeur cessait d'être valide, la déclaration tombait, et les **petites capitales
disparaissaient du collage** sans qu'aucune erreur soit levée. Et `&#187;` devenait
`&#187 ;`, c'est-à-dire plus une entité du tout : le guillemet fermant s'en allait
avec.

`espacerHtml` découpe donc sur les balises et les entités, et n'espace que le texte. Un
signe double qu'une balise sépare de son mot n'est pas espacé : ne rien faire est le bon
défaut quand le contexte manque.

Reste la même asymétrie qu'avant, connue et laissée telle quelle : la référence
**minimale** — celle qu'on produit sans style — ne passe pas par le profil. Elle est de
notre main et ne porte pas de signe double en pratique, mais les deux chemins ne disent
pas la même chose de la même règle.

## La passe adverse du 20 septembre 2026

Deux défauts de la veille, et une leçon sur l'essai qui les avait laissés passer.

**Le profil ne tenait sa promesse que sur un titre nu.** L'essai écrit la veille portait
sur l'article de Bréan, dont le titre est du texte sans balisage : il donnait une
confiance qu'il n'avait pas gagnée. Deux formes très ordinaires en sciences humaines
faisaient survivre la fine du moteur — une italique juste avant le signe double, « Le
<i>Cratyle</i> : un dialogue », qui met une balise entre le mot et son deux-points ; et
des guillemets DANS le titre, que la locale française espace et pour lesquels ce profil
n'a aucune règle. Mesuré : quatre fines posées par le moteur, deux encore là après le
profil qui existe pour n'en laisser aucune.

Deux règles le ferment. Une insécable déjà posée se convertit même sans mot devant elle —
la garde sert à ne pas en POSER une dans « 14:30 » ou « http:// », pas à empêcher de
convertir celle qui est là. Et `insecable` applique sa promesse telle qu'elle est écrite,
« l'insécable ordinaire PARTOUT au lieu de la fine », parce que sa raison d'être est une
police sans glyphe pour U+202F : une fine qui survit quelque part est un carré blanc, où
qu'elle soit.

**`--suite` sans style ne faisait rien et ne le disait pas.** Le mot ne porte que sur la
référence ; sans style il n'y a rien à reprendre. Demander une suite et recevoir des
citations indépendantes sans un mot, c'est le silence qu'on chasse partout ailleurs. Il
ne se voyait qu'en tapant la commande — d'où la case, et l'essai dans `commandes.test.ts`.

**Ce que l'essai de rupture a appris.** Chaque règle nouvelle a été vérifiée en la
retirant, et c'est comme ça qu'on a vu que la règle de conversion n'était couverte par
AUCUN essai : la promesse totale de `insecable` masquait son seul cas propre, celui de
`francais`, où l'Imprimerie nationale veut l'insécable ordinaire devant le deux-points et
la fine devant les autres signes. Une règle qu'on peut retirer sans rien casser n'est pas
forcément morte — elle peut être simplement non couverte, et les deux se ressemblent
beaucoup vues d'un tableau de bord.

## Mesure du 20 septembre 2026 — ce que la suite coûte

Cinq cents notes rendues en une suite : 460 ms. Cent segments d'une seule note, le pire
cas de la coupure sur notice absente : 1,6 s. Le coût est linéaire, dominé par la
construction d'un moteur par segment et par format — deux analyses d'un style de six
cents lignes. Rien à optimiser tant qu'un document ne mélange pas des centaines de
citations avec une notice sur deux absente du cache ; le jour venu, c'est la construction
du moteur qu'il faudra mutualiser, pas la chaîne.

## Le champ, le 20 septembre 2026

`champ.ts` écrit et relit `ADDIN ZOTERO_ITEM CSL_CITATION`, `docx.ts` l'enferme dans les
quatre temps d'un champ Word, et le montage l'assemble sur demande — `rendre --docx` le
demande, le presse-papier non, puisqu'il ne sait pas porter un champ.

**Le RTF ne s'écrit pas : il se demande.** `citeproc` a un format de sortie `rtf`, et
c'est exactement celui que Zotero met dans `properties.formattedCitation` — vérifié
contre les trois champs du document réel, 393, 28 et 11 caractères identiques. Le
convertisseur HTML vers RTF qu'on s'apprêtait à écrire n'avait pas lieu d'être. C'est le
deuxième gain du même ordre en deux jours, après les localisations : ce qui est déjà
écrit par des spécialistes se demande avant de s'écrire.

**Trois refus, tous pour la même raison.** Pas d'`uris`, parce qu'une URI Zotero
distingue `/users/` de `/groups/` et que nous ne stockons pas le type d'une bibliothèque
— d'où la case ouverte ci-dessus. Pas de `ZOTERO_PREF`, parce que ces propriétés sont la
mémoire d'une session Zotero et que nous n'en sommes pas une. Et pas de champ du tout
quand le locator est un emplacement Kindle ou un CFI d'EPUB : CSL n'a pas d'étiquette
pour eux, le montage les ajoute à la main après la référence, et un champ prétendrait
reconstruire un texte qu'il ne porte pas.

**Une troisième écriture du même arbitrage typographique.** Le RTF encode tout caractère
hors ASCII en `\uc0\uNNN{}` : une fine y est une suite de lettres ASCII, et la règle
appliquée au texte n'y trouvait rien. Sans `espacerRtf`, le `formattedCitation` garderait
la fine du moteur pendant que la note affiche une insécable, et Zotero conclurait que
quelqu'un a modifié la citation à la main. Le champ doit décrire ce qui est VRAIMENT
dans le document.

**Ce qui n'est pas vérifié, et ne peut pas l'être d'ici.** Qu'un champ écrit par nous
soit reconnu, rafraîchi et reformaté par le greffon de Zotero DANS Word. La forme est
copiée d'un document réel et le document produit est analysable, mais c'est une épreuve
de machine de bureau, comme le collage dans Word qui attend déjà dans ce `Reste`.

**Le défaut du jour, trouvé en conduisant.** Le document sortait sans un seul champ.
`NoteRendue` dit `noteRtf`, `Ref` dit `rtf`, les deux sont optionnels, et un `...r`
faisait donc passer le typecheck en ne transportant rien. Un essai unitaire de chaque
module l'aurait manqué aussi : ce qui l'a montré est d'avoir ouvert le `.docx` produit.

## Ce qu'un document ouvert a montré, le 20 septembre 2026

Le premier `.docx` à champs a été ouvert pour de bon. Il affichait « no 23 » en romain,
avec un nom d'auteur en casse ordinaire — là où le style demande un « o » en exposant et
des petites capitales, et là où le CHAMP de la même note annonçait
`{\scaps Br\uc0\u233{}an}` et `n\super o\nosupersub{}`.

**Le document disait le contraire de ce qu'il déclarait de lui-même.** C'est pire qu'une
perte de mise en forme : un traitement de texte qui compare le résultat visible au
`formattedCitation` en conclut que quelqu'un a modifié la citation à la main, et cesse de
la mettre à jour.

`fragments` ne connaissait que `<i>` et `<b>`, et l'assumait explicitement : « perdre la
casse d'un nom vaut mieux que perdre le nom ». C'était vrai. **Le champ a changé
l'arbitrage**, et c'est le genre de renversement qu'un commentaire juste ne signale pas
tout seul — il restait vrai dans ses termes, et faux dans son monde.

Le plus cher des `<span>` ignorés n'était pas celui des petites capitales mais
`font-style:normal`, par lequel un titre cité DANS un titre en italique se compose en
romain. Un compteur ne sait qu'allumer ; il laissait le titre intérieur en italique,
c'est-à-dire disait l'inverse de la règle typographique. D'où une pile, où une fermante
rend l'état d'avant son ouvrante quelle qu'elle soit.

Au passage, les propriétés de run étaient dans le désordre depuis le début. Word tolère ;
un validateur non. Elles sortent maintenant dans l'ordre du schéma.

**Ce qui l'a montré.** Pas un essai, pas une relecture : un document ouvert, et une
personne qui recopie ce qu'elle voit. Les essais de ce module vérifiaient le XML qu'on
envoie ; la case « un collage dans Word est vérifié dans Word » attendait déjà dans ce
`Reste` pour cette raison exacte.

## Zotero reconnaît le champ, le 20 septembre 2026

Vérifié par l'utilisateur, dans Word, sur sa machine — le seul endroit où ça pouvait
l'être. **Pour les notes de bas de page**, précise-t-il, et la précision vaut la
vérification : c'est tout ce que nous produisions, donc tout ce qui pouvait être
éprouvé. C'est la case que ce chantier ne pouvait pas cocher tout seul, et elle change le
statut de tout ce qui précède : le document produit ici n'est plus seulement conforme à
une forme recopiée, il est **pris en charge par l'outil qui fait foi**.

Ce que ça établit, et qui n'était qu'espéré la veille :

- la forme du champ est juste, `itemData` compris — Zotero sait quoi faire de la notice
  qu'on lui donne ;
- l'absence d'`uris` ne l'empêche pas de reconnaître la citation. Le refus de deviner
  n'a rien coûté ;
- l'absence de `ZOTERO_PREF` ne l'empêche pas non plus de prendre le document. Ne pas
  revendiquer une session qui n'est pas la nôtre était gratuit.

Ce que ça ouvre, et qui n'existait pas comme question avant : un document produit ici
part vivre chez Zotero. Ce qu'il emporte de nous — la typographie du profil, le choix du
lieu cité — sera recalculé par Zotero à la première mise à jour, avec SES réglages. C'est
le comportement juste, et il faut le dire quelque part que l'utilisateur lise : exporter
un document à champs, c'est le confier.

## « En tout cas pour les notes de bas de page », le 20 septembre 2026

La précision qui accompagne la vérification désigne la limite de ce qui est acquis, et
un défaut derrière elle.

**Un style auteur-date sortait sa référence au bas de la page.** « (Bréan, 2021, p. 80) »
en note : personne ne renvoie en bas de page pour lire un appel qui tient en huit
caractères. Et `styles.ts` le disait dans son propre commentaire, depuis le premier
jour — « `note` veut des notes de bas de page, `author-date` un appel dans le texte…
ce n'est pas une nuance de présentation ». Le module qui lit les styles le savait ;
celui qui écrit le document ne le lui avait jamais demandé.

C'est le deuxième défaut de la journée de cette forme exacte : **un module sait, un autre
ne demande pas**. Le premier était `fragments`, dont le commentaire assumait une perte
devenue inacceptable. Les deux ont tenu parce que le seul consommateur du docx était une
lecture humaine distraite, et que le champ a rendu chaque écart vérifiable.

Trois choses suivaient le placement et mentaient chacune à sa façon : le document ouvrait
une note dont le style ne voulait pas, la partie `footnotes.xml` était embarquée et
déclarée pour un document sans notes, et la commande annonçait « 2 en note de bas de
page » pour un document qui n'en portait aucune.

**Ce qui reste à vérifier, et qui ne peut l'être que là-bas** : qu'un champ posé DANS LE
CORPS soit reconnu comme les autres. La forme est la même ; la place ne l'est pas, et
c'est justement ce que la précision de l'utilisateur apprend à ne pas supposer.

## Les deux positions, le 20 septembre 2026

L'appel dans le texte est reconnu lui aussi, vérifié dans Word. Le champ tient donc dans
ses deux places, et avec lui tout ce qui en dépend : la forme du code, `itemData`,
l'absence d'`uris`, l'absence de `ZOTERO_PREF`, le RTF de `citeproc`.

**Ce que ce chantier sait faire, désormais.** Une citation exportée n'est plus du texte :
c'est un objet que Zotero reprend, reformate et met à jour, à l'endroit que le style
demande. C'était la valeur qu'on attendait d'un greffon de traitement de texte, et elle
est acquise sans en avoir écrit un.

**Ce qui manque au document, et c'est la dernière pièce visible** : une bibliographie.
Zotero la porte dans un champ `ADDIN ZOTERO_BIBL`, dont nous n'avons pas vu d'exemplaire —
le document reçu n'en contenait pas. Le CONTENU, lui, ne dépend de personne :
`makeBibliography` le produit, trié par le style, à partir des ouvrages cités. Les deux
moitiés ne sont pas au même niveau de certitude, et il ne faut pas les traiter pareil.

## La bibliographie, le 20 septembre 2026

La question posée au moment de s'y mettre — « `makeBibliography`, ce serait pour ibid ? il
ne repose pas sur Zotero ? » — méritait d'être vérifiée plutôt qu'affirmée. Elle l'a été,
en la faisant tourner réseau coupé et Zotero fermé.

`makeBibliography` est une méthode de **`citeproc`**, la seule dépendance d'exécution de
ce dépôt. Zotero embarque la MÊME bibliothèque — c'est pourquoi notre RTF était identique
au sien au caractère près. Ce n'est pas une dépendance à Zotero : c'est la raison pour
laquelle nous lui ressemblons.

Ce que la bibliographie demande, et où chaque chose se trouve : le **style**, un fichier
`.csl` — une norme ouverte, qui vit dans le dossier Zotero de l'utilisateur simplement
parce que c'est là qu'il range ses styles ; les **localisations**, versées au dépôt ; les
**notices**, dans notre cache. Zotero n'intervient qu'en amont, comme source des notices —
l'invariant 4 —, et le cache existe précisément pour que sa fermeture ne rende pas la base
muette.

Un moteur à part, et ce n'est pas une économie manquée. Une bibliographie est un ENSEMBLE
trié par le style ; une suite de notes est une séquence, et elle se coupe à chaque notice
absente. Deux segments donneraient deux bibliographies triées chacune de son côté, et les
recoller ne les trierait pas.

Trois abstentions délibérées : elle ne porte que les ouvrages vraiment cités, elle ne met
pas de titre — « Bibliographie » ou « Œuvres citées » appartient à qui écrit —, et elle ne
s'ajoute pas d'elle-même.

**Ce qui reste dehors**, et la case ci-dessus le dit : le champ `ADDIN ZOTERO_BIBL`. Nous
n'en avons jamais vu un — le document reçu n'en portait pas. La bibliographie sort donc en
texte, et ne se met pas à jour toute seule là où les citations, elles, le font. Écrire ce
champ de mémoire serait exactement ce que cette journée a passé son temps à ne pas faire.

## La passe adverse du 20 septembre, le soir

Le défaut le plus grave n'avait rien à voir avec la bibliographie qu'on venait d'écrire :
il l'attendait depuis longtemps.

**`makeBibliography` rend `false`** quand le style n'a pas de `<bibliography>`, et
beaucoup de styles à notes n'en ont pas. `reference.ts` le déclarait comme rendant
toujours un couple. Le typecheck validait donc `makeBibliography()[1].join(…)` sur un
booléen, et **toute commande `rendre --style` employant un tel style mourait sur une pile
d'appels** — sans qu'on ait rien demandé de plus qu'une référence. Le harnais de
`commandes.test.ts` existe contre exactement ça, et il ne l'a pas vu : ses styles d'essai
ont tous une bibliographie.

La cause est structurelle, et elle mérite d'être retenue. **La surface du moteur était
décrite à la main en trois exemplaires**, un par endroit qui en construit un, et ils
avaient divergé sur ce point précis. Une déclaration écrite à la main n'est pas vérifiée
par le compilateur : elle est CRUE. La recopier multiplie les endroits où elle peut
mentir, et le typecheck devient alors un tampon sur une erreur. C'est la même famille que
le `noteRtf` / `rtf` du matin, en plus dangereux : là, deux types à nous ne se
transportaient rien ; ici, un type à nous affirme quelque chose de faux sur une
bibliothèque tierce.

Deux autres constats, tous deux de la famille habituelle — une sortie fausse plutôt qu'une
erreur. La commande disait « ce style ne prévoit pas de bibliographie » quand la vraie
raison était qu'aucune notice n'était au cache, et qu'elle venait de le dire deux lignes
plus haut. Et `second-field-align`, que la plupart des styles numériques emploient, fait
envelopper chaque partie de l'entrée dans un `<div>` : le docx s'en tirait, le HTML non,
et « [1] » serait tombé sur sa propre ligne dans Word.

## Mesure du 20 septembre 2026 — la bibliographie

Cinq cents ouvrages : 730 ms. Deux cents : 410 ms. Zéro : 8 ms — un seul moteur, monté
pour savoir si le style en prévoyait une, ce qui ne se devine pas depuis le XML.

## Relire, le 21 septembre 2026

La moitié du plan de cadrage du greffon qui restait. `npm run relire chapitre.docx` rend
compte des citations qu'un document porte, et n'écrit rien. C'est la posture de `relever`
pour les liseuses, et pour la même raison : on ne sait pas ce qu'on trouvera dans les
documents réels de l'auteur.

**Ce que ça vaut.** Un champ porte la notice entière, donc un document se relit sans la
bibliothèque qui l'a produit. Dix ans de chapitres deviennent une base — et c'est
exactement la position de ce projet : l'unité est la citation, pas le document. Aucun
gestionnaire de sources ne le propose, parce que leur unité est la source.

**Trois choses qu'un champ Word oblige à faire, et qui ne se devinent pas.** Son code est
réparti sur plusieurs `<w:instrText>`, Word coupant où il veut — lu morceau par morceau,
il n'est jamais du JSON. Les champs s'imbriquent, un champ pouvant vivre dans le résultat
d'un autre — d'où une pile. Et Word ENTOURE le code d'espaces.

Ce dernier point est le défaut du jour, et seule l'épreuve contre un document réel pouvait
le montrer : nos trois essais unitaires employaient nos propres champs, écrits sans
espaces, et passaient tous. Contre le document de Zotero 10.0.3, les trois champs étaient
trouvés et tous les trois déclarés illisibles. **Un essai qui n'emploie que sa propre
sortie ne mesure que sa propre cohérence.** L'écriture prend maintenant la convention de
Word, parce qu'un lecteur strict — comme le nôtre l'était — ne lit que celle-là.

Le lecteur de ZIP passe par le répertoire central et jamais par les en-têtes locaux, qui
peuvent porter des tailles nulles quand l'écrivain s'est servi d'un descripteur de
données. Le CRC de chaque partie est vérifié : c'est la seule chose qui distingue une
archive intacte d'une archive abîmée dont le contenu s'inflate quand même.

**Ce qui reste**, et les deux cases le disent : faire ENTRER en base ce qui a été relu. Le
relevé est là pour qu'on décide ce qu'on en fait après l'avoir regardé — sur des documents
de l'auteur, pas sur les nôtres.

## La passe adverse du 21 septembre 2026

Cinq silences, tous de la même famille — une sortie fausse plutôt qu'une erreur. C'est la
cinquième fois que ce chantier en trouve une série, et le rendement de la méthode ne
faiblit pas : chacun s'est vu en CONDUISANT, aucun en relisant.

**Le pire est celui des signets.** Zotero sait ranger ses citations dans des signets
plutôt que dans des champs, pour les traitements de texte qui ne savent pas garder les
seconds. Un tel document rendait « 0 citation » : exact, et complètement trompeur — la
pire forme du défaut, parce qu'un compte nul se lit comme une information. Les signets
`ZOTERO_…` sont comptés pour pouvoir être dits, et le mode déclaré se lit dans les
préférences du document, recollées tranche par tranche.

**Une archive qui n'est pas un document Word.** Un `.odt`, un `.epub`, un `.xlsx` sont des
archives aussi. « 0 citation, parties lues : aucune » était exact et muet.

**Un champ simple n'était pas lu.** `<w:fldSimple w:instr="…">` est l'autre forme que le
format prévoit. Un champ qu'on ne regarde pas est une citation perdue sans un mot.

**Deux champs identiques n'en faisaient qu'un**, et l'écart était de ma main : j'écartais
un code déjà vu dans la sortie, avec un coût quadratique par-dessus.

**Un décalage faux jetait un `RangeError`** — une archive abîmée qui ressemblait à une
panne de l'outil. Le filet est total plutôt que borne par borne : vérifier chaque lecture
à la main laisse celle qu'on n'a pas prévue. Le cas prévisible garde son message propre,
qui dit pourquoi.

**Et un essai qui était faux avant le code.** Pour éprouver que l'ordre des tranches de
préférences vient de leur SUFFIXE et non de leur place, je permutais les suffixes — donc
je permutais aussi le contenu, et j'éprouvais le contraire de ce que j'annonçais. Le code
avait raison, l'essai non. Un essai qu'on écrit après avoir vu passer le code est un essai
qu'il faut éprouver comme le code.

## Ce qu'un document relu donne, le 21 septembre 2026

La case écrite hier — « les citations relues entrent en base » — **supposait quelque chose
de faux**, et il a suffi de le vérifier pour le voir. Un champ porte la référence, la
notice et le lieu cité, et **jamais le texte cité** : celui-ci est dans la phrase du
document, à côté du champ, et rien ne dit où il commence. Or `text_raw` est `NOT NULL`, et
l'invariant 1 dit pourquoi. Une citation sans texte n'existe pas ici, et en fabriquer une
au texte vide mettrait dans la base quelque chose que personne ne pourrait ni relire, ni
mémoriser, ni citer — c'est-à-dire ni l'un ni l'autre des deux verbes du produit.

La case est donc remplacée par un arbitrage, qui est ce qu'elle aurait dû être : décider
ce qu'un champ relu peut devenir. Trois voies au moins, et aucune n'est évidente — un
`passage_use` sans version, une édition seule, ou rien du tout.

**Ce qui se fait sans arbitrage, et qui est fait.** Les ouvrages cités, et ce que la base
en sait. « Quels ouvrages de ce chapitre ma base ne connaît-elle pas ? » est une vraie
question pour qui a dix ans de chapitres, et elle se répond sans rien écrire.

**L'URI nous rend ce que notre schéma ne sait pas.** `users/2979700/items/JV96PR7W` porte
le TYPE de la bibliothèque, celui dont l'absence nous empêchait d'écrire une `uris` dans
nos propres champs. Un document produit par Zotero nous l'apprend — et la case sur le type
d'une bibliothèque en devient plus facile qu'elle n'en avait l'air.

**Trois défauts de ma main, tous vus en conduisant.** Le chemin de la base passait dans la
liste des documents. Un ouvrage inconnu ne disait rien, faute de distinguer « la base ne le
connaît pas » de « on ne lui a rien demandé » — c'était le cas même pour lequel la commande
existe. Et l'en-tête du module annonçait encore qu'un document relu donne ses citations.

## Ce que REN-2 fait de ce chantier, le 21 septembre 2026

Une question de l'utilisateur — « on n'est pas en train de refaire Zotero ? » — a fait
mesurer la dérive : sur trente-six heures, douze commits de code sur quatorze portaient ce
chantier, et trois des cinq choses construites étaient sur le terrain de Zotero — la
référence CSL, le champ, la bibliographie.

La question suivante a retourné le tableau. Un index des passages cités — plusieurs
occurrences du même passage, et en annexe les pages du document où il sert — est
l'appareil que Zotero **ne peut pas** produire : son unité est la source. **Le champ et la
relecture cessent d'être de la conformité : ce sont les rails de REN-2.** Le champ marque
l'occurrence dans le document ; la relecture permet l'index d'un chapitre qu'on n'a pas
écrit avec l'outil.

La bibliographie, elle, reste ce qu'on n'aurait pas dû faire ici. Et l'`uris` — faire
porter à une bibliothèque son type pour que nos champs soient indiscernables des siens —
est abandonnée : c'est de la conformité pure, qui ne sert ni *mémoriser* ni *citer*.
La case reste ouverte pour mémoire, sans être un travail à faire.


## La convention écrite et non tenue, jusqu'au 22 septembre

Le 19 septembre, le jeu d'essai stockait « p. 273 » là où la convention veut « 273 », et
toute référence sortait « p. p. 273 ». Le jeu a été corrigé, et la convention notée — « la
convention n'était écrite nulle part ; elle l'est maintenant, là où on saisit ».

Écrite dans un commentaire. Pas tenue par la porte. Trois jours plus tard, `citer --page
"p. 273"` entrait toujours, sans erreur et sans avertissement, et le doublon ne se voyait
que dans le document rendu — c'est-à-dire tard, et chez quelqu'un d'autre.

Le contrôle vit désormais à côté d'`annoncerLocator`, parce que c'est la MÊME connaissance :
qui sait qu'une page s'annonce « p. » sait aussi ce qu'un locator ne doit pas porter. Le
refus montre ce qui serait sorti, ce qui vaut mieux que de le décrire.

**Ses bornes sont éprouvées par ce qui doit passer**, et c'est le plus important : un
contrôle trop large refuserait des locators réels et fermerait la porte à qui n'a rien
fait de mal. « passim » commence par p, « xii » est une page liminaire, « pl. IV » est une
planche, et un CFI commence littéralement par « epubcfi ». Les quatre passent.

## L'absence d'`uris` coûtait la citation, le 25 décembre 2026

Dans Word sur Mac, un clic sur « Add/Edit Citation » dans un document d'essai, puis le
choix d'un style en notes : « Zotero a rencontré une erreur lors de la mise à jour de votre
document ». Le champ venait de `codeDeChamp`, donc de l'export.

**La cause est chez nous, et elle est lisible chez Zotero.** `Citation.loadItemData`
cherche l'item par `uris`. À défaut il prend `itemData`, puis parcourt
`citationItem.uris.length` sans vérifier que `uris` existe. Rejoué hors de Word contre le
code de Zotero 9.0.4, 10.0.3 et 10.0.10 : sans `uris`, l'erreur sort à chaque fois, **même
quand l'item est dans la bibliothèque**. Avec, l'item présent est retrouvé, et l'item
absent se reconstruit sur `itemData`. Le style choisi n'y est pour rien.

**Ce que ça dément.** « L'absence d'`uris` ne l'empêche pas de reconnaître la citation. Le
refus de deviner n'a rien coûté », écrit le 20 septembre. La fiche ne dit pas quel geste
avait été fait dans Word ce jour-là, et le code ne permet pas de l'expliquer.

**La correction ne devine rien** : l'URI est l'`id` que Zotero met lui-même dans le
CSL-JSON. Sans URI, la liste est écrite vide, ce que Zotero accepte.

**Un document déjà exporté garde le défaut** : il faut l'exporter à nouveau.

**Rejoué dans Word sur Mac le même jour, par l'utilisateur**, sur un document sorti de
l'export corrigé, dont l'ouvrage est absent de sa bibliothèque : la fenêtre de Zotero
s'ouvre avec « Platon, 2002, p. 71 », et les notes se lisent « Platon, La République,
Paris, Flammarion, 2002, p. 71 » puis « Ibid., p. 84 ». Un ouvrage présent dans la
bibliothèque n'a été éprouvé que hors de Word.
