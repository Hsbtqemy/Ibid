// MEM-1 — ce qu'une citation peut faire apprendre, et le geste qui pose les cartes.
//
// `creation.ts` pose par lot sur un TRAVAIL, `cartes.ts` crée une carte à la fois. Entre
// les deux il manquait la question qu'un écran pose : « pour CETTE citation, qu'est-ce qui
// a un sens, et qu'est-ce qui existe déjà ? » Elle vit ici, dans le noyau, parce que la
// réponse est du domaine : une coque qui la recalculerait proposerait un jour une carte
// dont le verso est vide.
//
// Les arbitrages du 19 septembre tiennent. Le texte à trous se confirme un par un : le lot
// le refuse. La confrontation non plus ne se pose pas par lot. Et rien ne se SUPPRIME : une
// carte posée par erreur se met de côté, son historique avec elle.

import type { DatabaseSync } from "node:sqlite";
import {
  creerClaim, creerCloze, creerConfrontation, creerSource, refaireMasque, Introuvable,
  type Mode, type Trou,
} from "./cartes.ts";
import { LotImpossible, PAR_LOT } from "./creation.ts";
import { MODES, modesPossibles } from "./seance.ts";
import { versionsDe } from "../modele/versionner.ts";
import { usagesDe, collection } from "../modele/collections.ts";
import { commencer } from "../modele/transaction.ts";

export type CarteDe = { id: string; suspendue: "manual" | "mask_stale" | null; trous?: Trou[] };

export type Exercice = {
  /** Ce que l'écran renvoie pour le demander : le mode, et ce dont il pend s'il y a choix. */
  cle: string;
  mode: Mode;
  libelle: string;
  /** Le thème demandé, ou la version d'en face — null quand le mode dit tout. */
  usage?: { claim: string; travail: string | null };
  enFace?: { langue: string; role: string };
  /** Les cartes qui existent déjà : au plus une par exercice, sauf le texte à trous. */
  cartes: CarteDe[];
};

const lesCartes = (db: DatabaseSync, sql: string, ...args: string[]): CarteDe[] =>
  (db.prepare(`SELECT c.id, c.suspended_reason AS raison, ${sql} ORDER BY c.id`)
    .all(...args) as Array<{ id: string; raison: string | null; masque: string | null }>)
    .map((c) => ({
      id: String(c.id), suspendue: (c.raison ?? null) as CarteDe["suspendue"],
      ...(c.masque === null ? {} : { trous: JSON.parse(String(c.masque)) as Trou[] }),
    }));

const passageDe = (db: DatabaseSync, version: string): string => {
  const l = db.prepare("SELECT passage_id FROM text_version WHERE id = ?").get(version) as
    { passage_id?: string } | undefined;
  if (!l?.passage_id) throw new Introuvable(`aucune citation ne porte l'identifiant ${version}`);
  return l.passage_id;
};

/** Tout ce que cette version peut faire apprendre, dans l'ordre où le domaine nomme ses
 *  modes. Un mode qui ne s'applique pas n'y est pas. */
export function exercices(db: DatabaseSync, version: string): Exercice[] {
  const passage = passageDe(db, version);
  const possibles = modesPossibles(db, version);
  const sortie: Exercice[] = [];
  for (const mode of Object.keys(MODES) as Mode[]) {
    if (!possibles.includes(mode)) continue;
    const libelle = MODES[mode];
    switch (mode) {
      case "cloze":
        sortie.push({ cle: mode, mode, libelle, cartes: lesCartes(db,
          "l.mask AS masque FROM card c JOIN card_cloze l ON l.card_id = c.id WHERE l.version_id = ?", version) });
        break;
      case "quote_to_source":
      case "source_to_quote":
        sortie.push({ cle: mode, mode, libelle, cartes: lesCartes(db,
          "NULL AS masque FROM card c JOIN card_source l ON l.card_id = c.id WHERE l.version_id = ? AND l.mode = ?",
          version, mode) });
        break;
      case "claim_to_quote":
        for (const u of usagesDe(db, passage)) {
          if (!u.claim?.trim()) continue;
          sortie.push({ cle: `${mode}:${u.id}`, mode, libelle,
            usage: { claim: u.claim, travail: u.collection ? collection(db, u.collection).label : null },
            cartes: lesCartes(db,
              "NULL AS masque FROM card c JOIN card_claim l ON l.card_id = c.id WHERE l.use_id = ?", u.id) });
        }
        break;
      case "version_confrontation":
        for (const v of versionsDe(db, passage)) {
          if (v.id === version) continue;
          // Dans les deux sens : l'original contre la traduction, ou l'inverse, c'est le
          // même couple, et une seconde carte ne se poserait que par inadvertance.
          sortie.push({ cle: `${mode}:${v.id}`, mode, libelle, enFace: { langue: v.langue, role: v.role },
            cartes: lesCartes(db,
              `NULL AS masque FROM card c JOIN card_confrontation l ON l.card_id = c.id
                WHERE (l.version_a_id = ? AND l.version_b_id = ?) OR (l.version_a_id = ? AND l.version_b_id = ?)`,
              version, v.id, v.id, version) });
        }
        break;
    }
  }
  return sortie;
}

