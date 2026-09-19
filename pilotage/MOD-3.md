---
chantier: MOD-3
statut: différé
---

# MOD-3 — rapprochement des passages

**Point de départ** — dépend de ZOT-2 pour les données à rapprocher, et de MOD-2 pour ce
qui doit migrer quand deux passages n'en font plus qu'un. Mis en attente le 18 septembre
2026 : sans annotations importées, il n'a pas d'objet.

## Reste

### Arbitrages
- [ ] Trancher si une référence lue en marge vaut rapprochement automatique ou proposition à confirmer
- [ ] Trancher la portée d'un point d'ancrage : l'ouvrage, l'édition, ou la paire de versions
- [ ] Trancher ce qu'il advient des deux loci quand deux passages fusionnent et qu'ils en portent chacun un
- [ ] Trancher si un rapprochement se propose entre deux passages déjà pourvus d'un locus, ou seulement vers un passage qui n'en a pas

### Lecture de la marge
- [ ] Une référence canonique imprimée en marge est retrouvée à partir des coordonnées du surlignage
- [ ] Une marge restituée hors de l'ordre de lecture du flux textuel est reconnue quand même
- [ ] Un ouvrage sans référence en marge ne produit aucun rapprochement
- [ ] Une référence lue en marge et démentie par l'utilisateur ne se represente pas

### Ancrage
- [ ] Quelques points d'ancrage posés dans un ouvrage situent les surlignages intermédiaires
- [ ] Les propositions sont ordonnées par confiance, et aucune ne s'applique sans confirmation
- [ ] Un ancrage posé sur une édition ne contamine pas une autre édition du même ouvrage

### Fusion
- [ ] Une fusion déplace les usages, les cartes et les tags des deux passages sans perte
- [ ] Une fusion démote le texte de base et l'adresse préférée du passage absorbé, et n'en porte pas deux
- [ ] Une fusion se défait et rend exactement l'état antérieur
- [ ] Une référence à un passage fusionné continue de résoudre
- [ ] Une réimportation postérieure à une fusion ne recrée pas le passage absorbé

## Contexte

Sans ce chantier, l'architecture ne se matérialise jamais sur les données réelles.

Une annotation importée produit un passage sans locus — c'est l'invariant 3 qui l'impose,
la page appartenant à la version, et personne ne sachant à quel Stephanus correspond un
surlignage. ZOT-2 en tire la bonne conclusion : un passage par annotation, aucune fusion
devinée. Mais ZOT-2 est le meilleur onboarding du produit, donc l'essentiel de la base
vient de là. Un utilisateur qui surligne Platon dans le grec puis dans la traduction obtient
deux passages sans lien. Le grec relié à sa traduction, la pagination correcte par version,
tout ce qui justifie le modèle n'existerait que pour les entrées saisies à la main : on
vendrait une architecture philologique et on livrerait une liste plate.

**Le signal gratuit est dans la marge.** Les éditions savantes impriment la référence
canonique en marge ou en tête de page — Stephanus chez Platon, Bekker chez Aristote,
chapitre et verset dans les bibles, et la quasi-totalité des volumes à texte en regard.
Cette référence est dans la couche texte du PDF, à quelques centimètres du surlignage. Un
import qui la lit ne devine rien : il trouve le locus que l'annotation ne portait pas, et le
rapprochement devient une égalité au lieu d'une ressemblance — précisément pour les ouvrages
que lisent les utilisateurs les plus exigeants.

La difficulté est géométrique et non textuelle : la marge n'est pas toujours dans l'ordre de
lecture du flux, et les extracteurs la restituent parfois n'importe où. Les coordonnées sont
disponibles, donc c'est traitable, mais c'est du travail de proximité dans la page et pas
une lecture de chaîne. À ne pas sous-estimer.

**Quand la marge est muette, l'ancrage remplace la fusion un à un.** Trois mille surlignages
ne donneront jamais trois mille fusions. Mais à l'intérieur d'un même ouvrage, la pagination
d'une traduction et la numérotation canonique sont monotones l'une par rapport à l'autre :
quelques points d'ancrage posés à la main suffisent à situer tout le volume. Le geste passe
de trois mille à cinq. Ça ne produit jamais une fusion automatique — ça produit des
propositions ordonnées par confiance, que l'utilisateur confirme.

**La fusion doit être réversible**, et c'est le raisonnement de ZOT-3 appliqué à l'intérieur :
le geste qui coûte le plus cher est celui qui abîme les données de quelqu'un. Un journal de
fusion — quels passages, quand, ce qui a été déplacé — est ce qui rend le défaire possible,
et c'est aussi ce qui porte la migration des usages, des cartes et des tags.

Ce que MOD-1 doit avoir prévu pour que tout ceci reste faisable : l'identité d'un passage
est une clé de substitution, et toute référence à un passage doit rester repointable — aucune
donnée de passage dénormalisée ailleurs, aucune clé naturelle, aucun identifiant gravé dans
une chaîne.

## Ajout du second tour

Le locus étant un intervalle et non un point, le rapprochement n'est pas une question
d'égalité mais de recouvrement. Un surlignage de 514a–514c et un autre de 514b–515a se
chevauchent sans désigner le même passage. Ça ne change pas la règle — aucune fusion sans
confirmation — mais ça change ce que l'écran doit montrer pour que l'utilisateur décide :
les deux intervalles, leur part commune, et ce que chacun a en propre.

## Mise en attente du 18 septembre 2026

Ce chantier était entré dans le premier arc sur un argument de volume : « l'essentiel de la
base vient de l'import d'annotations, donc les passages sans locus seront la règle, donc le
rapprochement est ce qui donne corps au modèle ».

La première bibliothèque réelle lue n'a aucune annotation. L'argument ne tient plus — non
parce qu'il était faux, mais parce qu'il portait sur des données qui n'arrivent pas.

Rien ici n'est à jeter : la lecture de la référence en marge reste le bon levier, l'ancrage
reste la façon de passer de trois mille fusions à cinq, et la réversibilité reste une
exigence. Le chantier attend simplement qu'il y ait quelque chose à rapprocher.

`différé` et non `à venir` : c'est une mise en attente décidée, derrière l'arrivée de
données par l'import. Voir `docs/2026-09-18-premiere-bibliotheque.md`.
