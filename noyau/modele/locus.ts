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

/** Une composante de locus : un rang numérique, ou une section désignée par une
 *  lettre — le « a » de Stephanus, le « B » de Diels-Kranz. */
export type Composante = number | string;

const LARGEUR = 8;
const MAX = 10 ** LARGEUR - 1;

function encoderComposante(c: Composante): string {
  if (typeof c === "number") {
    if (!Number.isInteger(c) || c < 0 || c > MAX)
      throw new RangeError(`composante numérique hors de [0, ${MAX}] : ${c}`);
    return String(c).padStart(LARGEUR, "0");
  }
  const s = c.trim().toLowerCase();
  // Le point est le séparateur : le laisser passer dans une composante décalerait
  // silencieusement toutes les suivantes.
  if (!s || s.includes(".")) throw new RangeError(`composante textuelle invalide : ${JSON.stringify(c)}`);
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
  const sort_end = cleDeTri(fin);
  // La base tient déjà la règle par un CHECK ; la refuser ici donne l'erreur à
  // l'endroit où on peut encore dire laquelle des deux bornes est en cause.
  if (sort_end < sort_start)
    throw new RangeError(`intervalle à l'envers : ${sort_start} > ${sort_end}`);
  return { sort_start, sort_end };
}

/** Vrai si le point tombe dans l'intervalle, bornes comprises. La même comparaison
 *  s'écrit en SQL — `? BETWEEN sort_start AND sort_end` — et c'est voulu : la
 *  recherche et le noyau doivent ordonner pareil. */
export const contient = (i: Intervalle, point: string): boolean =>
  point >= i.sort_start && point <= i.sort_end;
