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
import type { DatabaseSync } from "node:sqlite";
import { ouvrir } from "../noyau/modele/migrer.ts";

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

// ─── une base d'essai qui se plaint d'être restée ouverte ────────────────────
//
// Le ménage ci-dessus ne détecte l'oubli que sous Windows, où un fichier ouvert ne se
// supprime pas. Sous Linux et macOS, `rmSync` réussit sur une base grande ouverte : le
// même essai passe ici et tombe là-bas, et on l'apprend de la CI plutôt que de chez soi.
//
// Un compte suffit à rendre la faute visible partout. Une base ouverte par cette
// fonction s'enregistre ; sa fermeture la retire ; ce qui reste à la sortie du processus
// est une base qu'un essai a laissée derrière lui, et le fichier d'essai échoue.
//
// L'échec porte sur le FICHIER et non sur la case : à la sortie, node:test a déjà rendu
// son compte. C'est suffisant — ce qu'on veut est que ça se voie, et le message nomme la
// base.
const ouvertes = new Map<string, string>();
let comptePose = false;

function poserLeCompte(): void {
  if (comptePose) return;
  comptePose = true;
  process.on("exit", () => {
    if (ouvertes.size === 0) return;
    process.exitCode = 1;
    console.error(
      `\n${ouvertes.size} base(s) d'essai sont restées ouvertes :\n` +
      [...ouvertes.values()].map((c) => `  ${c}`).join("\n") +
      "\nLes fermer dans un `after` : sous Windows, un fichier ouvert ne se supprime pas,\n" +
      "et le ménage de fin de processus fait alors échouer le fichier d'essai entier.");
  });
}

/** Une base de fichier, qui se plaint si l'essai oublie de la fermer.
 *
 *  À employer partout où un essai ouvre une base DANS UN FICHIER. Une base en mémoire
 *  n'a rien à fermer pour le ménage, et n'a donc pas besoin de passer par ici. */
export function baseDEssai(chemin: string): DatabaseSync {
  poserLeCompte();
  const db = ouvrir(chemin);
  ouvertes.set(chemin, chemin);
  const fermer = db.close.bind(db);
  db.close = () => { ouvertes.delete(chemin); fermer(); };
  return db;
}
