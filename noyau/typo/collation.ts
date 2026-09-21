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

const REGLAGE: Intl.CollatorOptions = { sensitivity: "variant", numeric: true };

/** Un comparateur pour cette langue, et jamais une exception.
 *
 *  `Intl.Collator` LÈVE sur une étiquette mal formée — « français », « fr_FR », et la
 *  chaîne vide. Ce n'est pas une donnée du domaine mais une préférence d'affichage, qui
 *  arrive par une option de ligne de commande ou par un paramètre d'URL : `?langue=`
 *  suffisait à faire sortir la couture en erreur non traitée, sans liste et sans
 *  explication.
 *
 *  On retombe donc sur l'ordre par défaut de la machine plutôt que de refuser. Ce n'est
 *  pas la tolérance silencieuse que ce dépôt refuse ailleurs : là où une donnée fausse
 *  se tait et fausse un résultat, ici le résultat est COMPLET et seul son ordre change
 *  — et un ordre inattendu se voit, alors qu'une liste absente n'apprend rien. Trier
 *  dans la mauvaise langue vaut mieux que ne rien montrer.
 *
 *  Une étiquette inconnue mais bien formée — « zz » — ne pose pas ce problème : `Intl`
 *  l'accepte et retombe tout seul. */
export function comparateur(langue: string): (a: string, b: string) => number {
  // Mémorisé par langue : construire un collateur coûte, et l'appeler dans une boucle
  // de tri en construirait un par comparaison. Le repli se mémorise sous la même clé,
  // pour ne pas relever l'exception à chaque appel.
  let c = collateurs.get(langue);
  if (!c) {
    try {
      c = new Intl.Collator(langue, REGLAGE);
    } catch {
      c = new Intl.Collator(undefined, REGLAGE);
    }
    collateurs.set(langue, c);
  }
  return c.compare;
}

/** L'article initial d'un titre français, ou `null`. Sert à DIRE qu'une forme à trier
 *  manque, là où quelqu'un vient de saisir le titre.
 *
 *  Il ne se retire pas tout seul : l'usage français ignore l'article initial — « La
 *  République » se range sous R —, mais l'anglais et l'allemand le gardent parfois, et
 *  une règle qui trancherait à notre place ferait le contraire de ce qu'on veut une fois
 *  sur deux. On signale donc, et l'utilisateur donne la forme.
 *
 *  Une seule copie : la règle vivait en clair dans la commande `citer` et allait s'en
 *  faire une seconde dans `classer`. Deux copies d'une règle divergent, toujours. */
export function articleInitial(titre: string): string | null {
  const m = /^(le|la|les|l['’]|un|une|des|the|der|die|das|il|lo|el)(\s|['’])/i.exec(titre.trim());
  return m ? m[1]! : null;
}

/** La phrase qui le dit, avec le nom de l'option qui le corrige. `null` quand il n'y a
 *  rien à signaler : l'appelant n'a donc pas à savoir quand se taire. */
export function avertirArticle(titre: string, option: string): string | null {
  if (!articleInitial(titre)) return null;
  return `« ${titre} » se rangera sous « ${titre.trim()[0]!.toUpperCase()} ».\n` +
    "  L'usage français ignore l'article initial. Pour le ranger autrement :\n" +
    `    ${option} "…"`;
}

/** Vrai si cette étiquette est utilisable telle quelle. Sert à le DIRE là où quelqu'un
 *  l'a saisie — une ligne de commande peut signaler la faute de frappe que le tri, lui,
 *  se contente d'ignorer. */
export function etiquetteUtilisable(langue: string): boolean {
  try { new Intl.Collator(langue, REGLAGE); return true; } catch { return false; }
}

/** Trie une liste selon l'orthographe d'une langue. */
export function trier<T>(items: readonly T[], langue: string, cle: (item: T) => string): T[] {
  const c = comparateur(langue);
  return [...items].sort((a, b) => c(cle(a), cle(b)));
}

/** L'avis à donner quand quelqu'un a TAPÉ une étiquette que `Intl` ne reconnaît pas.
 *
 *  Le tri, lui, retombe sans rien dire, et c'est le bon choix pour un affichage. Mais
 *  celui qui vient d'écrire « --langue français » a fait une faute de frappe, pas un
 *  choix : la lui signaler là où il peut la corriger coûte une ligne, et la taire le
 *  laisserait croire que son tri est celui qu'il demandait. */
export function avertirEtiquette(langue: string): string | null {
  return etiquetteUtilisable(langue) ? null
    : `« ${langue} » n'est pas une étiquette de langue : le tri se fait dans l'ordre par ` +
      "défaut.\nCe sont les codes de BCP 47 qu'on attend — fr, en, grc, sv, fr-FR.";
}
