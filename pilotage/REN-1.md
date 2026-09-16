---
chantier: REN-1
statut: à venir
---

# REN-1 — profils de rendu et presse-papier

**Point de départ** — dépend de MOD-1, TYP-1 et RCH-1.

## Reste

### Arbitrages
- [ ] Trancher les options d'espace avant les signes doubles et laquelle est le défaut
- [ ] Trancher si les profils sont des enregistrements en base ou des fichiers éditables
- [x] Trancher le point d'entrée CSL

### Rendu
- [ ] Un profil français produit les insécables aux emplacements attendus selon l'option retenue
- [ ] Une version en hébreu est encadrée par des isolants directionnels
- [ ] Une citation hébraïque collée dans Word conserve sa ponctuation du bon côté
- [ ] Le seuil de bloc bascule la citation en retrait au-delà du nombre de lignes configuré
- [ ] Une version dont la typographie est déclarée figée traverse le rendu sans modification
- [ ] `text_raw` est inchangé après un rendu

### Sortie
- [ ] Le presse-papier porte simultanément une représentation HTML et une représentation texte
- [ ] Un collage dans Word conserve les italiques et les insécables
- [ ] Un collage dans LibreOffice donne le même résultat que dans Word
- [ ] Un export docx de 500 citations s'exécute en moins de 100 ms
- [ ] Un export LaTeX produit un fichier qui compile sans intervention
- [ ] Le banc docx est refait dans le runtime retenu, et le chemin choisi tient le seuil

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

**Les mesures docx de cette fiche sont périmées.** Elles portaient sur des bibliothèques
d'un autre runtime. Le chiffre qui survit est celui de l'OOXML assemblé à la main — 1,6 ms
sur 500 citations —, et c'est de toute façon le chemin portable : du XML dans un zip. Le
banc est à refaire avant de choisir, pas après.

**Le choix de la première coque ne se prend plus ici.** Cette fiche le portait sans le
dire, puisque déléguer le rendu à Zotero revenait à choisir le greffon. Il est pris, avec
ses raisons, dans `docs/2026-09-16-noyau-portable.md`.

**Ce qui reste ouvert ici est intact** : les trois options d'espace avant les signes
doubles et laquelle est le défaut, les profils en base ou en fichiers éditables. Le geste
unitaire — le presse-papier — reste le cœur, et il est portable par construction.
