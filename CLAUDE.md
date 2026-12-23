# Instructions du dépôt

## Pilotage

Un chantier interrompu a un fichier `pilotage/<CODE>.md`. Une QA visuelle est une
passe rejouable dans `pilotage/qa/<nom>.md`. Voir `pilotage/_TEMPLATE.md`.

IMPORTANT — respecter exactement `## Reste` et les H3 de zone : l'outil ne lit que
ces sections.

- Fin de session : mettre à jour le `Reste` du chantier travaillé.
- `statut:` se prend dans `à venir` · `interrompu` · `différé` · `clos` · `livré` ·
  `abandonné`,
  et rien d'autre — le contrôleur refuse le reste. `différé` = mis en attente exprès
  (autre chose doit aboutir d'abord), à distinguer d'`interrompu` = arrêté en plein
  travail. `abandonné` = décidé de ne pas le faire : fermé mais pas fait, et la fiche
  garde son `Reste` ouvert exprès plutôt que d'être supprimée avec son raisonnement.
  `livré` est démenti par l'écran si le dernier commit n'est sur aucune ref d'intégration.
- Le commit de code d'abord, le commit de fiche ensuite, **séparément** : une fiche
  ne peut pas citer le commit qui la met à jour, et les commits qui ne touchent que
  `pilotage/` sont exclus du datage.
- **Le commit de code doit CITER le code du chantier**, dans son sujet ou son corps.
  Un chantier n'est daté que par les commits qui le citent ET qui touchent autre chose
  que `pilotage/` — les deux à la fois. Sans citation, la fiche affiche `0 commit`,
  aucune date, aucune barre sur la fresque, quel que soit le travail fait.
- Avant de clore une session : `pilote verifier` (code de retour non nul
  = l'outil lira mal le dossier ; `--strict` rend les avertissements bloquants).
- QA visuelle : écrire une passe dans `pilotage/qa/`, jamais dans le fil de
  conversation. Regrouper les points par zone en H3.
- Ne jamais cocher soi-même une case d'une passe de QA.
- Ne pas créer de fichier pour un finding traité en un seul commit.

Le journal se lit avec `pilote` puis `localhost:4123` — la commande est idempotente,
se retaper sans vérifier si un serveur tourne est le geste prévu (`pilote arreter` ferme,
`pilote aide` liste tout) (git + `pilotage/`, lecture
seule sauf les cases, dont l'écriture est bornée à `pilotage/`).

---

## Ce qu'on construit

Une base de citations pour les humanités. L'unité première est la **citation**, pas le
document — c'est ce qui distingue ce projet de Zotero, qui gère les sources, et de
Readwise, qui gère des surlignages sans appareil critique.

Deux publics, deux verbes sur le même objet : *mémoriser* une citation (étudiants en
dissertation, prépa, agrégation) et *citer* une citation (mémoire, thèse, article, HDR).

## Vocabulaire des codes

Un code = une aire ; une aire = un paquet, sauf deux. `OCR` invoque un outil externe
plutôt que d'exporter du code. `CON` n'a pas d'aire du tout : il porte les décisions qui
surplombent les autres chantiers — la licence, ce qu'est la v1, le contenant au-dessus de
la collection — et les documents qui les gardent. Il produira donc peu de code, et
restera longtemps à `0 commit` sans que ce soit un retard. Le préfixe de commit, le préfixe de chemin dans `aires`
et le dossier sur le disque portent le même mot.

| Code | Aire | Périmètre |
|---|---|---|
| `MOD` | `noyau/modele/` | Schéma, migrations, entités |
| `TYP` | `noyau/typo/` | Normalisation, Unicode, insécables, bidi, césures |
| `ZOT` | `noyau/zotero/` | API locale et web, sync, annotations |
| `IMP` | `noyau/import/` | EPUB, PDF, CSV, Kindle, Kobo |
| `RCH` | `noyau/recherche/` | FTS, thésaurus, facettes, recherches sauvegardées |
| `REN` | `noyau/rendu/` | Profils, CSL, presse-papier, docx, LaTeX |
| `MEM` | `noyau/memo/` | FSRS, cartes, export .apkg |
| `OCR` | `outils/ocr/` | Océrisation, hors processus |
| `IHM` | `coques/` | Interfaces |
| `INF` | racine, CI, packaging | Outillage |
| `CON` | — | Conception : ce qui se décide au-dessus des aires, et les documents qui le portent |

Sujet de commit : `MOD-1 : ancrage des versions sur le passage`.

**Le code suit le chantier, pas le chemin.** Un commit motivé par TYP-1 porte `TYP-1`
même s'il touche `noyau/rendu/`. Le datage des chantiers prime sur les statistiques par
aire.

## Architecture

```
noyau/      le noyau portable, sans dépendance d'interface
coques/     les interfaces
outils/     ce qui s'invoque hors processus
tests/
docs/       notes de conception
pilotage/   le journal
```

**Rien dans `noyau/` n'importe quoi que ce soit de `coques/`, et tout dans `noyau/`
s'exerce en ligne de commande.**

Cette étanchéité organise le code ; elle ne franchit pas une frontière de runtime, et
elle ne suffit donc pas à rendre une coque interchangeable. C'est pour ça que **le noyau
est en TypeScript** : un greffon Zotero est du JavaScript dans le processus de Zotero et
ne chargera jamais autre chose, le mobile ne fait tourner aucun service local, et le
local-first interdit le serveur distant. L'océrisation, seul traitement qui gagnait
vraiment à un autre langage, sort du processus.

Le stockage est SQLite, avec un seul écrivain, qui est le noyau. Voir
`docs/2026-09-16-noyau-portable.md` pour les raisons, le prix et ce qui renverserait la
décision.

## Invariants

Sept règles qui ne se négocient pas au fil de l'eau. Toute proposition qui les contredit
doit être signalée comme telle, pas appliquée.

1. **`text_raw` est intouchable.** Fidèle à la source, jamais modifié. Toute mise en
   forme s'applique au rendu, selon un profil.
2. **Une citation pend d'un `passage`, pas d'une édition.** Le passage est un lieu
   textuel dans l'œuvre, indépendant de toute édition. Les versions (original,
   traductions, translittération) pendent du passage et pointent vers leur édition.
3. **La page appartient à la version, jamais au passage.** Une traduction n'a pas la
   pagination de l'original.
4. **Zotero fait foi pour les métadonnées bibliographiques.** Nous en tenons un cache
   local, daté, en lecture seule, jamais réécrit vers Zotero et jamais promu en source de
   vérité — sans lui, une citation orpheline n'aurait plus de source à afficher, et la
   base serait muette chaque fois que Zotero est fermé hors ligne. Les personnes —
   auteurs, traducteurs — et tout ce qui relève de la citation nous appartiennent en
   propre. Rien n'est stocké dans une note Zotero.
5. **Rien ne se supprime en cascade depuis une source externe.** Un item disparu côté
   Zotero laisse ses citations orphelines, jamais détruites.
6. **Un locus porte une clé de tri.** Un lieu textuel doit s'ordonner selon l'ordre du
   texte, quelle que soit la façon dont il s'écrit. Sans elle, « mes citations du livre
   VII dans l'ordre » est infaisable — et ça ne se rattrape pas sans repasser sur toutes
   les données.
7. **Une recherche exhaustive et une découverte approchante ne se mélangent jamais.** Ce
   qui est donné pour une liste de résultats l'est intégralement ; ce qui est approchant
   se présente à part et s'annonce comme tel. C'est une propriété du produit, pas d'un
   écran : aucune coque n'a le droit de les confondre.

## Impeccable

Le skill de design `impeccable` est copié dans `.claude/skills/impeccable`, tel quel,
depuis `github.com/pbakaus/impeccable` (`3c761b6`, version 4.13.20). **Il ne sert que sur
demande** : ne pas le lancer de soi-même, ne pas installer son contrôle automatique
(« hook »). Ses conseils cèdent aux règles du dépôt — aucune typographie en CSS, aucune
fonte distante. Pour le mettre à jour, recopier le dossier entier et changer cette ligne.

## Langue

**Code, identifiants, schéma et messages d'erreur en anglais** — `passage`,
`text_version`, `quote_use`, `locator`. Le noyau a vocation à être publié et à recevoir
des contributions ; un schéma en français fermerait cette porte, et les noms de tables
se retrouvent tels quels dans les exports, les API et la documentation technique.

**Français pour le pilotage et le domaine** : fiches `pilotage/`, notes de `docs/`,
libellés d'interface. Les commentaires de code peuvent être en français quand ils
expliquent une règle philologique ou typographique qui n'a pas d'équivalent anglais
naturel — mieux vaut un commentaire juste en français qu'une traduction approximative.

Les codes de chantier (`MOD`, `TYP`, `ZOT`…) restent tels quels : ce sont des étiquettes,
pas du vocabulaire.

**Deux pièges de nommage, à connaître avant d'écrire une ligne.** En anglais, *quotation*
est le texte cité et *citation* est l'acte de citer ; en français, « citation » désigne le
texte. Le schéma nomme donc `passage_use` l'acte de citer — moche et sans piège — et
laisse « citation » au domaine, dans son sens français. Et le mot `version` seul est
proscrit comme nom de colonne : le mot nu appartient au domaine (`text_version`), tout
sens importé porte le préfixe de son système (`zotero_library_version`,
`zotero_item_version`).

`docs/glossaire.md` définit les mots du domaine et dit pourquoi « témoin » a été écarté.
Il définit les mots, pas les colonnes : le schéma se lit dans le SQL des migrations.
