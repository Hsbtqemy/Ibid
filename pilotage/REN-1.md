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
- [ ] Trancher le point d'entrée CSL : citeproc-py ou le rendu délégué à Zotero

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
