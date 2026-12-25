// MEM-1 — poser des cartes : par lot pour ce qui se déduit, un geste pour ce qui se décide.
//
// L'ARBITRAGE, tranché le 19 septembre 2026 : les deux, et c'est le mode qui décide
// lequel. Quatre modes se déduisent entièrement de la citation — si elle a une source, on
// peut demander sa source ; si un usage formule un thème, on peut demander le thème. Rien
// à choisir, donc rien à confirmer, donc le lot. Le texte à trous, lui, demande qu'on
// désigne des mots, et l'arbitrage sur le masque a déjà dit qu'on ne confirme pas deux
// mille masques à la chaîne : il se pose un par un.
//
// La confrontation de versions non plus ne se pose pas par lot, pour une autre raison :
// un passage qui porte trois versions donne trois couples, et rien ne dit lequel on veut
// réviser. Un lot qui choisirait à notre place poserait des cartes qu'il faudrait défaire.
//
// Comme `importer` et `supprimer`, un lot ANNONCE avant d'écrire. Ce n'est pas une
// politesse : poser deux mille cartes qu'on n'avait pas prévues se défait mal, et rien
// n'apprend mieux ce qu'un lot recouvre que de le voir compté d'abord.

import type { DatabaseSync } from "node:sqlite";
import { creerSource, creerClaim, type Mode } from "./cartes.ts";
import { modesPossibles } from "./seance.ts";
import { collection } from "../modele/collections.ts";
import { Refusable } from "../refus.ts";

/** Les modes qui se déduisent, donc qui se posent par lot. */
export const PAR_LOT: readonly Mode[] = ["quote_to_source", "source_to_quote", "claim_to_quote"];

export class LotImpossible extends Refusable {}

export type Lot = {
  mode: Mode;
  /** Ce qui recevra une carte. */
  aPoser: string[];
  /** Ce qui en a déjà une : ni une erreur, ni un effet. */
  deja: number;
  /** Ce à quoi le mode ne s'applique pas — une citation sans source, un usage sans thème. */
  horsSujet: number;
  ecrit: boolean;
};

/** Les versions qu'une collection cite : celles que ses usages nomment, et à défaut le
 *  texte de base du passage. C'est la règle du rendu et celle de la présentation ; une
 *  troisième règle ici ferait poser des cartes sur des textes que la collection ne cite
 *  pas. */
export function versionsCitees(db: DatabaseSync, collectionId: string): string[] {
  collection(db, collectionId);
  const vues = new Set<string>();
  for (const l of db.prepare(
    `SELECT u.id, u.passage_id FROM passage_use u WHERE u.collection_id = ?
      ORDER BY u.created_at, u.id`).all(collectionId)) {
    const u = l as { id: string; passage_id: string };
    const nommees = db.prepare(
      "SELECT version_id FROM passage_use_version WHERE use_id = ? ORDER BY rank")
      .all(u.id).map((x) => String((x as { version_id: unknown }).version_id));
    const ids = nommees.length ? nommees : db.prepare(
      `SELECT id FROM text_version WHERE passage_id = ?
        ORDER BY is_base DESC, created_at LIMIT 1`)
      .all(u.passage_id).map((x) => String((x as { id: unknown }).id));
    for (const v of ids) vues.add(v);
  }
  return [...vues];
}

/** Les usages d'une collection qui formulent un thème. */
const usagesAvecTheme = (db: DatabaseSync, collectionId: string): string[] => {
  collection(db, collectionId);
  return db.prepare(
    `SELECT id FROM passage_use WHERE collection_id = ?
       AND claim IS NOT NULL AND trim(claim) <> '' ORDER BY created_at, id`)
    .all(collectionId).map((l) => String((l as { id: unknown }).id));
};

/** Ce qu'un lot poserait, ou ce qu'il a posé. Sans `ecrire`, rien n'est touché. */
export function parLot(db: DatabaseSync, mode: Mode, collectionId: string,
                       options: { ecrire?: boolean; maintenant?: Date } = {}): Lot {
  if (!PAR_LOT.includes(mode))
    throw new LotImpossible(
      mode === "cloze"
        ? "un texte à trous ne se pose pas par lot : son masque se confirme un par un"
        : "une confrontation ne se pose pas par lot : un passage à trois versions donne\n" +
          "trois couples, et rien ne dit lequel on veut réviser");

  const maintenant = options.maintenant ?? new Date();
  const aPoser: string[] = [];
  let deja = 0, horsSujet = 0;

  if (mode === "claim_to_quote") {
    for (const u of usagesAvecTheme(db, collectionId)) {
      const pris = db.prepare("SELECT count(*) AS n FROM card_claim WHERE use_id = ?")
        .get(u) as { n: number };
      if (Number(pris.n)) { deja++; continue; }
      aPoser.push(u);
    }
  } else {
    for (const v of versionsCitees(db, collectionId)) {
      // La même règle que la présentation, et au même endroit : un mode qui ne
      // s'applique pas n'est jamais proposé, donc jamais posé.
      if (!modesPossibles(db, v).includes(mode)) { horsSujet++; continue; }
      const pris = db.prepare(
        "SELECT count(*) AS n FROM card_source WHERE version_id = ? AND mode = ?")
        .get(v, mode) as { n: number };
      if (Number(pris.n)) { deja++; continue; }
      aPoser.push(v);
    }
  }

  // Un lot n'est pas UNE transaction, et ne peut pas l'être : chaque création en ouvre
  // déjà une, et SQLite n'imbrique pas les `BEGIN`. Le prix est réel — un lot interrompu
  // laisse ce qu'il avait posé — mais il est borné par l'idempotence : relancer reprend
  // exactement ce qui manque, et le dit dans son compte.
  if (options.ecrire)
    for (const cible of aPoser)
      if (mode === "claim_to_quote") creerClaim(db, cible, maintenant);
      else creerSource(db, cible, mode as "quote_to_source" | "source_to_quote", maintenant);

  return { mode, aPoser, deja, horsSujet, ecrit: Boolean(options.ecrire) };
}

