// TYP-1 — la règle de pliage.
//
// Elle produit la clé qui sert à RAPPROCHER. Elle n'ordonne rien : ordonner est
// l'affaire de la collation, qui vit à côté et qui n'a pas les mêmes devoirs.
//
// Le principe qui arbitre chaque cas douteux : **sur-rapprocher est permis,
// sous-rapprocher ne l'est jamais.** Une correspondance en trop se voit et s'écarte ;
// une correspondance manquante se cache, et l'utilisateur conclut que le mot n'est
// pas dans sa base. C'est le pire défaut possible, et c'est pour l'éviter que ce
// chantier passe avant tout import.
//
// Pourquoi la règle s'écrit au lieu de s'hériter — mesuré, pas supposé :
//
//   · Le tokenizer de SQLite, même réglé pour retirer les diacritiques, replie le
//     latin et laisse passer le grec entier, l'iota souscrit, le sigma final et les
//     points-voyelles hébreux. La recherche marcherait sur le français et échouerait
//     en silence sur le grec.
//   · JavaScript n'a pas de `casefold` : `"ς".toLowerCase()` rend `"ς"`.
//   · La décomposition en compatibilité ne défait PAS « œ » ni « æ » — Unicode les
//     traite comme des lettres et non comme des ligatures. Seules les ligatures de
//     présentation, « ﬁ » et ses sœurs, se défont toutes seules.
//
// Toute ligne du tableau ci-dessous existe parce qu'une bibliothèque standard ne la
// fait pas.

/** Numéro de la règle. Il est écrit à côté de chaque clé produite : c'est ce qui rend
 *  les lignes périmées repérables le jour où la règle s'améliore. Une modification de
 *  ce fichier qui change une clé DOIT l'incrémenter. */
export const REGLE_VERSION = 1;

/** Ce que ni la normalisation ni la mise en minuscules ne font. */
const REPLIS: ReadonlyArray<readonly [string, string]> = [
  // Le sigma final est une lettre, pas un diacritique : aucune normalisation ne le
  // touche, et `toLowerCase` le laisse tel quel.
  ["ς", "σ"], // ς → σ
  // Les finales hébraïques sont le même cas, cinq fois : כ ם ן ף ץ en fin de mot.
  ["ך", "כ"], // ך → כ
  ["ם", "מ"], // ם → מ
  ["ן", "נ"], // ן → נ
  ["ף", "פ"], // ף → פ
  ["ץ", "צ"], // ץ → צ
  // Ligatures que Unicode tient pour des lettres : elles ne se décomposent pas.
  ["œ", "oe"], // œ
  ["æ", "ae"], // æ
  // L'eszett : `toLowerCase` ne le déplie pas, seul un vrai `casefold` le ferait.
  ["ß", "ss"], // ß
  // Lettres dont le signe est un trait et non une marque combinante : la
  // décomposition ne les atteint pas. Les replier sur-rapproche — c'est le sens
  // autorisé.
  ["ø", "o"], // ø
  ["đ", "d"], // đ
  ["ð", "d"], // ð
  ["ł", "l"], // ł
  ["ħ", "h"], // ħ
  ["ŧ", "t"], // ŧ
  // Le i sans point du turc. Le replier fait perdre au turc une distinction de
  // lettres ; ne pas le replier ferait manquer des résultats. Entre sur-rapprocher
  // et sous-rapprocher, la règle du chantier tranche.
  ["ı", "i"], // ı
];

const MARQUES = /\p{M}+/gu;
const ESPACES = /\s+/gu;

/** La clé de rapprochement. À appliquer au texte enregistré comme à la requête : les
 *  deux côtés doivent passer par la même règle, sinon la comparaison est un hasard. */
export function plier(texte: string): string {
  let s = texte
    // Décompose ce qui est décomposable : le grec polytonique précomposé rejoint sa
    // forme combinante, les ligatures de présentation se défont.
    .normalize("NFKD")
    // Retire les marques combinantes : accents et esprits du grec, iota souscrit,
    // points-voyelles de l'hébreu — d'où l'hébreu ponctué retrouvé par une requête
    // non ponctuée, qui est la façon dont on cherche l'hébreu.
    .replace(MARQUES, "")
    .toLowerCase();
  for (const [de, vers] of REPLIS) s = s.replaceAll(de, vers);
  return s.replace(ESPACES, " ").trim();
}

/** Vrai si les deux textes se rapprochent sous la règle courante. */
export const seReplient = (a: string, b: string): boolean => plier(a) === plier(b);

// Ce que la version 1 ne couvre pas, écrit ici plutôt que découvert :
//
//   · Le turc perd la distinction du i pointé. Assumé : du bruit, jamais du silence.
//   · Les langues où le rond en chef ou le tréma est une lettre à part entière —
//     suédois, danois, allemand — voient « å » et « a » se rejoindre. Sans effet sur
//     le TRI, qui passe par la collation et respecte l'orthographe.
//   · Aucune lemmatisation : « ἀληθείας » ne rejoint pas « ἀλήθεια ». C'est un autre
//     métier, et il n'a pas sa place dans une clé.
