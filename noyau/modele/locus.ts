// MOD-1 — les clés de tri d'un locus.
//
// Invariant 6 : un lieu textuel doit s'ordonner selon l'ordre du texte, quelle que
// soit la façon dont il s'écrit. Ce module produit la chaîne dont l'ordre
// lexicographique est cet ordre-là ; la base ne fait que la stocker et la comparer.
//
// Le contrat, en une phrase : chaque composante est encodée sur une largeur fixe et
// les composantes sont jointes par un point.
//
//   Rép. 514a        → 00000514.a
//   Il. I, 7         → 00000001.00000007
//   Bekker 1094a23   → 00001094.a.00000023
//   DK 22 B 12       → 00000022.b.00000012
//
// Deux propriétés qui tombent toutes seules et qu'il faut connaître :
//
//   · Le cadrage à gauche par des zéros est ce qui fait que le vers 10 vient après
//     le vers 2. Sans lui, l'ordre serait celui du dictionnaire — « 10 » avant « 2 » —
//     et la fresque d'un chant d'Homère serait fausse sans que rien ne le signale.
//   · Un préfixe vient avant ce qu'il préfixe : « Rép. 514 » précède « Rép. 514a »,
//     ce qui est l'ordre attendu de la page entière avant sa section.
//
// Et une convention à connaître : le chiffre vient avant la lettre à une position
// donnée, puisque « 0 » précède « a ». Ça n'a de conséquence que si un système mélange
// les deux à la même position, ce qu'aucun des systèmes connus ne fait.
//
// La borne haute porte un terminateur, et c'est ce qui rend l'intervalle FERMÉ sur les
// subdivisions. Sans lui, « chant I » ne contenait pas I, 3 et « Rép. 514a » ne
// contenait pas sa ligne 3 : la clé du point est un préfixe strict de celle de sa
// subdivision, donc elle lui est inférieure, donc la subdivision tombait hors de son
// propre intervalle. Une citation grossière ne remontait pas les citations fines
// qu'elle englobe — une sous-correspondance, et donc le pire défaut possible : rien ne
// la signale, l'utilisateur conclut que sa base est vide sur ce passage.
//
// Le terminateur est choisi au-dessus de tout ce qu'une clé peut contenir — chiffres,
// lettres minuscules, et le point séparateur qui leur est inférieur. D'où la
// restriction des composantes textuelles : ce qui pourrait le dépasser est refusé.

/** Une composante de locus : un rang numérique, ou une section désignée par une
 *  lettre — le « a » de Stephanus, le « B » de Diels-Kranz. */
export type Composante = number | string;

const LARGEUR = 8;
const MAX = 10 ** LARGEUR - 1;
/** Trie au-dessus de « z » et de « 9 », donc au-dessus de toute clé. */
const TERMINATEUR = "~";
const COMPOSANTE_TEXTE = /^[a-z0-9-]+$/;

function encoderComposante(c: Composante): string {
  if (typeof c === "number") {
    if (!Number.isInteger(c) || c < 0 || c > MAX)
      throw new RangeError(`composante numérique hors de [0, ${MAX}] : ${c}`);
    return String(c).padStart(LARGEUR, "0");
  }
  const s = c.trim().toLowerCase();
  // Le point sépare, le terminateur ferme : laisser passer l'un ou l'autre décalerait
  // silencieusement l'ordre. Tout ce qui n'est pas chiffre, lettre ou trait d'union
  // est donc refusé plutôt qu'encodé approximativement.
  if (!COMPOSANTE_TEXTE.test(s)) throw new RangeError(`composante textuelle invalide : ${JSON.stringify(c)}`);
  return s;
}

/** La clé d'un point du texte. */
export function cleDeTri(composantes: readonly Composante[]): string {
  if (composantes.length === 0) throw new RangeError("un locus ordonnable a au moins une composante");
  return composantes.map(encoderComposante).join(".");
}

export type Intervalle = { sort_start: string; sort_end: string };

/** Les deux bornes d'un locus. Une citation réelle est presque toujours un
 *  intervalle ; le locus ponctuel est celui dont les bornes sont égales. */
export function encoderIntervalle(
  debut: readonly Composante[],
  fin: readonly Composante[] = debut,
): Intervalle {
  const sort_start = cleDeTri(debut);
  // Fermée sur les subdivisions de la borne haute : « I, 1–7 » couvre I, 7 et tout ce
  // qui s'y subdivise, « chant I » couvre tout le chant.
  const sort_end = cleDeTri(fin) + TERMINATEUR;
  // La base tient déjà la règle par un CHECK ; la refuser ici donne l'erreur à
  // l'endroit où on peut encore dire laquelle des deux bornes est en cause.
  if (sort_end < sort_start)
    throw new RangeError(`intervalle à l'envers : ${sort_start} > ${sort_end}`);
  return { sort_start, sort_end };
}

/** Vrai si le point tombe dans l'intervalle — bornes et subdivisions comprises. La
 *  même comparaison s'écrit en SQL — `? BETWEEN sort_start AND sort_end` — et c'est
 *  voulu : la recherche et le noyau doivent ordonner pareil. */
export const contient = (i: Intervalle, point: string): boolean =>
  point >= i.sort_start && point <= i.sort_end;
