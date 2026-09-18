// Un dossier de travail jetable, et son ménage.
//
// Pas un `.test.ts` : `npm test` ne ramasse que ceux-là, ce fichier n'est qu'une aide.
//
// Il existe pour une raison précise, apprise sous Windows : là-bas, un fichier OUVERT
// ne se supprime pas. Trois fichiers d'essai ouvraient une base dans un fichier sans
// jamais la refermer ; le ménage de fin de processus levait alors une exception, le
// processus sortait en code non nul, et `node --test` déclarait le fichier en échec
// alors que toutes ses cases étaient vertes. Un échec sans case en échec — le genre de
// message qui fait chercher pendant une heure au mauvais endroit.
//
// Deux conséquences, et il faut les deux : une base s'ouvre dans un `after`, et le
// ménage qui échoue se plaint sans faire échouer la suite. Un dossier temporaire
// survivant n'est pas un défaut du code éprouvé ; le taire complètement le serait.

import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

export function dossierTemporaire(prefixe: string): string {
  const d = mkdtempSync(join(tmpdir(), prefixe));
  process.on("exit", () => {
    try {
      rmSync(d, { recursive: true, force: true });
    } catch (e) {
      console.error(`ménage impossible : ${d} — ${(e as Error).message}`);
    }
  });
  return d;
}
