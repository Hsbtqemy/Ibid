# RapidOCR et Tesseract dans Ibid

Ibid ne contient aucun moteur d'océrisation : il lance un programme et lit ce qu'il rend.
Ce dossier est ce programme. Il lit la page avec **RapidOCR** ou **Tesseract**, d'après la
langue que vous indiquez. Tout se passe sur votre machine ; seule l'installation demande
le réseau.

## Installer sur un Mac

Il faut un Mac à puce Apple, sous macOS 14 ou plus récent, et [Homebrew](https://brew.sh/fr/).
Toutes les commandes se tapent dans le Terminal, **depuis le dossier d'Ibid**.

`brew install` met aussi à jour les paquets Homebrew dont il a besoin et que vous avez déjà,
comme sqlite. Si d'autres logiciels dépendent d'une version précise, vérifiez avant.

**1. Python.** Celui que macOS fournit est trop ancien.

```
brew install python@3.13
```

**2. RapidOCR** — environ 300 Mo, ses modèles compris. Tout va dans le dossier `.venv-ocr`
d'Ibid : l'effacer suffit à désinstaller.

```
"$(brew --prefix)/bin/python3.13" -m venv .venv-ocr
.venv-ocr/bin/pip install -r outils/ocr/moteurs/requirements.txt
```

C'est assez pour le français, l'anglais, l'allemand et les autres langues de la première
liste ci-dessous.

**3. Tesseract**, pour les langues de la seconde liste, avec un modèle par langue (3 à
15 Mo). Ici le russe et le grec moderne ; remplacez `rus ell` par les codes voulus :

```
brew install tesseract
for m in rus ell; do
  curl -fL --create-dirs -o outils/ocr/moteurs/tessdata/$m.traineddata \
    https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/4.1.0/$m.traineddata
done
```

Pour l'allemand gothique, les codes sont `frk script/Fraktur` ; pour le grec ancien,
`grc lat`.

S'il manque un modèle au moment de lire, Ibid affiche la commande exacte qui le télécharge.
Le paquet `tesseract-lang` de Homebrew ne convient pas : il contient des modèles plus
légers, que nous n'avons pas mesurés.

## Vérifier, puis s'en servir

Sur une photo de page. Ibid ouvre toujours une base : celle-ci ne sert qu'à l'essai, il
annonce qu'il la crée, et rien d'autre n'y entre.

```
npm run oceriser -- --base /tmp/essai-ocr.db \
  --executant outils/ocr/moteurs/ibid-ocr.json --langue fr --image page.jpg
```

Le texte s'affiche ligne à ligne, sous « Lu par rapidocr 3.10.1 ». Pour l'écran **Océriser** :

```
npm run coque -- --base ma-base.db --executant outils/ocr/moteurs/ibid-ocr.json
```

**Relisez toujours face à la page.** Sur une page très courbée, RapidOCR a sauté deux lignes
sans le signaler. En bas de page, une ligne peut aussi sortir brouillée. La confiance
affichée reste haute dans les deux cas. Si la page voisine est sur la
photo, elle entre dans le texte, avant ou après la vôtre.

Une photo HEIC d'iPhone se lit, mais seul Safari l'affiche à côté du texte.

## Quelle langue, quel moteur

Ce sont deux niveaux de preuve différents :

- **mesuré sur des livres** : pages réelles, comparées à une transcription relue ;
- **essai** : une page de la Déclaration universelle des droits de l'homme, composée à
  l'écran en caractères nets. Il montre que le moteur sait écrire la langue, et **ne dit
  rien d'un livre ou d'une photo**.

### RapidOCR

| Langue | Étiquette | Preuve | Erreurs par caractère |
|---|---|---|---|
| Français | `fr` | livres de 1824-1989 ; photos | 1,0 % ; 1,9 % |
| Français ancien | `fr` | livres de 1602-1800 | 5,5 % |
| Italien | `it` | scans, 4 pages | 0,8 % |
| Latin | `la` | livres de 1643-1831 | 6 % |
| Anglais | `en` | 20 pages, 5 livres | 0,5 % * |
| Allemand, caractères romains | `de` | 22 pages, 7 livres | 0,4 % * |
| Espagnol, portugais, néerlandais, catalan, galicien, basque, occitan, breton, irlandais, roumain, polonais, tchèque, slovène, croate, hongrois, albanais, maltais, danois, suédois, norvégien, finnois, estonien, letton, afrikaans, indonésien, malais, swahili, japonais | `es` `pt` `nl` `ca` `gl` `eu` `oc` `br` `ga` `ro` `pl` `cs` `sl` `hr` `hu` `sq` `mt` `da` `sv` `nb` `nn` `no` `fi` `et` `lv` `af` `id` `ms` `sw` `ja` | essai | 0,2 % au plus |
| Chinois | `zh` | essai | 0,9 % |

\* Sans compter la forme des guillemets, des apostrophes et des tirets. Tesseract est juste
derrière : 0,8 % en anglais, 0,5 % en allemand.

- Il n'écrit pas les guillemets allemands ouvrants : `„` devient une virgule ou disparaît.
  Il rend souvent droits les apostrophes et les guillemets anglais.
- Deux colonnes, ou les deux pages d'un livre ouvert, se lisent l'une après l'autre. Si
  elles sont très serrées, il arrive qu'il prenne deux lignes voisines pour une seule.
  Trois colonnes ne sont pas gérées.
- Dans les livres anciens, il lit souvent le s long (`ſ`) comme un `f`.
- Le chinois et le japonais n'ont été essayés qu'en lignes horizontales.

### Tesseract

| Langue | Étiquette | Modèle | Preuve | Erreurs par caractère |
|---|---|---|---|---|
| Slovaque, turc, lituanien, islandais, espéranto | `sk` `tr` `lt` `is` `eo` | `slk` `tur` `lit` `isl` `epo` | essai | 0,1 % au plus |
| Russe, ukrainien, biélorusse, bulgare, macédonien, serbe | `ru` `uk` `be` `bg` `mk` `sr` | `rus` `ukr` `bel` `bul` `mkd` `srp` | essai | 0,5 % au plus |
| Grec moderne | `el` | `ell` | essai | 0,6 % |
| Gallois, vietnamien | `cy` `vi` | `cym` `vie` | essai | 0,0 % |
| Arabe, ourdou | `ar` `ur` | `ara` `urd` | essai | 0,5 % ; 1,6 % |
| Persan, hébreu | `fa` `he` | `fas` `heb` | essai | 2,6 % ; 2,5 % |
| Hindi, bengali, géorgien | `hi` `bn` `ka` | `hin` `ben` `kat` | essai | 0,3 % ; 0,8 % ; 1,2 % |
| Allemand gothique (Fraktur) | `de-Latf` | `frk` `script/Fraktur` | 16 pages, 4 livres | 4,7 % * |
| Grec ancien | `grc` | `grc` `lat` | 5 pages d'éditions savantes | 14 % |

- L'allemand gothique se demande avec `de-Latf`, et non `de`. Il garde le s long (`ſ`).
  Comptez environ un mot sur quatre à corriger.
- Les cinq premières sont ici parce que RapidOCR y perd des lettres sans prévenir : `ť`
  devient `t`, `ı` devient `i`, `þ` devient `p`.
- En grec ancien, Tesseract prend parfois les accents pour des lignes de texte et intercale
  des bribes. Les retirer automatiquement ramenait les erreurs à 6 %, mais ce réglage a été
  trouvé et mesuré sur les cinq mêmes pages, et il pourrait effacer une vraie ligne très
  courte. Il n'est donc pas branché : une ligne de trop se voit, une ligne perdue non.
- Le serbe en alphabet latin se demande avec `sr-Latn` et va à RapidOCR.

### Écartées pour l'instant

Coréen (49 % d'erreurs à l'essai), tamoul (13 %), yiddish (6,5 %), arménien (4,5 %) et thaï
(4,3 %) : Tesseract s'y trompe déjà sur une page nette. L'essai de l'amharique n'a pas été
concluant. L'hébreu biblique (`hbo`) n'a pas été essayé.

### Ajouter une langue, ou changer son moteur

Une ligne dans `langues.py`, et la même étiquette dans `ibid-ocr.json`. `npm test` vérifie
que les deux disent la même chose.
