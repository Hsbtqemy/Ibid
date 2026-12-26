---
passe: Le cheminement complet
chantier: —
duree: 40 min
derniere: 2026-09-20
---

# QA — de la source au texte cité

La première passe de ce dépôt, et elle est transversale exprès. Chaque chantier a ses
essais ; aucun ne regarde le TRAJET. Or c'est le trajet qui est le produit : on part d'un
livre, on en tire une citation, on la retrouve six mois plus tard, on la colle dans une
thèse, et parfois on l'apprend par cœur. Chaque morceau peut être juste et le trajet faux.

**Elle se joue sur une base réelle, pas sur le jeu d'essai.** Ce qu'on cherche ici ne se
trouve que sur des données qu'on n'a pas fabriquées pour l'occasion : un titre trop long,
une langue qu'on avait oubliée, une source dont le libellé déçoit. Le jeu d'essai est
conçu pour être représentatif — c'est justement pourquoi il ne surprend jamais.

**Et sur la machine de l'auteur**, parce que quatre choses n'existent qu'ici : Zotero avec
ses styles, Word, un appareil photo, et Windows. Trois défauts de cette semaine n'étaient
visibles que sous Windows, et le plus grave de tous — une base vide créée à côté d'une
vraie — a été trouvé en tapant les commandes pour de bon.

