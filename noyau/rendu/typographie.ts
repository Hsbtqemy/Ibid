// REN-1 — les règles typographiques, appliquées au RENDU et jamais à l'entrée.
//
// C'est l'invariant 1 qui décide de leur place : `text_raw` est fidèle à la source et ne
// bouge pas. Une citation mal espacée dans le PDF d'origine le reste en base, et sort
// bien espacée — de sorte qu'on peut changer d'avis, changer de profil, ou n'en mettre
// aucun, sans avoir rien perdu.

import type { Profil } from "./profils.ts";

/** L'espace fine insécable de l'Imprimerie nationale, et l'insécable ordinaire. */
const FINE = "\u202F";
const INSECABLE = "\u00A0";

// Ce qui compte n'est pas la liste des signes, c'est la garde : on ne pose une espace
// que si le signe est SUIVI d'un blanc, d'une fermeture ou de la fin.
//
// Sans elle, « http://exemple.org » devenait « http :// », « 14:30 » devenait
// « 14 :30 », et toute adresse citée était abîmée par la règle censée l'embellir. Le
// deux-points d'une URL est suivi d'une barre, celui d'une heure d'un chiffre : la
// distinction est là, et elle ne demande aucun dictionnaire.
const DOUBLES = /([\p{L}\p{N}»"')\]])([ \u00A0\u202F\t]*)([;!?:])(?=[\s»"')\]]|$)/gu;

// La même règle, pour une insécable qui est DÉJÀ là : on ne pose rien, on convertit.
// Sans mot devant, donc sans la garde de `DOUBLES` — une insécable devant un signe
// double n'arrive pas dans une heure ni dans une URL.
const DOUBLES_POSEES = /([\u00A0\u202F])([;!?:])(?=[\s»"')\]]|$)/gu;

/** L'étiquette de base d'une langue : `fr-CA` et `FR` valent `fr`. */
import { base, memeLangue } from "../typo/langue.ts";

/** Le texte, espacé selon le profil — et selon la LANGUE de la version.
 *
 *  La langue est le premier argument de la décision, pas un détail. L'espace avant les
 *  signes doubles est un usage français ; l'appliquer à l'anglais, à l'allemand ou à
 *  l'espagnol abîme la citation au lieu de la soigner. Une langue absente du profil
 *  traverse donc sans modification, et `und` en fait partie : ne pas savoir n'autorise
 *  pas à réécrire. */
export function espacer(texte: string, profil: Profil, langue: string): string {
  if (profil.espaces === "aucune") return texte;
  // `memeLangue` et non deux bases comparées : une version dont la langue est
  // inconnue ne doit pas hériter de l'espacement français parce que le profil porte
  // une étiquette vide. Deux absences d'information ne se ressemblent pas.
  if (!profil.espacesPour.some((l) => memeLangue(l, langue))) return texte;
  // Le deux-points prend l'insécable ORDINAIRE dans les deux réglages : c'est ce que
  // prescrit l'Imprimerie nationale, et c'est donc le seul signe sur lequel ses
  // partisans et ceux du tout-insécable sont d'accord. Les trois options ne se
  // distinguent que sur `; ! ?`.
  const avantLesAutres = profil.espaces === "insecable" ? INSECABLE : FINE;
  const pour = (signe: string) => (signe === ":" ? INSECABLE : avantLesAutres);
  const pose = texte
    .replace(DOUBLES, (_, avant: string, __: string, signe: string) =>
      avant + pour(signe) + signe)
    // Une insécable DÉJÀ posée se convertit même sans mot devant elle. La garde de
    // `DOUBLES` sert à ne pas en POSER une au mauvais endroit — dans « 14:30 », dans
    // « http:// » — et elle a raison ; elle n'a aucune raison d'empêcher de convertir
    // celle qui est là. Le cas se rencontre sur la sortie de `citeproc` : un titre qui
    // porte du balisage, « Le <i>Cratyle</i> : un dialogue », met une balise entre le
    // mot et son deux-points, et la fine posée par la locale française y survivait au
    // profil qui demandait l'insécable ordinaire.
    .replace(DOUBLES_POSEES, (_, __: string, signe: string) => pour(signe) + signe);
  // « L'insécable ordinaire PARTOUT au lieu de la fine », dit ce profil — et il le dit
  // pour les polices sans glyphe pour U+202F, où la fine sort en carré blanc. Une fine
  // qui survit quelque part est donc un carré blanc, où qu'elle soit : dans des
  // guillemets que la locale du moteur a espacés, et pour lesquels ce profil n'a aucune
  // règle, aussi bien que devant un signe double. La promesse est totale ou elle ne
  // vaut rien.
  return profil.espaces === "insecable" ? pose.replaceAll(FINE, INSECABLE) : pose;
}

/** Ce qui n'est pas du texte dans une sortie HTML : une balise, ou une entité.
 *
 *  Les deux se ressemblent par ce qu'elles coûtent quand on les traite comme du texte —
 *  elles se terminent par un caractère que la règle française croit être un signe
 *  double, ou en contiennent un. */
const BALISE_OU_ENTITE = /(<[^>]*>|&[#a-zA-Z0-9]+;)/g;

/** Le même espacement, sur une sortie HTML, et sur son TEXTE seulement.
 *
 *  Mesuré sur la sortie réelle de `citeproc`, la règle appliquée à la chaîne entière
 *  abîme deux choses, et aucune des deux ne se voit dans le XML :
 *
 *    · `<span style="font-variant:small-caps;">` devient `small-caps\u00A0;`. Une
 *      insécable n'est PAS un blanc CSS — seuls l'espace, la tabulation et les fins de
 *      ligne le sont —, donc la valeur cesse d'être valide, la déclaration tombe, et les
 *      petites capitales disparaissent du collage sans qu'aucune erreur soit levée ;
 *    · `&#187;` devient `&#187\u00A0;`, c'est-à-dire plus une entité du tout : le
 *      guillemet fermant s'en va avec.
 *
 *  D'où la découpe. Un signe double qu'une balise sépare de son mot n'est pas espacé :
 *  ne rien faire est le bon défaut quand le contexte manque. */
export function espacerHtml(html: string, profil: Profil, langue: string): string {
  if (profil.espaces === "aucune") return html;
  return html.split(BALISE_OU_ENTITE)
    .map((bout, i) => (i % 2 ? bout : espacer(bout, profil, langue)))
    .join("");
}

/** La fine et l'insécable, telles que le RTF les écrit. */
const FINE_RTF = "\\uc0\\u8239{}";
const INSECABLE_RTF = "\\uc0\\u160{}";

/** Le même espacement, sur du RTF.
 *
 *  Une troisième forme du MÊME arbitrage, et il en faut une : le RTF encode tout
 *  caractère hors ASCII en `\uc0\uNNN{}`, donc une fine y est une SUITE DE LETTRES
 *  ASCII et la règle appliquée au texte n'y trouverait rien. Le champ de citation porte
 *  ce RTF, et il doit décrire ce qui est VRAIMENT dans le document : un `formattedCitation`
 *  qui garderait la fine du moteur pendant que la note affiche une insécable ferait
 *  croire à Zotero que quelqu'un a modifié la citation à la main.
 *
 *  On convertit, on ne pose rien : pour un style français, le moteur a déjà posé ses
 *  espaces, et pour un style qui ne l'est pas le profil ne s'applique pas. */
export function espacerRtf(rtf: string, profil: Profil, langue: string): string {
  if (profil.espaces === "aucune") return rtf;
  if (!profil.espacesPour.some((l) => memeLangue(l, langue))) return rtf;
  const avantLesAutres = profil.espaces === "insecable" ? INSECABLE_RTF : FINE_RTF;
  const pose = rtf.replace(
    /\\uc0\\u(?:8239|160)\{\}([;!?:])/g,
    (_, signe: string) => (signe === ":" ? INSECABLE_RTF : avantLesAutres) + signe);
  return profil.espaces === "insecable"
    ? pose.replaceAll(FINE_RTF, INSECABLE_RTF) : pose;
}

// Les écritures droite-à-gauche que le domaine rencontre vraiment : hébreu, araméen,
// arabe, persan, syriaque, yiddish, judéo-espagnol. Par étiquette de langue et non par
// détection de caractères — une citation hébraïque peut commencer par un chiffre.
//
// ─── Les deux systèmes de codes, et le trou qu'ils ont creusé ────────────────
//
// Cette liste ne portait que des codes ISO 639-1 pour les langues qui en ont un, et elle
// a donc ignoré `hbo` — L'HÉBREU BIBLIQUE, c'est-à-dire la langue hébraïque de ce projet.
// `hbo` est ce que l'aide de `citer` donne en exemple, ce que l'aide de `chercher`
// répète, et ce que porte le psaume du JEU D'ESSAI, la donnée de référence du dépôt.
// Le psaume s'affichait donc de gauche à droite sur les trois écrans, et se collait dans
// un paragraphe français sans isolant — exactement le « défaut rageant » décrit vingt
// lignes plus bas, contre lequel tout ce code a été écrit.
//
// Aucun essai ne le voyait : les essais du sens d'écriture disent tous `he`, que personne
// n'écrit ici. La règle était éprouvée sur une étiquette que le projet n'emploie pas,
// pendant que la donnée qu'il montre en exemple tombait dans le trou.
//
// D'où la forme d'aujourd'hui : chaque langue paraît sous TOUS les codes qu'un lecteur
// peut écrire — 639-1 et 639-3 —, et les langues anciennes, qui n'ont que du 639-3,
// paraissent enfin. Un code absent ne produit pas d'erreur, il produit un texte à
// l'envers que personne ne signale : c'est pour ça que la liste penche vers le trop.
const DROITE_A_GAUCHE = new Set([
  // Hébreu : moderne (`iw` est l'ancien code de `he`), et BIBLIQUE, qui est celui d'ici.
  "he", "iw", "heb", "hbo", "smp",
  // Araméen : impérial, judéo-palestinien, judéo-babylonien, samaritain, syriaque.
  "arc", "jpa", "tmr", "sam", "syr", "syc", "aii", "tru",
  // Arabe, classique compris, et judéo-arabe.
  "ar", "ara", "arb", "jrb", "arz", "ary",
  // Persan, dari, pehlevi — et judéo-persan.
  "fa", "fas", "per", "pes", "prs", "pal", "jpr",
  // Yiddish, judéo-espagnol.
  "yi", "yid", "ydd", "yih", "lad",
  // Alphabets sémitiques d'épigraphie : phénicien, punique, arabique du Nord.
  "phn", "xpu", "xna",
  // Les autres langues modernes en écriture arabe ou thâna, pour la même raison : leur
  // absence ne se signale pas.
  "ur", "urd", "ps", "pus", "sd", "snd", "ug", "uig", "dv", "div", "ckb", "ks", "kas",
]);

export const estDroiteAGauche = (langue: string): boolean => DROITE_A_GAUCHE.has(base(langue));

/** Encadre une version droite-à-gauche par des isolants directionnels.
 *
 *  Trois caractères invisibles qui règlent un défaut rageant : collée dans un paragraphe
 *  français, une citation hébraïque voit sa ponctuation finale sauter de l'autre côté —
 *  le point d'une phrase hébraïque atterrit à gauche, où il ne veut rien dire. C'est
 *  l'algorithme bidirectionnel d'Unicode qui le fait, correctement, faute de savoir où
 *  s'arrête la citation. L'isolat le lui dit.
 *
 *  `FSI`/`PDI` plutôt que `RLE`/`PDF` : l'isolat coupe l'influence dans les DEUX sens,
 *  l'incorporation ne coupe que l'une d'elles. */
export function isoler(texte: string, langue: string, profil: Profil): string {
  if (!profil.isolantsBidi || !estDroiteAGauche(langue)) return texte;
  return `\u2068${texte}\u2069`;
}

/** Vrai si la citation se rend en bloc plutôt qu'entre guillemets.
 *
 *  En bloc, les guillemets DISPARAISSENT — c'est la règle de l'usage français, pas une
 *  variante décorative — et la référence se détache. Ce n'est donc pas le même rendu
 *  avec une marge, c'est un autre rendu. */
export const enBloc = (texte: string, profil: Profil): boolean =>
  profil.seuilBloc > 0 && texte.length > profil.seuilBloc;
