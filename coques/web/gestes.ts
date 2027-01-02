// IHM-3 — ce que le noyau conseille en commandes, dit en gestes d'écran.
//
// Le noyau parle à qui tient un terminal : ses refus finissent par « npm run … », et c'est
// là qu'il a raison de les finir ainsi. À l'écran, et plus encore dans l'appli, cette ligne
// n'ouvre sur rien. On ne réécrit pas les messages du noyau : on remplace, ici et en un
// seul endroit, la commande par le geste qui fait la même chose — ou l'on retire la ligne
// quand l'écran montre déjà ce qu'elle proposait d'aller lister.

const GESTES: Record<string, string> = {
  importer: "« + Ajouter », « Importer »",
  corriger: "« Modifier… », sur la fiche de la citation",
  indexer: "écran Réglages, « Recherche »",
  sauvegarder: "écran Réglages, « Sauvegarde »",
  supprimer: "« Modifier… », sur la fiche de la citation",
  reviser: "« Apprendre », sur la fiche de la citation",
};

/** Une ligne qui porte une commande, devenue un geste ; `null` quand il n'y en a pas. */
function ligneEnGeste(ligne: string): string | null {
  const m = /`?npm run ([a-z]+)/.exec(ligne);
  if (!m) return ligne;
  const geste = GESTES[m[1]!];
  const avant = ligne.slice(0, m.index);
  if (geste) return avant + geste;
  // « Aucun style X. Les lister : npm run styles » : la première phrase est le refus.
  const fin = avant.lastIndexOf(". ");
  return fin < 0 ? null : avant.slice(0, fin + 1);
}

export function messageSansTerminal(message: string): string {
  if (!message.includes("npm run")) return message;
  const lignes = message.split("\n").map(ligneEnGeste).filter((l): l is string => l !== null);
  // Deux commandes voisines — relire, accepter — mènent au même geste : une fois suffit.
  const vus = new Set<string>();
  return lignes.filter((l) => {
    const geste = Object.values(GESTES).find((g) => l.endsWith(g));
    if (!geste) return true;
    if (vus.has(geste)) return false;
    vus.add(geste);
    return true;
  }).join("\n").trim();
}

/** Les champs où le noyau PARLE. Une liste, et non « toutes les chaînes » : une citation
 *  qui contiendrait « npm run » est un texte, et un texte ne se touche pas (invariant 1). */
const PAROLES = new Set(["erreur", "message", "raison", "pourquoi", "avis"]);

export function sansTerminal(corps: unknown, nom = ""): unknown {
  if (typeof corps === "string") return PAROLES.has(nom) ? messageSansTerminal(corps) : corps;
  if (Array.isArray(corps)) return corps.map((x) => sansTerminal(x, nom));
  if (corps && typeof corps === "object" && Object.getPrototypeOf(corps) === Object.prototype)
    return Object.fromEntries(Object.entries(corps).map(([k, v]) => [k, sansTerminal(v, k)]));
  return corps;
}