// ─── la proposition de masque ────────────────────────────────────────────────

/** Un mot, et où il commence, en POINTS DE CODE — comme les bornes d'un masque.
 *
 *  `\p{L}\p{M}\p{N}` et l'apostrophe : les marques sont indispensables pour le grec
 *  polytonique et l'hébreu ponctué, où l'esprit et l'accent sont des caractères à part
 *  entière et où les oublier couperait les mots en deux. */
const MOT = /[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu;

export type Trou = { debut: number; fin: number };

/** Les mots d'un texte, chacun avec ses bornes en points de code : ce qu'un écran offre à
 *  masquer. La coupe vit ici, pour que le mot qu'on clique soit celui qu'on aurait proposé. */
export function motsDe(texte: string): Trou[] {
  // `matchAll` rend des index en unités UTF-16 ; on les ramène en points de code, parce
  // que c'est dans cette unité que les masques sont posés et vérifiés.
  const enPoints = new Map<number, number>();
  let p = 0;
  for (let i = 0; i < texte.length; ) {
    enPoints.set(i, p);
    i += (texte.codePointAt(i)! > 0xFFFF ? 2 : 1);
    p++;
  }
  return [...texte.matchAll(MOT)].map((m) => {
    const debut = enPoints.get(m.index)!;
    return { debut, fin: debut + [...m[0]].length };
  });
}

/** La règle de proposition, et ses limites, dites d'avance.
 *
 *  On propose les mots LONGS. Pas de dictionnaire, pas de liste de mots vides, et c'est
 *  un choix : une liste par langue serait à tenir pour le français, le latin, le grec,
 *  l'hébreu et l'allemand, elle vieillirait, et elle serait fausse pour un corpus
 *  particulier. La longueur, elle, marche partout où le domaine va — « le », « et »,
 *  « τὸ », « γὰρ », « καὶ », « in », « ad » sont courts, et les mots qui portent le sens
 *  sont longs. Ce n'est pas une loi, c'est une régularité, et c'est assez pour une
 *  PROPOSITION : elle se confirme toujours.
 *
 *  Un mot sur cinq au maximum, et jamais deux de suite : un texte troué plus qu'à ce
 *  point-là ne se restitue plus, il se devine. */
export function proposerMasque(texte: string, part = 0.2, minimum = 4): Trou[] {
  const mots = motsDe(texte).map((m) => ({ ...m, longueur: m.fin - m.debut }));

  const combien = Math.min(Math.max(1, Math.floor(mots.length * part)), mots.length);
  const retenus: typeof mots = [];
  // Les plus longs d'abord, à égalité les premiers — un ordre stable, donc une
  // proposition reproductible.
  for (const m of [...mots].sort((a, b) => b.longueur - a.longueur || a.debut - b.debut)) {
    if (retenus.length >= combien) break;
    if (m.longueur < minimum) break;
    // Jamais deux mots voisins : le texte doit rester lisible entre les trous.
    if (retenus.some((r) => voisins(mots, r, m))) continue;
    retenus.push(m);
  }
  return retenus.sort((a, b) => a.debut - b.debut).map(({ debut, fin }) => ({ debut, fin }));
}

const voisins = (mots: Array<{ debut: number }>, a: { debut: number }, b: { debut: number }) => {
  const i = mots.findIndex((m) => m.debut === a.debut);
  const j = mots.findIndex((m) => m.debut === b.debut);
  return Math.abs(i - j) <= 1;
};

/** Les bornes écrites à la main : « 23-27,40-45 ». Refusé plutôt qu'interprété — une
 *  borne de travers pose un masque de travers, et le masque de travers ne se voit pas. */
export function lireTrous(brut: string): Trou[] {
  const trous = brut.split(",").map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = /^(\d+)\s*-\s*(\d+)$/.exec(x);
    if (!m) throw new LotImpossible(
      `« ${x} » n'est pas un intervalle : les trous s'écrivent « 23-27 », en caractères,\n` +
      "le second exclu, et se séparent par des virgules");
    return { debut: Number(m[1]), fin: Number(m[2]) };
  });
  if (!trous.length) throw new LotImpossible("aucun trou : un masque sans trou n'est pas un masque");
  return trous;
}
