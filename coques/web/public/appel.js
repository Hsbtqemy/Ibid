// IHM-1 — parler à la couture, en un seul endroit.
//
// Trois écrans, et la même demande à faire : prendre le jeton, l'effacer de la barre
// d'adresse, poser l'en-tête, lire un refus nommé plutôt qu'un code. Elle était écrite
// trois fois, et les trois copies avaient DÉJÀ divergé — `app.js` posait un en-tête vide
// quand le jeton venait du cookie, `reviser.js` ne le posait plus, et la note qui explique
// pourquoi ne vivait que dans le second.
//
// C'est la faute que ce dépôt a réparée six fois cette semaine, et elle était en train de
// se reformer pendant qu'on l'écrivait. D'où ce module, qui ne fait rien d'autre.

/** Le jeton, pris une fois puis effacé de la barre d'adresse.
 *
 *  L'effacer évite qu'il parte dans un signet ou une copie d'écran. Le cookie le porte
 *  ensuite, ce qui est nécessaire : une page ouverte par un lien n'a plus le jeton dans
 *  son adresse.
 *
 *  SEUL le jeton s'efface, et c'est une correction que le premier lien entre deux écrans
 *  a rendue nécessaire : effacer toute la requête emportait aussi les paramètres qui
 *  disent quoi faire de la page — « chercher ceci » arrivait sur un écran vide, et le
 *  lien avait l'air cassé alors qu'il était juste. */
const arrivee = new URL(location.href);
const jeton = arrivee.searchParams.get("jeton") ?? "";
arrivee.searchParams.delete("jeton");
history.replaceState(null, "", arrivee.pathname + arrivee.search);

/** Ce que l'adresse demandait, le jeton mis à part. */
export const demande = (nom) => arrivee.searchParams.get(nom) ?? "";

/**
 * Un appel à la couture. `corps` absent = GET ; présent = POST, en JSON.
 *
 * L'en-tête n'est PAS posé quand le jeton est vide, et c'est le défaut trouvé en
 * conduisant l'écran dans un vrai navigateur : un en-tête vide DIT quelque chose —
 * « voici mon jeton, il est vide » — là où son absence laisse le service regarder le
 * cookie. La page était refusée alors qu'elle avait le droit d'entrer.
 */
export async function appeler(chemin, parametres = {}, corps) {
  const url = new URL(chemin, location.origin);
  for (const [cle, valeur] of Object.entries(parametres))
    for (const v of [valeur].flat()) if (v) url.searchParams.append(cle, v);
  const r = await fetch(url, {
    method: corps === undefined ? "GET" : "POST",
    headers: {
      ...(jeton ? { "Ibid-Jeton": jeton } : {}),
      ...(corps === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
  });
  const rendu = await r.json();
  // Un refus du noyau est destiné à être lu : il passe tel quel. Un code HTTP nu ne
  // renseigne personne.
  if (!r.ok) throw new Error(rendu.erreur ?? `erreur ${r.status}`);
  return rendu;
}
