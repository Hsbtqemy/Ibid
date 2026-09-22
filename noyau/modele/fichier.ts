// MOD-1 — écrire un fichier sans détruire ce qu'on ne visait pas.
//
// Deux commandes du noyau écrivent un fichier que l'utilisateur nomme : `sauvegarder
// --vers`, et `rendre --docx`. Toutes deux écrasaient la cible sans la regarder, et
// toutes deux pouvaient donc remplacer la base elle-même — `--vers ibid.db` l'a fait
// pour de bon pendant l'essai : trois cent soixante ko de SQLite devenus treize ko de
// JSON, et SQLite qui répond ensuite « file is not a database ».
//
// Le geste est ici plutôt que dans chacune des deux lignes de commande, pour la raison
// qui revient à chaque passe : une coque, un script, un appelant qu'on n'a pas écrit en
// hériteraient sinon sans rien y pouvoir. Et parce qu'un troisième site d'écriture
// viendra.

import { openSync, readSync, closeSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { Refusable } from "../refus.ts";

export class CibleEstUneBase extends Refusable {}

// Les seize premiers octets de tout fichier SQLite. La signature plutôt que l'extension :
// on refuse TOUTE base, y compris celle d'à côté, qui n'est pas moins précieuse que celle
// qu'on est en train de lire — et l'utilisateur nomme ses fichiers comme il veut.
const SIGNATURE = Buffer.from("SQLite format 3\u0000", "latin1");

export function estUneBase(chemin: string): boolean {
  let fd: number;
  try { fd = openSync(chemin, "r"); } catch { return false; } // absent : rien à écraser
  try {
    const tete = Buffer.alloc(SIGNATURE.length);
    return readSync(fd, tete, 0, tete.length, 0) === tete.length && tete.equals(SIGNATURE);
  } finally { closeSync(fd); }
}

/** Écrit un fichier, en refusant d'écraser une base et sans jamais laisser d'état
 *  intermédiaire.
 *
 *  ─── Ce qui est refusé, et ce qui ne l'est pas ───────────────────────────────
 *
 *  Une base, toujours. Un fichier existant quelconque, non : écrire deux fois au même
 *  nom est le geste normal — on rend, on relit, on rend de nouveau. Refuser l'écrasement
 *  en général rendrait la commande inutilisable pour se protéger d'une frappe, alors
 *  qu'une base n'est JAMAIS une cible légitime pour ni l'un ni l'autre de ces deux
 *  outils.
 *
 *  ─── Écrire à côté, puis renommer ────────────────────────────────────────────
 *
 *  L'écriture directe remplace l'ancien fichier avant d'avoir produit le nouveau :
 *  disque plein, machine éteinte, et il ne reste ni l'un ni l'autre. Le renommage ne
 *  laisse jamais voir d'état intermédiaire, et l'ancien tient jusqu'à la dernière
 *  seconde. */
export function ecrireFichier(
  chemin: string, contenu: string | Uint8Array, base?: string,
): void {
  if (base && resolve(chemin) === resolve(base))
    throw new CibleEstUneBase(
      `${chemin} est la base qu'on est en train de lire : écrire dessus l'effacerait.`);
  if (estUneBase(chemin))
    throw new CibleEstUneBase(
      `${chemin} est une base SQLite : l'écraser détruirait ce qu'elle contient.`);

  const provisoire = `${chemin}.part`;
  writeFileSync(provisoire, contenu);
  renameSync(provisoire, chemin);
}
