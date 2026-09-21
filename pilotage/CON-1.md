---
chantier: CON-1
statut: à venir
---

# CON-1 — finir de concevoir Ibid

**Point de départ** — demandé le 21 septembre, après six jours et 300 commits : une vue de
ce qui reste, non pas à écrire, mais à DÉCIDER et à mettre par écrit. Les quinze autres
fiches tiennent chacune son aire ; celle-ci tient ce qui les surplombe et qu'aucune ne peut
trancher seule. Elle ne produira presque pas de code — d'où un chantier qui restera
longtemps à `0 commit` sans que ce soit un retard.

## Reste

### Ce qui n'a pas de réponse et qui bloque le reste
- [ ] Trancher ce qu'est la v1 : le minimum pour qu'un chercheur écrive UN vrai chapitre de bout en bout, et ce qui attend
- [ ] Trancher la licence du dépôt — `TIERS.md` écrit « le noyau a vocation à être publié » et « le code reste sous sa propre licence », et aucun fichier ne la porte
- [ ] Trancher si le mobile est dans la v1 : RCH-1 ne peut pas se fermer sans cette réponse, et INF-1 non plus
- [ ] Trancher ce qu'il advient d'une base ouverte sur DEUX machines : le local-first interdit le serveur, et rien n'est écrit sur ce cas

### Ce que le modèle ne prévoit pas encore
- [ ] Trancher s'il faut une porte pour une édition nommée en texte libre — la dernière qui manque pour que le jeu d'essai n'écrive plus de SQL ; IMP-1 la porte en case, personne ne l'a décidée
- [ ] Trancher s'il existe un contenant au-dessus de la collection : une thèse est plusieurs chapitres, et rien ne les rassemble
- [ ] Trancher si une carte de mémorisation pend du passage ou de la version — les deux publics partagent le passage, pas le texte
- [ ] Trancher ce qu'un index locorum devient quand la même collection sert deux documents

### Ce qui doit exister comme document, et n'existe pas
- [ ] Un parcours écrit de bout en bout, de la source au texte cité — INF-1 le porte en case, sans document
- [ ] Le glossaire couvre les mots du domaine et ignore « collection », « usage », « palier », « feuillet »
- [ ] Une note de conception sur l'index locorum : l'appareil que Zotero ne peut pas produire n'est expliqué que dans une fiche

### Ce qui doit être éprouvé sur du réel avant de parler de conception finie
- [ ] La passe `pilotage/qa/cheminement.md` — 58 points, jamais jouée
- [ ] Un vrai chapitre indexé : REN-2 refuse de trancher son arbitrage de schéma sans ça
- [ ] Une vraie bibliothèque Zotero avec ses annotations d'EPUB et de PDF — ZOT-2 et MOD-3 en dépendent
- [ ] Un vrai fichier de liseuse : IMP-1, 32 cases, ne commence pas avant

### Ce qui est refusé, et qu'il faut écrire pour ne pas y revenir
- [ ] Écrire pourquoi la bibliographie-champ n'est pas de notre ressort, et ce qui la rouvrirait
- [ ] Écrire ce que « ne pas refaire Zotero » veut dire en pratique, puisque la question est revenue trois fois

## Contexte

**Ce qui est acquis et ne se rouvre pas.** Les sept invariants de `CLAUDE.md`. Le noyau
portable en TypeScript, avec un seul écrivain, dont `docs/2026-09-16-noyau-portable.md`
donne les raisons, le prix et ce qui renverserait la décision. L'unité première, qui est la
citation et non le document. Le cache Zotero en lecture seule. Rien de tout cela n'est
dans le `Reste`, et c'est voulu : une fiche de conception qui rouvre ses fondations ne
conçoit rien.

**Pourquoi cette fiche n'est pas un doublon des quinze autres.** Chaque aire tient ses
propres arbitrages — vingt et un au total le 21 septembre. Ceux-là sont des questions
posées DANS une aire : « le repli des accents grecs est-il optionnel », « la base Kobo se
lit-elle en place ». Les quatorze cases ci-dessus n'appartiennent à aucune aire, et c'est
précisément pourquoi personne ne les avait écrites : la licence n'est le travail de
personne, le contenant au-dessus de la collection non plus.

**Ce que la mesure du 21 septembre a montré, et qui a fait ouvrir cette fiche.** Sur les
99 items ouverts du dossier, la grande majorité n'attend pas du code : ils attendent une
décision, un fichier réel, ou un logiciel qu'on ne peut pas éprouver d'ici. Le dépôt n'est
plus bloqué par ce qui reste à écrire — il est bloqué par ce qui reste à répondre et à
mesurer sur du réel. Une fiche qui ne dit pas ça laisse croire qu'il suffit de continuer.

**Le mot « conception » plutôt que « cadrage ».** Le cadrage a eu lieu : il est dans les
fiches, et `docs/2026-09-20-ecart-au-cadrage.md` mesure ce qui s'en est écarté. Ce qui
reste n'est pas de cadrer un projet neuf, c'est de finir de concevoir celui-ci — de
décider les choses qu'on a pu remettre tant qu'on écrivait du code, et qui empêchent
maintenant de dire qu'une version tient debout.
