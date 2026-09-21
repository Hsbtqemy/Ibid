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
export const REGLE_VERSION = 4;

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
  // ── La barre de fraction, arrivée en version 4 ───────────────────────────────
  //
  // NFKD décompose « ½ » en « 1⁄2 » — et garde U+2044 FRACTION SLASH, qui n'est PAS
  // la barre du clavier. Une citation contenant « ½ » était donc introuvable par
  // « 1/2 », tapé comme tout le monde le tape. Silence, pas erreur : la famille
  // habituelle, et le pire défaut possible selon la règle écrite en tête de ce
  // fichier — une correspondance manquante se cache, et l'utilisateur conclut que le
  // mot n'est pas dans sa base.
  //
  // Une seule ligne couvre toute la famille, puisque c'est NFKD qui produit le
  // séparateur : ¼ ½ ¾ ⅓ ⅔ ⅛ et leurs sœurs passent toutes par là.
  ["⁄", "/"], // U+2044, ce que NFKD laisse des fractions
  ["∕", "/"], // U+2215, la barre de division, tapée par personne mais reçue
  // Le i sans point du turc. Le replier fait perdre au turc une distinction de
  // lettres ; ne pas le replier ferait manquer des résultats. Entre sur-rapprocher
  // et sous-rapprocher, la règle du chantier tranche.
  ["ı", "i"], // ı
];

const MARQUES = /\p{M}+/gu;
const ESPACES = /\s+/gu;

// ── La césure, arrivée en version 2 ──────────────────────────────────────────
//
// Un texte tiré d'un PDF porte les coupures de la mise en page : « quelque chose de
// plus posi-\ntif ». Sans rien faire, la clé contient « posi- tif » et la citation est
// INTROUVABLE par le mot « positif » — qu'elle contient pourtant. C'est le défaut que
// ce chantier existe pour interdire, et il était là depuis le début.
//
// Deux traitements, et ils ne font pas la même chose.
//
// Le premier RECOLLE : un tiret suivi d'un saut de ligne, puis d'une lettre, est une
// coupure de mise en page — le tiret et le blanc disparaissent tous les deux. C'est le
// seul endroit où l'on peut l'affirmer sans dictionnaire, parce que le saut de ligne
// est la preuve.
//
// Le second RETIRE les tirets restants. « porte-parole » et « porteparole » se
// rejoignent alors, dans les deux sens — celui qui tape l'un trouve l'autre. C'est du
// sur-rapprochement, donc le sens autorisé. Le prix : « porte parole », avec une
// espace, ne rejoint plus rien ; entre les deux, c'est la forme avec tiret qu'on tape.
//
// Ce qu'on ne fait PAS : décider si « porte-\nparole » gardait son tiret. Ça demande un
// dictionnaire, et le rendu — lui — devra poser la question plutôt que d'y répondre.
// Ici la question ne se pose pas : les deux formes donnent la même clé.

// ── Les caractères sans largeur, arrivés en version 3 ────────────────────────
//
// Ni la normalisation ni `\p{M}` ni `\s` ne les touchent : ce ne sont pas des marques,
// ce ne sont pas des espaces, et ils traversaient la règle intacts. Un mot qui en porte
// un au milieu — « exem⟨ZWSP⟩ple » — ne se retrouve donc PAS en tapant « exemple ».
// C'est le défaut que ce chantier existe pour interdire, et il se trouvait à un endroit
// où rien ne le montre : on ne voit pas ce qui n'a pas de largeur.
//
// Ils arrivent par les chemins que ce produit emprunte tous les jours. L'indicateur
// d'ordre des octets ouvre un texte collé depuis un éditeur. L'extraction d'un PDF et
// la copie depuis une page web sèment des espaces nulles aux coupures de ligne. Et les
// isolants directionnels U+2066–2069 sont posés par NOTRE PROPRE rendu : une citation
// hébraïque recopiée depuis notre sortie les rapporterait avec elle.
//
// Les retirer est du sur-rapprochement, donc le sens autorisé. Le prix est écrit plus
// bas avec les autres : le persan et l'arabe emploient le liant nul U+200C pour séparer
// deux mots que l'absence de liant colle, et la clé les rejoint. Du bruit, jamais du
// silence — c'est l'arbitrage déjà rendu pour le i turc et le rond en chef suédois.
//
// U+2028 et U+2029 n'y sont PAS : ce sont des séparateurs de ligne, `\s` les prend
// déjà, et les retirer collerait deux mots que la mise en page séparait.
const INVISIBLES = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/gu;

const CESURE = /(\p{L})[-\u00AD\u2010\u2011]\s*[\r\n]\s*(\p{L})/gu;
const TIRETS = /[-\u00AD\u2010\u2011\u2012\u2013\u2014]/gu;

/** La clé de rapprochement. À appliquer au texte enregistré comme à la requête : les
 *  deux côtés doivent passer par la même règle, sinon la comparaison est un hasard. */
export function plier(texte: string): string {
  let s = texte
    // Les invisibles d'abord : une espace nulle glissée entre le tiret et le saut de
    // ligne empêcherait la césure de se reconnaître, `\s` ne la voyant pas.
    .replace(INVISIBLES, "")
    // Recoller AVANT toute normalisation : le saut de ligne est la preuve de la
    // coupure, et l'écrasement des espaces le ferait disparaître.
    .replace(CESURE, "$1$2")
    // Décompose ce qui est décomposable : le grec polytonique précomposé rejoint sa
    // forme combinante, les ligatures de présentation se défont.
    .normalize("NFKD")
    // Retire les marques combinantes : accents et esprits du grec, iota souscrit,
    // points-voyelles de l'hébreu — d'où l'hébreu ponctué retrouvé par une requête
    // non ponctuée, qui est la façon dont on cherche l'hébreu.
    .replace(MARQUES, "")
    .toLowerCase();
  for (const [de, vers] of REPLIS) s = s.replaceAll(de, vers);
  return s.replace(TIRETS, "").replace(ESPACES, " ").trim();
}

/** Vrai si les deux textes se rapprochent sous la règle courante. */
export const seReplient = (a: string, b: string): boolean => plier(a) === plier(b);

// Ce que la règle ne couvre pas, écrit ici plutôt que découvert :
//
//   · Un mot coupé sans tiret — certains PDF les perdent à l'extraction — ne se
//     recolle pas. Il n'y a rien à quoi se raccrocher : « posi tif » est
//     indiscernable de deux mots.
//   · « porte parole » écrit avec une espace ne rejoint pas « porte-parole ». Le
//     choix inverse aurait rapproché toutes les paires de mots voisins.
//
//
//   · Le persan et l'arabe perdent le liant nul, qui y sépare deux mots que l'absence
//     de liant collerait. Même arbitrage que les deux lignes qui suivent : un mot de
//     trop se voit, un mot manquant ne se voit pas.
//   · Le turc perd la distinction du i pointé. Assumé : du bruit, jamais du silence.
//   · Les langues où le rond en chef ou le tréma est une lettre à part entière —
//     suédois, danois, allemand — voient « å » et « a » se rejoindre. Sans effet sur
//     le TRI, qui passe par la collation et respecte l'orthographe.
//   · Aucune lemmatisation : « ἀληθείας » ne rejoint pas « ἀλήθεια ». C'est un autre
//     métier, et il n'a pas sa place dans une clé.
