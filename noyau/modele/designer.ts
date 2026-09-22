// Désigner une citation en ligne de commande.
//
// Toutes les commandes qui agissent sur UNE citation ont le même problème : l'humain
// la nomme par quelques mots, la base la connaît par un identifiant, et entre les deux
// il y a le cas où plusieurs répondent. Agir sur « la première qui répond » ferait le
// geste sur la mauvaise sans le dire.
//
// Deux garanties vivent ici plutôt que dans chaque commande :
//
//   · l'AMBIGUÏTÉ se refuse. Elle ne se tranche pas toute seule.
//   · l'index incomplet s'ANNONCE (invariant 7) : une liste de candidates donnée pour
//     entière alors que des clés de repli sont périmées est exactement ce que
//     l'invariant interdit.
//
// `corriger`, `supprimer` et `rendre` portent encore chacune leur copie de ce geste,
// écrite avant celle-ci ; elles la reprendront quand on y touchera, pas avant — une
// commande qui marche ne se réécrit pas pour la symétrie.

import { plainteRequeteMuette } from "../typo/regles.ts";
import type { DatabaseSync } from "node:sqlite";
import { retrouver, type Trouvee } from "./saisie.ts";
import { avertirIndex } from "./indexer.ts";
import { Refusable } from "../refus.ts";

export class Aucune extends Refusable {}
export class Ambigue extends Refusable {
  // Déclarée puis affectée, et non en propriété de paramètre : le type-stripping de
  // Node ne réécrit rien, il efface — et une propriété de paramètre est du code à
  // produire, pas un type à retirer.
  candidates: readonly Trouvee[];
  constructor(message: string, candidates: readonly Trouvee[]) {
    super(message);
    this.candidates = candidates;
  }
}

export type Designation = { version: string; passage: string; texte: string };

function passageDe(db: DatabaseSync, version: string): Designation {
  const l = db.prepare("SELECT passage_id, text_raw FROM text_version WHERE id = ?")
    .get(version) as { passage_id?: string; text_raw?: string } | undefined;
  if (!l?.passage_id) throw new Aucune(`aucune version ${version}`);
  return { version, passage: String(l.passage_id), texte: String(l.text_raw ?? "") };
}

/** La citation désignée, ou un refus qui dit pourquoi.
 *
 *  `avertir` reçoit l'alerte d'index quand il y en a une : c'est à l'appelant de
 *  l'afficher, parce que lui seul sait où il écrit. */
export function designer(
  db: DatabaseSync,
  o: { version?: string; trouve?: string },
  avertir?: (message: string) => void,
): Designation {
  if (o.version) return passageDe(db, o.version);
  if (!o.trouve) throw new Aucune("il faut --version ou --trouve");

  if (avertir) {
    const alerte = avertirIndex(db);
    if (alerte) avertir(alerte);
  }

  const candidates = retrouver(db, o.trouve);
  if (candidates.length === 0)
    throw new Aucune(plainteRequeteMuette(o.trouve) ?? `Rien pour « ${o.trouve} ».`);
  if (candidates.length > 1)
    throw new Ambigue(
      `${candidates.length} citations répondent à « ${o.trouve} ». Préciser --version :`,
      candidates);
  // Les deux refus ci-dessus laissent passer exactement une candidate.
  return passageDe(db, candidates[0]!.version);
}

/** Ce qu'une commande affiche quand la désignation a échoué. Une seule forme, pour que
 *  le refus se lise pareil partout. */
export function expliquer(e: unknown): string {
  if (e instanceof Ambigue)
    return [e.message, "", ...e.candidates.map((c) =>
      `  ${c.version}  ${c.texte.slice(0, 70)}${c.texte.length > 70 ? "…" : ""}`)].join("\n");
  if (e instanceof Aucune) return e.message;
  throw e;
}
