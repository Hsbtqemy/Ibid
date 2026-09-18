// ZOT-1 — demander à Zotero la forme CSL-JSON d'une notice.
//
// Notre cache garde le schéma NATIF de Zotero : `itemType`, `publicationTitle`,
// `creators`. Un moteur CSL ne lit pas ça — il lit du CSL-JSON, où le même ouvrage
// s'écrit `type`, `container-title`, `author`. Les deux schémas ne se recouvrent pas :
// la conversion est une table de correspondances de plusieurs centaines de lignes, avec
// des cas par type d'item, et elle se périme à chaque version de Zotero.
//
// Zotero sait la faire, et c'est lui qui fait foi sur ses propres métadonnées —
// invariant 4. On la lui demande donc plutôt que de la refaire : c'est un paramètre de
// requête.
//
// Cette commande ne fait que REGARDER. Elle existe pour répondre à ce qu'aucun
// raisonnement ne tranche : que rend exactement cette API, sous quelle forme, et
// qu'est-ce qui, dans sa réponse, permet de la rattacher à l'item dont elle vient.

import type { ClientZotero } from "./client.ts";

/** La réponse brute, telle quelle. Aucune interprétation ici : c'est précisément ce
 *  qu'on cherche à établir.
 *
 *  Sans clé, la première notice venue suffit — et c'est le bon défaut : la question
 *  porte sur la FORME de la réponse, pas sur son contenu. Demander une clé obligeait à
 *  aller la chercher dans Zotero pour répondre à une question qui ne la concerne pas. */
export async function csljson(client: ClientZotero, cleItem?: string): Promise<unknown> {
  return cleItem
    ? client.brut(`items/${encodeURIComponent(cleItem)}`, { format: "csljson" })
    : client.brut("items", { format: "csljson", limit: "1" });
}

/** L'autre voie que l'API offre pour la même chose : au lieu de REMPLACER la réponse
 *  par du CSL-JSON, en JOINDRE une part à la réponse normale.
 *
 *  Elle a un avantage décisif si elle fonctionne : la réponse garde la clé de l'item à
 *  côté du CSL-JSON, donc le rattachement est donné au lieu d'être à deviner. Avec
 *  `format`, la réponse ne contient que du CSL-JSON, dont le champ `id` n'est pas
 *  nécessairement la clé Zotero. */
export async function csljsonJoint(client: ClientZotero, cleItem?: string): Promise<unknown> {
  return cleItem
    ? client.brut(`items/${encodeURIComponent(cleItem)}`, { include: "data,csljson" })
    // `items/top` et non `items` : sans clé, la première notice venue doit être une
    // NOTICE. Le premier essai est tombé sur une annotation, qui n'a pas de forme
    // bibliographique et rend donc un CSL-JSON vide — un « ça ne marche pas » qui
    // n'aurait rien voulu dire.
    : client.brut("items/top", { include: "data,csljson", limit: "1" });
}
