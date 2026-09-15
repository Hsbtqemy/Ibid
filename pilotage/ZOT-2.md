---
chantier: ZOT-2
statut: à venir
---

# ZOT-2 — les annotations deviennent des citations

**Point de départ** — dépend de ZOT-1 pour le transport et de TYP-1 pour la normalisation.

## Reste

### Arbitrages
- [ ] Trancher le rattachement d'une annotation à un passage quand plusieurs annotations visent le même endroit
- [ ] Trancher si les couleurs deviennent des tags libres ou des facettes

### Import
- [ ] Une bibliothèque de test contenant N annotations produit N versions de texte
- [ ] Chaque version importée porte le libellé de page fourni par Zotero
- [ ] Le commentaire d'une annotation arrive dans la note et jamais dans le texte de la citation
- [ ] La couleur d'une annotation produit un tag
- [ ] Une annotation d'EPUB conserve sa localisation exploitable

### Idempotence
- [ ] Une réimportation complète ne crée aucun doublon
- [ ] Une annotation modifiée dans Zotero met à jour sa version sans effacer les tags ajoutés localement
- [ ] Un item supprimé dans Zotero laisse ses citations en place et les marque orphelines
- [ ] Aucune écriture n'est faite dans Zotero par ce chantier

### Retour à la source
- [ ] Une citation importée expose un lien qui ouvre son item dans Zotero
- [ ] Une citation issue d'un PDF expose un lien qui ouvre le PDF à la bonne page

## Contexte

C'est le gisement. Tout utilisateur de Zotero a déjà une base de citations qui s'ignore,
dispersée dans ses PDF sous forme de passages surlignés. Ce chantier la révèle en une
opération, et c'est le meilleur onboarding possible : l'utilisateur voit ses citations
apparaître sans avoir rien saisi.

Dans l'API, les annotations sont des items enfants de la pièce jointe. Vérifier les noms
exacts des champs contre le schéma publié sur `api.zotero.org/schema` avant d'écrire le
mapping — ils n'ont pas été confirmés au moment du cadrage.

Principe non négociable : Zotero possède les métadonnées bibliographiques, nous possédons
les citations. Rien n'est jamais stocké dans une note Zotero — c'est la solution de
facilité, plusieurs plugins la prennent, et elle corrompt les données au premier conflit
de synchronisation.