**Ce qu'elle ne couvre pas** : l'import depuis une liseuse (IMP-1 n'est pas écrit), la
fusion de passages (MOD-3 est différé), et tout ce qui demande un second utilisateur.

Le trajet attendu, commande après commande, est écrit dans `docs/2026-10-16-parcours.md` :
c'est le guide de cette passe.

Avant de commencer : `npm run sauvegarder -- --vers avant-qa.json`. Une passe qui écrit
dans la base doit pouvoir se rejouer.

### Ouvrir

- [ ] `npm run coque` imprime une adresse qui porte un jeton, et l'ouvrir donne l'écran
- [ ] La barre du haut montre quatre onglets — citer, saisir, océriser, réviser — et chacun s'ouvre
- [ ] L'adresse une fois ouverte ne porte plus le jeton, et recharger la page marche quand même
- [ ] Une seconde `npm run coque` sur la même base REFUSE, en nommant le processus et le port
- [ ] `npm run indexer` fonctionne pendant que l'écran est ouvert, et l'écran voit le résultat sans être relancé
- [ ] L'écran fonctionne avec le réseau coupé : rien n'y est demandé à l'extérieur

### La source

- [ ] `npm run reconnaitre` liste les bibliothèques Zotero sans rien écrire
- [ ] `npm run importer` annonce ce qu'il ferait avant d'écrire quoi que ce soit
- [ ] Une source rapatriée s'affiche avec un libellé qu'on reconnaît, et non un identifiant
- [ ] `npm run styles -- --liste` trouve les styles installés dans Zotero
- [ ] L'écran « citer » propose ces styles, et en choisir un change la référence affichée
- [ ] Fermer Zotero entièrement ne change rien à l'écran : les sources restent affichées
- [ ] Le lien `source` que donne `npm run voir` pour une citation tirée d'un PDF ouvre ce PDF dans Zotero, à la page du surlignage

### Saisir

- [ ] Une citation entrée depuis l'écran « saisir » apparaît dans le reçu avec son texte exact
- [ ] Le reçu montre la clé de tri, et elle correspond à l'adresse qu'on a donnée
- [ ] Le lien « la chercher » du reçu retrouve bien la citation qu'on vient d'entrer
- [ ] Remplir les rangs sans choisir de système fait REFUSER, en nommant l'option absente
- [ ] Après enregistrement, la source et le système restent ; le texte, les rangs et la page s'effacent
- [ ] Une citation en vers, saisie sur plusieurs lignes, s'affiche sur plusieurs lignes dans le reçu
- [ ] Une citation dans une langue droite-à-gauche s'affiche dans le bon sens dans le reçu

### Scanner

Cette zone demande un exécutant — `npm run coque -- --executant <fichier>.json`. Sans lui,
l'écran doit le dire : c'est la première case.

- [ ] Sans exécutant, « Scanner » dit que la lecture n'est pas installée et renvoie à Base, sans bouton mort
- [ ] Une photo de page prise à la main rend un texte lisible, avec le moteur et sa confiance au survol de l'image
- [ ] La page reste affichée à côté du texte pendant qu'on coupe le passage
- [ ] Enregistrer sans avoir touché au texte demande « Garder toute la page ? », et « Annuler » n'enregistre rien
- [ ] La citation enregistrée porte la marque « à vérifier », visible dans la recherche
- [ ] `npm run corriger -- --version ID --relu` lève la marque, et elle disparaît de l'écran
- [ ] Aucun fichier ne reste sur le disque après le geste, réussi ou abandonné

### Retrouver

- [ ] Une citation saisie il y a des mois se retrouve par trois mots de son texte
- [ ] Une requête sans accents remonte la forme accentuée — « mimesis » trouve « mimèsis »
- [ ] Une expression entre guillemets cherche la locution entière, et non ses mots
- [ ] Les facettes — tag, collection, langue — annoncent des comptes qui correspondent à ce qu'un clic rend
- [ ] Le total annoncé est exact même quand la liste est bornée, et la liste dit qu'elle l'est
- [ ] « Montrer la suite » ne saute ni ne répète aucune citation
- [ ] Chercher un mot qui n'est nulle part répond « aucune citation », et non une liste vide sans phrase

### Citer

- [ ] « Copier pour citer » colle dans Word la citation ET sa référence
- [ ] Les italiques du titre survivent au collage, et les insécables aussi
- [ ] Une citation en vers collée dans Word garde ses vers
- [ ] Une citation en hébreu collée dans un paragraphe français garde sa ponctuation du bon côté
- [ ] Le même collage dans LibreOffice donne le même résultat que dans Word
- [ ] `npm run rendre -- --docx sortie.docx MOTS` produit un fichier que Word ouvre sans se plaindre
- [ ] Dans ce docx, la référence est en note de bas de page et l'appel est devant la ponctuation
- [ ] Une citation dont la source est incomplète le DIT au moment de la copier

### Mémoriser

- [ ] `npm run reviser -- --creer cloze --version ID` propose un masque avant de le poser
- [ ] Le même lot rejoué ne double aucune carte, et dit combien en avaient déjà une
- [ ] L'écran « réviser » sert une carte due, la retourne, et prend la note
- [ ] La note écrite à l'écran se retrouve en ligne de commande, et la prochaine échéance a bougé
- [ ] Une carte dont le texte a été corrigé depuis se signale au lieu d'afficher un masque faux
- [ ] Quand rien n'est dû, l'écran dit que rien n'est dû — et non « 0 carte »

### Ce qui doit rester vrai

- [ ] Le texte affiché à l'écran est exactement celui qu'on a saisi : ni espace ajoutée, ni ponctuation changée
- [ ] `sauvegarder --vers tout.json` puis `sauvegarder --base essai.db --depuis tout.json`
      rend le même nombre de citations qu'annonçait la sauvegarde
- [ ] Une page appartient à la version et non au passage : deux traductions du même passage ont deux pages
- [ ] Un item retiré de Zotero laisse ses citations en place, marquées, jamais détruites
- [ ] Le nombre de clés périmées est nul ; s'il ne l'est pas, l'écran le dit en haut

### Ce qui doit refuser

- [ ] `npm run citer` sans texte refuse en une phrase, sans pile d'appels
- [ ] Une base qui n'existe pas se dit, au lieu d'être créée en silence
- [ ] Un système de référence inconnu est refusé en nommant ceux que la base connaît
- [ ] Un intervalle d'adresse à l'envers est refusé, et le message montre la bonne écriture
- [ ] Ouvrir l'écran sans le jeton donne un refus lisible, pas une page blanche
- [ ] Aucune des vingt commandes ne jette une trace d'exception quand on lui donne une option fautive
