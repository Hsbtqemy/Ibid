# Ibid sur iPad — essai du 26 décembre 2026

Une web app statique : les écrans de `dev` (PR 71 comprise, version 9dbb2c53), le noyau inchangé et SQLite WebAssembly
(fichier OPFS) dans un worker, un service worker qui garde tout, un manifeste pour l'écran d'accueil.
Adresses relatives : le dossier peut se poser sous n'importe quel chemin, en HTTPS.

    npm install && node build.mjs <dépôt Ibid, avec npm install> <dossier de sortie>

`site/` est le résultat prêt à poser. `essai.html` montre ce que l'appareil répond et les étapes.

**Éprouvé** (Chromium, 1180 × 820) : saisie serveur éteint, citation retrouvée après fermeture.
**Éprouvé** (WebKitGTK 2.52, 1180 × 820 et 820 × 1180) : l'affichage des écrans, avec une base en
mémoire, car WebKitGTK n'a pas `createSyncAccessHandle`.

**Éprouvé** (Chromium, 1389 × 938) : une base créée par la version 3dcd6603 s'ouvre avec 5a0650c3, citations
gardées ; tous les écrans et une saisie serveur éteint.
**Éprouvé** (Chromium, 1180 × 820) : une base créée par d7985422 s'ouvre avec 5a1e33b1, citations et chantier
gardés ; tous les écrans, serveur éteint, sans le mot « Travaux ».
**Éprouvé** (Chromium, 390 × 844 et 1180 × 820) : une base créée par 84835847 s'ouvre avec 0116977c, citations
gardées ; repère corrigé dans Modifier, serveur éteint.
**Éprouvé** (Chromium, 1180 × 820) : une base créée par 0116977c s'ouvre avec 1574998f, citation gardée ;
profils et copie dans « Copier pour citer », serveur éteint.
**Éprouvé** (Chromium, 390 × 844) : une base créée par 1574998f s'ouvre avec 6dc2ae02, citations gardées ;
page ajoutée à une citation Kindle importée, serveur éteint.
**Éprouvé** (Chromium, 390 × 844) : une base créée par 6dc2ae02 s'ouvre avec 9dbb2c53, citations gardées ;
un fichier Kindle repris donne sa page à la citation déjà là, serveur éteint.
`site/importer.html`, `oceriser.html` et `oceriser.js` sont des restes de 495b3272, sans usage.

**Éprouvé** (Chromium, 390 × 844) : une base créée par 48de854c s'ouvre avec d7985422 (et par 5a0650c3 avec 48de854c), serveur éteint, citations
gardées ; liste du téléphone, fiche et retour, vue liste en 938 × 1389, tous les écrans.

« Copier pour citer » attend le noyau
avant d'écrire dans le presse-papier ; Safari l'accepte (voir plus bas).
Hors de l'essai : océrisation, sauvegarde en fichier, Zotero, Apple Books.

## Résultat sur l'iPad de Hugo (Safari 27.2, 26 décembre 2026)

En ligne : https://hsbtqemy.github.io/Ibid/essai.html (branche `gh-pages`, à supprimer pour retirer l'essai).

- Écran d'accueil, base OPFS, fichiers gardés : oui (capture). Affichage en paysage : bon.
- Saisie et « Copier pour citer » vers Notes, mode avion et sans Wi-Fi : oui (capture).
- Citation retrouvée après fermeture, sans réseau : oui (dit par Hugo, sans capture).
- Stockage protégé (`navigator.storage.persist()`) : refusé. Prévoir copie de secours ou synchronisation.
- Haut de l'écran flouté par iPadOS : bande fixe ajoutée dans `pont.js` (version 495b3272), net sur l'iPad, confirmé par Hugo.
- Portrait : pas encore confirmé sur l'appareil.
- Version 9dbb2c53 (PR 60 à 71) : à vérifier, liste dans `essai.html`.

## Pour la reprise (Hugo a choisi « Plus tard » pour la vraie version)

1. Copie de secours en fichier, puis synchronisation : l'iPad ne protège pas le stockage.
2. Reprendre dans les écrans eux-mêmes la bande du haut et `100dvh`, posées ici par `pont.js`.
3. Un seul worker peut tenir la base : `pont.js` le ferme en quittant la page, le suivant insiste 10 s.
4. En portrait, vérifier sur l'appareil.
5. Adapter ce qui suppose un ordinateur : océrisation, Zotero, chemins de fichiers, « npm run … ».
