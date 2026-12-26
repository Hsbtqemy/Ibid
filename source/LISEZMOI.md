# Ibid sur iPad — essai du 26 décembre 2026

Une web app statique : les écrans de `dev` (bfd8baa, version 3dcd6603), le noyau inchangé et SQLite WebAssembly
(fichier OPFS) dans un worker, un service worker qui garde tout, un manifeste pour l'écran d'accueil.
Adresses relatives : le dossier peut se poser sous n'importe quel chemin, en HTTPS.

    npm install && node build.mjs <dépôt Ibid, avec npm install> <dossier de sortie>

`site/` est le résultat prêt à poser. `essai.html` montre ce que l'appareil répond et les étapes.

**Éprouvé** (Chromium, 1180 × 820) : saisie serveur éteint, citation retrouvée après fermeture.
**Éprouvé** (WebKitGTK 2.52, 1180 × 820 et 820 × 1180) : l'affichage des écrans, avec une base en
mémoire, car WebKitGTK n'a pas `createSyncAccessHandle`.

« Copier pour citer » attend le noyau
avant d'écrire dans le presse-papier ; Safari l'accepte.
Hors de l'essai : océrisation, sauvegarde en fichier, Zotero.
