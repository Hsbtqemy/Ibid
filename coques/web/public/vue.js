// IHM-1 — ce que l'écran DIT, et rien de ce qu'il décide.
//
// Des fonctions pures, sans DOM, pour une raison précise : « ce qui ne vit qu'à l'écran
// n'est couvert par rien ». Tout ce qui se formule ici est éprouvé par la suite d'essais,
// sans navigateur.
//
// Ce qu'on ne trouvera PAS ici, et volontairement : le sens d'écriture d'une langue, le
// seuil de bloc, la façon dont un locator s'annonce. Ce sont des règles du domaine, elles
// vivent dans le noyau, et la couture les transporte. Les réécrire ici en ferait deux
// exemplaires — la faute qu'on a réparée six fois cette semaine.
//
// En JavaScript et non en TypeScript : un navigateur ne charge pas de `.ts`, et le dépôt
// ne compile pas. Le contrôle de types ne couvre donc pas ce fichier, ce qui est une
// raison de plus pour qu'il ne contienne que des phrases.

/** L'ordinal français, au féminin — on compte des citations.
 *
 *  « 1re » et non « 1e » : c'est la seule irrégularité, et elle se voit tout de suite
 *  dans une interface qui prétend soigner la typographie. */
const ordinal = (n) => (n === 1 ? "1re" : `${n}e`);

/** Ce qu'on annonce d'une liste de résultats.
 *
 *  L'invariant 7 est une affaire d'écran autant que de requête : montrer vingt lignes
 *  sans dire qu'il y en a trois cents, c'est l'écran qui ment alors que la requête disait
 *  vrai. Le total s'affiche donc TOUJOURS, et une page bornée le dit. */
export function phraseDuCompte(reponse, depuis = 0) {
  const { total, trouvailles, tronquee } = reponse;
  if (total === 0) return "Aucune citation.";
  const combien = `${total} citation${total > 1 ? "s" : ""}`;
  if (!trouvailles.length)
    // Un total sans lignes : on a dépassé la fin. Le taire laisserait croire à une base
    // vide alors qu'elle ne l'est pas.
    return `${combien} — aucune au-delà de la ${ordinal(depuis)}.`;
  if (!tronquee && depuis === 0) return `${combien}.`;
  const fin = depuis + trouvailles.length;
  return `${combien} — celles-ci vont de la ${ordinal(depuis + 1)} à la ${ordinal(fin)}.`;
}

/** Y a-t-il une suite à montrer, et à partir d'où ? */
export function suivante(reponse, depuis = 0) {
  return reponse.tronquee ? depuis + reponse.trouvailles.length : null;
}

/** La ligne de marge d'un résultat : d'où il vient, et où il se trouve.
 *
 *  `annonce` est ce que le noyau a déjà décidé du locator — « p. 76 », « empl. 1234 »,
 *  « EPUB … ». On ne le recompose pas ici : écrire « p. » devant n'importe quoi ferait
 *  sortir une position EPUB en fausse page. */
export function margeDe(t) {
  return [
    t.source ?? "source non identifiée",
    t.adresse,
    t.annonce,
    // Le dire plutôt que le taire : la citation est là dans deux langues, et une seule
    // ligne pourrait faire croire qu'on a perdu l'autre.
    t.versions > 1 ? `${t.versions} versions répondent` : null,
  ].filter(Boolean).join(" · ");
}

/** Ce qu'on met dans le presse-papier, sous ses deux formes.
 *
 *  Les deux à la fois, et c'est la promesse de REN-1 : le HTML pour que Word et
 *  LibreOffice gardent les italiques et les insécables, le texte brut pour tout le reste.
 *  Fournir l'un sans l'autre ferait coller du balisage dans un éditeur de texte. */
export function presseCitation(rendu) {
  return {
    "text/html": rendu.html,
    "text/plain": rendu.plat,
  };
}

/** L'état de la base, en une phrase — et l'alerte quand il y en a une.
 *
 *  Une clé périmée exclut une citation de TOUTE recherche par le texte. Ce n'est pas une
 *  statistique : tant que ce nombre n'est pas nul, aucune liste de cette base n'est
 *  entière, et l'écran doit le porter aussi visiblement que la console le ferait. */
export function phraseDeLEtat(etat) {
  return `${etat.concepts} tag(s), ${etat.collections} collection(s)`;
}

export function alerteDIndex(etat) {
  if (!etat.perimees) return null;
  return `${etat.perimees} citation(s) ont une clé périmée et n'apparaissent dans AUCUN ` +
    "résultat de recherche par le texte. Les listes ci-dessous sont donc incomplètes.\n" +
    "Les recalculer : npm run indexer";
}
