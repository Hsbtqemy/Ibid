// TYP-1 — la collation.
//
// Elle ORDONNE. C'est l'autre artefact, et il ne faut jamais les confondre : la clé
// de pliage rapproche « å » et « a », la collation les sépare et place « å » après
// « z » en suédois. Si un seul objet servait aux deux, le pliage serait indéfendable ;
// séparés, ses limites sont bornées.
//
// Une conséquence à connaître, et qui n'est pas neutre pour la suite : cette
// comparaison ne descend PAS dans SQLite. La base ne sait pas appeler ICU, et le
// runtime n'expose pas l'enregistrement d'une collation personnalisée. Donc :
//
//   · l'ordre d'un locus passe par sa clé de tri, qui est une chaîne conçue pour que
//     l'ordre binaire soit le bon — c'est pour ça qu'elle existe ;
//   · l'ordre alphabétique d'auteurs ou de titres se fait dans le noyau, après
//     lecture, ou approximativement par les colonnes `sort_*`.
//
// Ce n'est pas un défaut du choix de runtime : ICU vivrait dans l'application quel
// que soit le langage. C'est l'endroit qu'il faut savoir.

/** Comparateur pour une langue donnée. `sensitivity: "variant"` est le réglage strict :
 *  les lettres distinctes le restent, ce qui est exactement le contraire du pliage. */
const collateurs = new Map<string, Intl.Collator>();

export function comparateur(langue: string): (a: string, b: string) => number {
  // Mémorisé par langue : construire un collateur coûte, et l'appeler dans une boucle
  // de tri en construirait un par comparaison.
  let c = collateurs.get(langue);
  if (!c) collateurs.set(langue, (c = new Intl.Collator(langue, { sensitivity: "variant", numeric: true })));
  return c.compare;
}

/** Trie une liste selon l'orthographe d'une langue. */
export function trier<T>(items: readonly T[], langue: string, cle: (item: T) => string): T[] {
  const c = comparateur(langue);
  return [...items].sort((a, b) => c(cle(a), cle(b)));
}