const memeMasque = (a: readonly Trou[], b: readonly Trou[]) =>
  a.length === b.length && a.every((t, i) => t.debut === b[i]!.debut && t.fin === b[i]!.fin);

export type Pose = { creees: string[]; deja: number; refaites: number };

/** Pose les exercices demandés, par leur clé. Tout ou rien, et idempotent : ce qui existe
 *  déjà se compte et ne se double pas. Un texte à trous dont le masque a péri est REFAIT
 *  plutôt que doublé : la carte garde son histoire. */
export function apprendre(
  db: DatabaseSync, version: string, cles: readonly string[],
  o: { trous?: readonly Trou[]; maintenant?: Date } = {},
): Pose {
  const maintenant = o.maintenant ?? new Date();
  const transaction = commencer(db);
  try {
    const possibles = exercices(db, version);
    const pose: Pose = { creees: [], deja: 0, refaites: 0 };
    for (const cle of new Set(cles)) {
      const e = possibles.find((x) => x.cle === cle);
      if (!e) throw new Introuvable(`cette citation ne se prête pas à l'exercice « ${cle} »`);
      const cible = cle.slice(e.mode.length + 1);
      if (e.mode === "cloze") {
        const trous = [...(o.trous ?? [])].sort((a, b) => a.debut - b.debut);
        const perimee = e.cartes.find((c) => c.suspendue === "mask_stale");
        if (perimee) { refaireMasque(db, perimee.id, trous); pose.refaites++; continue; }
        if (e.cartes.some((c) => memeMasque(c.trous ?? [], trous))) { pose.deja++; continue; }
        pose.creees.push(creerCloze(db, version, trous, maintenant));
        continue;
      }
      if (e.cartes.length) { pose.deja++; continue; }
      pose.creees.push(
        e.mode === "claim_to_quote" ? creerClaim(db, cible, maintenant)
        : e.mode === "version_confrontation" ? creerConfrontation(db, version, cible, maintenant)
        : creerSource(db, version, e.mode, maintenant));
    }
    transaction.valider();
    return pose;
  } catch (e) { transaction.annuler(); throw e; }
}

export type LotAppris = { aPoser: number; deja: number; horsSujet: number; ecrit: boolean };

/** Les mêmes gestes sur des citations cochées. Comme tout lot, il ANNONCE d'abord : sans
 *  `ecrire`, il compte et ne touche à rien. `horsSujet` compte les citations pour lesquelles
 *  AUCUN des modes demandés n'a de sens. */
export function apprendreLot(
  db: DatabaseSync, versions: readonly string[], modes: readonly Mode[],
  o: { ecrire?: boolean; maintenant?: Date } = {},
): LotAppris {
  const refuse = modes.find((m) => !PAR_LOT.includes(m));
  if (refuse) throw new LotImpossible(
    `l'exercice « ${MODES[refuse] ?? refuse} » ne se pose pas par lot : il se choisit citation par citation`);
  if (!modes.length) throw new LotImpossible("choisir au moins un exercice à poser");
  const lot: LotAppris = { aPoser: 0, deja: 0, horsSujet: 0, ecrit: Boolean(o.ecrire) };
  const transaction = commencer(db);
  try {
    for (const version of new Set(versions)) {
      const voulus = exercices(db, version).filter((e) => modes.includes(e.mode));
      if (!voulus.length) { lot.horsSujet++; continue; }
      const neufs = voulus.filter((e) => !e.cartes.length);
      lot.deja += voulus.length - neufs.length;
      lot.aPoser += neufs.length;
      if (o.ecrire) apprendre(db, version, neufs.map((e) => e.cle), o);
    }
    transaction.valider();
    return lot;
  } catch (e) { transaction.annuler(); throw e; }
}
