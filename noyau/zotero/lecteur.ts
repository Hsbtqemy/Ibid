// IHM-2 — ce que l'import demande à qui lit Zotero.
//
// Jusqu'au greffon, il n'y avait qu'un lecteur : le client HTTP, qui parle à l'API locale
// ou à l'API web. Le greffon en apporte un second, qui lit dans le processus même de
// Zotero, sans requête, sans clé, et sans que l'API locale ait besoin d'être activée.
//
// L'import ne doit pas savoir lequel des deux il tient. Ce type dit exactement ce qu'il
// emploie — quatre membres, pas un de plus —, et rien d'autre ne le contraint. Le client
// le satisfait sans le déclarer : c'est une forme, pas une filiation.

import type { Page } from "./client.ts";
import type { Source } from "./etat.ts";

export type LecteurZotero = {
  /** Par où passe la lecture. Elle désigne la partition du compteur de version : deux
   *  sources n'ont jamais le même compteur, et les mélanger fait sauter des items. */
  source(): Promise<Source>;
  /** Tous les items de la bibliothèque, page par page, ou ce qui a changé depuis
   *  `depuis` si le lecteur sait le faire. Celui qui ne sait pas relit tout, et le dit
   *  par `integral` sur chaque page. */
  items(depuis?: number): AsyncGenerator<Page>;
  /** Vrai quand la lecture a répondu « rien n'a bougé ». */
  readonly inchangee: boolean;
  /** Un item par sa clé, sous la forme de l'API : `{ key, version, data, csljson }`,
   *  où `csljson` est une CHAÎNE qui contient un tableau d'un élément. */
  item(cle: string): Promise<unknown>;
};
