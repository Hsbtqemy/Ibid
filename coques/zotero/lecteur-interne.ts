// IHM-2 — lire la bibliothèque depuis l'intérieur de Zotero.
//
// Le client HTTP du noyau passe par l'API locale de Zotero, qu'il faut activer à la main
// dans les préférences, et dont la sortie a la forme de l'API web. Le greffon, lui, est
// DANS Zotero : il demande les items à Zotero directement, et leur donne la même forme
// que l'API. `item.toJSON()` rend déjà exactement le champ `data` d'une réponse de l'API —
// c'est l'objet que Zotero envoie lui-même au serveur quand il synchronise. L'import du
// noyau reçoit donc ce qu'il a toujours reçu, et n'a pas une ligne à changer.
//
// ─── Toujours tout relire ────────────────────────────────────────────────────
//
// Ce lecteur ne sait pas lire « ce qui a changé depuis ». Les compteurs de version locaux
// de Zotero 10 ne sont pas exposés aux greffons sous une forme documentée, et deviner un
// compteur est précisément la faute qui fait sauter des items en silence. Il relit donc
// tout, à chaque fois, et le dit — ce qui donne en prime la détection des notices
// disparues à chaque recueil. Une bibliothèque se lit en mémoire, sans réseau : c'est
// l'API web qui rendait la relecture chère, pas la relecture.

import type { LecteurZotero } from "../../noyau/zotero/lecteur.ts";
import type { Page } from "../../noyau/zotero/client.ts";
import type { Source } from "../../noyau/zotero/etat.ts";

/** La part d'un `Zotero.Item` dont on se sert. */
export type ItemZotero = {
  key: string;
  version: number;
  toJSON(): Record<string, unknown>;
  loadAllData?(): Promise<unknown>;
};

/** La part de l'objet global `Zotero` dont on se sert. Écrite à la main plutôt que tirée
 *  d'un paquet de types : quatre membres, et chacun nommé ici est un membre qu'on promet
 *  de vérifier à chaque version majeure de Zotero. */
export type ZoteroLu = {
  Libraries: {
    userLibraryID: number;
    get(id: number): { libraryVersion?: number } | false;
  };
  Items: {
    getAll(bibliotheque: number, seulementRacines?: boolean, corbeilleAussi?: boolean): Promise<ItemZotero[]>;
    getByLibraryAndKeyAsync(bibliotheque: number, cle: string): Promise<ItemZotero | false>;
  };
  Users: { getCurrentUserID(): number | string | false | null | undefined };
  Utilities: { Item: { itemToCSLJSON(item: ItemZotero): Record<string, unknown> } };
};

/** Taille des pages rendues à l'import. Celle de l'API, pour que l'import voie la même
 *  chose par les deux voies. */
const LOT = 100;

export class LecteurInterne implements LecteurZotero {
  #z: ZoteroLu;
  #compte: string;
  constructor(z: ZoteroLu, compte: string) { this.#z = z; this.#compte = compte; }

  async source(): Promise<Source> { return "interne"; }
  get inchangee(): boolean { return false; }

  async *items(_depuis?: number): AsyncGenerator<Page> {
    const z = this.#z;
    const id = z.Libraries.userLibraryID;
    const bib = z.Libraries.get(id);
    const version = (bib && typeof bib.libraryVersion === "number") ? bib.libraryVersion : 0;
    // La corbeille est EXCLUE, comme l'API l'exclut de `/items` : un livre mis à la
    // corbeille doit compter pour disparu, et ses citations rester orphelines plutôt
    // que continuer à pendre d'une notice que l'utilisateur a jetée.
    const tous = await z.Items.getAll(id, false, false);
    for (let i = 0; i < tous.length; i += LOT) {
      const lot = tous.slice(i, i + LOT);
      const items: unknown[] = [];
      for (const it of lot) {
        await it.loadAllData?.();
        items.push({ key: it.key, version: it.version, data: it.toJSON() });
      }
      yield { items, version, reprise: 0, integral: true };
    }
  }

  async item(cle: string): Promise<unknown> {
    const z = this.#z;
    const it = await z.Items.getByLibraryAndKeyAsync(z.Libraries.userLibraryID, cle);
    if (!it) throw new Error(`aucun item ${cle} dans cette bibliothèque`);
    await it.loadAllData?.();
    const csl = z.Utilities.Item.itemToCSLJSON(it);
    // L'`id` que l'API pose : l'URI de l'item, et non son numéro de ligne dans la base de
    // Zotero, qui ne veut rien dire hors de cette installation.
    csl.id = `http://zotero.org/users/${this.#compte}/items/${it.key}`;
    return {
      key: it.key, version: it.version, data: it.toJSON(),
      // Une chaîne qui contient un tableau : la forme exacte de l'API, que
      // `extraireCsl` attend et dont il dit pourquoi.
      csljson: JSON.stringify([csl]),
    };
  }
}

/** Le numéro de compte zotero.org, qui nomme la bibliothèque dans la base d'Ibid.
 *
 *  C'est le même nom que celui que les commandes emploient : une base remplie par le
 *  greffon se complète ensuite par `npm run importer -- --bibliotheque <même numéro>`
 *  sans doublon. `null` quand Zotero n'est relié à aucun compte — voir `Refus` dans le
 *  greffon, qui le dit. */
export function compteZotero(z: ZoteroLu): string | null {
  const id = z.Users.getCurrentUserID();
  if (id === false || id === null || id === undefined || id === "" || id === 0) return null;
  return String(id);
}
