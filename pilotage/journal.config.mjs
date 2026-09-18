// L'inventaire de CE dépôt : ce qu'aucun outil ne peut deviner — où sont les fichiers
// et comment s'appellent les branches. Pas de grammaire, pas de réglage de lecture.
//
// Le fichier est facultatif. Sans lui on garde les fiches, les passes et le contrôleur ;
// on perd les masses par aire, la veille à seuil et le démenti des `à venir`.

export default {
  // Refs d'intégration, de l'amont vers l'aval. Un chantier vit sur la première qui
  // contient son dernier commit ; à défaut sur la branche courante, donc pas intégré.
  //
  // `origin/main` et non `main` : c'est l'intégration réelle qu'on mesure. Avec la
  // branche locale, un chantier déclaré `livré` serait confirmé par un commit jamais
  // poussé — le démenti de `livré` ne servirait plus à rien.
  //
  // `main` d'abord : l'outil retient la PREMIÈRE ref qui contient le dernier commit
  // d'un chantier. Dans cet ordre, ce qui est dans les deux s'annonce intégré, et ce
  // qui n'est que sur `dev` s'annonce comme tel. Inversé, tout dirait « dev » et le
  // journal cesserait de distinguer les deux.
  refs: ["origin/main", "origin/dev"],

  // Une aire = un préfixe de chemin, le PREMIER qui matche l'emporte. Un tableau de
  // paires, jamais un objet : l'outil itère `for (const [nom, prefixe] of aires)`.
  //
  // `INF` (racine, CI, packaging) n'est pas une aire et n'apparaît pas ici : il n'a pas
  // de préfixe de chemin. Il reste un code de chantier valide pour les commits.
  //
  // `OCR` en est une, bien qu'elle n'exporte pas de code : elle invoque un outil hors
  // processus, et sa masse mérite d'être suivie comme les autres.
  aires: [
    ["MOD", "noyau/modele/"],
    ["TYP", "noyau/typo/"],
    ["ZOT", "noyau/zotero/"],
    ["IMP", "noyau/import/"],
    ["RCH", "noyau/recherche/"],
    ["REN", "noyau/rendu/"],
    ["MEM", "noyau/memo/"],
    ["OCR", "outils/ocr/"],
    ["IHM", "coques/"],
  ],

  // Sans barre finale : l'outil compose `dossier + "/"`. Avec `"docs/"`, le test porte
  // sur `docs//`, ne matche jamais, et une note de conception compte alors comme un
  // commit de code — ce qui dément un `à venir` qui était juste.
  documentation: { dossier: "docs" },

  // Le seul chiffre du tableau de bord qui ait une limite réelle. Les règles
  // typographiques sont ce qui grossit sans fin dans un projet comme celui-ci.
  //
  // `jours` est obligatoire en pratique : sans lui la commande interne reçoit
  // `--since=undefined days ago`, échoue, et le bandeau disparaît sans rien dire.
  // `chantier` est ce qui rend le chiffre actionnable — sinon on voit qu'il monte,
  // pas où agir.
  //
  // Seuil PROVISOIRE. Les 800 lignes venaient d'un noyau supposé en Python ; le
  // TypeScript est plus verbeux, et le même volume de règles y occupe davantage de
  // place. À réévaluer sur le fichier réel, une fois qu'il portera de vraies règles.
  veille: { fichier: "noyau/typo/regles.ts", seuil: 800, jours: 90, chantier: "TYP-1" },
};
