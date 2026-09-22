// TYP-1 — l'étiquette de langue.
//
// Une règle de trois lignes, et elle était écrite à six endroits : la recherche, la
// facette des collections, l'espacement, le sens d'écriture, le choix d'une localisation
// CSL. Aucune ne divergeait — et c'est précisément le moment de les réunir, pas après.
//
// La note de runtime l'a dit de la façon la plus claire à propos d'un tout autre sujet :
// « les règles qui ne doivent jamais diverger existeraient en deux exemplaires, avec deux
// suites de tests. Cet écart-là ne se voit pas. » Ici l'écart se manifesterait par une
// recherche « en français » qui ne rendrait pas le même ensemble que la facette
// « français » de l'écran d'à côté, et personne ne saurait laquelle a tort.
//
// Ce qu'on compare, c'est la SOUS-ÉTIQUETTE PRIMAIRE d'une étiquette BCP 47 : `fr` pour
// `fr-CA`, `grc` pour `grc-x-ibycus`. Exiger l'étiquette entière laisserait dehors la
// moitié d'une base réelle — un utilisateur qui saisit en `fr-CA` et cherche en `fr`.

/** La sous-étiquette primaire, en minuscules. Chaîne vide si l'étiquette n'en a pas. */
export function base(etiquette: string): string {
  return etiquette.trim().toLowerCase().split("-")[0] ?? "";
}

/** Deux étiquettes désignent-elles la même langue, au sens où ce projet en a besoin ?
 *
 *  Une étiquette sans base — vide, ou faite de séparateurs — ne vaut aucune autre, pas
 *  même une seconde étiquette vide : sans quoi deux absences d'information se
 *  ressembleraient, ce qui est le contraire de ce qu'on veut savoir. */
export function memeLangue(a: string, b: string): boolean {
  const x = base(a);
  return x !== "" && x === base(b);
}

// ─── CE QUI PEUT ENTRER COMME ÉTIQUETTE ──────────────────────────────────────
//
// LE DÉFAUT MESURÉ le 22 septembre : n'importe quelle chaîne entrait comme langue —
// « francais », « Grec ancien », « zzz ». Aucune erreur, et trois conséquences qui ne se
// voient pas tout de suite :
//
//   · la facette se dédouble. « fr » et « francais » sont deux langues, et une recherche
//     restreinte à `fr` rend MOINS que ce qu'on demande, sans le dire — ce que
//     l'invariant 7 interdit. C'est le même écart que celui contre lequel `memeLangue`
//     a été écrite, par l'autre bout : elle réunit deux écritures d'une même étiquette,
//     et rien n'empêchait d'en écrire une qui n'en est pas une ;
//   · le sens d'écriture se décide là-dessus. Une citation d'hébreu entrée « hébreu » au
//     lieu de `hbo` se rend de gauche à droite, et le document est faux ;
//   · la collation aussi : deux orthographes de la même langue ne se rangent plus
//     ensemble.
//
// UN REFUS ET UN AVIS, ET NON UNE LISTE. Une liste fermée serait une faute contre ce
// projet : les humanités citent l'akkadien, le copte, le vieux-norrois, et la liste
// serait toujours trop courte. La BONNE FORME se contrôle sans rien décider du contenu.
// Mesuré sur trente étiquettes du domaine : le contrôle accepte `grc`, `hbo`, `syc`,
// `cop`, `arc`, `akk`, `sux`, `egy`, `chu`, `non`, `fro`, `frm`, `grc-Grek`, `fr-FR`, et
// refuse `Grec ancien`, `fr_FR`, et le vide.
//
// Ce qu'il n'attrape pas — « francais » et « zzz » sont syntaxiquement valides — relève
// de l'AVIS, jamais du refus : ICU ignore `hbo`, l'hébreu biblique, et `xcl`, l'arménien
// classique. Refuser sur sa méconnaissance fermerait la porte à deux langues réelles du
// public visé. Mieux vaut dire « je ne connais pas celle-ci » et laisser passer.

/** Une étiquette de langue qui n'en est pas une. */
import { Refusable } from "../refus.ts";

export class LangueMalformee extends Refusable {}

/** Le refus, ou `null`. La forme seule : ce qui est syntaxiquement une étiquette passe,
 *  quelle que soit la langue qu'elle nomme. */
export function plainteDeLangue(etiquette: string): string | null {
  const propre = etiquette.trim();
  if (!propre)
    return "la langue manque, et sans elle ce texte n'est pas citable : elle décide du\n" +
      "sens d'écriture, de la collation, et de ce qu'une recherche par langue rend.\n" +
      "  Les étiquettes sont celles de BCP 47 : fr, grc, la, hbo, ar…";
  try {
    Intl.getCanonicalLocales(propre);
  } catch {
    return `« ${propre} » n'est pas une étiquette de langue.\n` +
      "Les étiquettes sont celles de BCP 47 — des lettres, éventuellement un tiret :\n" +
      "  fr, grc, la, hbo, ar, syc, cop, arc, akk…  et grc-Grek, fr-FR pour préciser.\n" +
      "  Le nom de la langue en toutes lettres n'en est pas une.";
  }
  return null;
}

/** L'avis quand l'étiquette est bien formée mais qu'aucune langue connue ne lui répond.
 *
 *  Un avis, et pas un refus : `hbo` et `xcl` sont dans ce cas, et sont justes. Ce qu'on
 *  dit ici est « vérifiez », pas « non ». */
export function avisDeLangue(etiquette: string): string | null {
  const propre = etiquette.trim();
  if (!propre || plainteDeLangue(propre)) return null;
  let nom: string | undefined;
  try {
    nom = new Intl.DisplayNames(["fr"], { type: "language", fallback: "none" }).of(propre);
  } catch { nom = undefined; }
  if (nom) return null;
  return `« ${propre} » est une étiquette valide, mais aucune langue connue n'y répond.\n` +
    "  C'est normal pour certaines langues anciennes — hbo, xcl — et c'est la faute de\n" +
    "  frappe habituelle pour les autres. La langue décide du sens d'écriture et de ce\n" +
    "  qu'une recherche par langue rend : deux orthographes font deux langues.";
}
