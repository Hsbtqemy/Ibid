// MEM-1 — lire et écrire le paramétrage de FSRS.
//
// « Le paramétrage de FSRS est lisible et modifiable sans toucher au code. » Ce module
// est la moitié qui lit ; `reviser.ts` est celle qui l'expose en ligne de commande.
//
// LE POINT QUI COMPTE : un réglage illisible est REFUSÉ, jamais ignoré. C'est la famille
// de défaut qui a mordu le plus souvent dans ce dépôt — un profil dont une clé était mal
// tapée s'appliquait à moitié, et le rendu sortait sans une seule espace fine pendant que
// le fichier déclarait la règle de l'Imprimerie nationale. Ici, un paramètre hors bornes
// ferait exactement pareil : des intervalles plausibles et faux. Retomber en silence sur
// les valeurs d'origine serait le pire des deux mondes, parce que la carte continuerait
// de se programmer, simplement pas comme on l'a demandé.
//
// NULL veut dire « ce que le code propose », et non « zéro ». Un réglage qui ne fixe que
// la rétention visée laisse les vingt-et-un paramètres à leur valeur d'origine.

import type { DatabaseSync } from "node:sqlite";
import { REGLAGE_DEFAUT, verifierReglage, ReglageInvalide, type Reglage } from "./fsrs.ts";

/** Ce qu'on peut fixer. Tout est facultatif : ce qui n'est pas fixé suit le code. */
export type Consigne = {
  parametres?: readonly number[];
  retention?: number;
  paliers?: readonly number[];
  paliersReapprentissage?: readonly number[];
  intervalleMax?: number;
};

export class ReglageIllisible extends Error {}

const listeDeNombres = (brut: unknown, quoi: string): number[] => {
  let v: unknown;
  try { v = JSON.parse(String(brut)); }
  catch { throw new ReglageIllisible(`${quoi} : JSON illisible dans la base`); }
  if (!Array.isArray(v) || v.some((x) => typeof x !== "number" || !Number.isFinite(x)))
    throw new ReglageIllisible(`${quoi} : attendu une liste de nombres, reçu ${String(brut)}`);
  return v as number[];
};

/** Le réglage effectif de cette base. Les valeurs du code, recouvertes par ce que la base
 *  fixe. Vérifié avant d'être rendu : un réglage qui ne passe pas les bornes remonte ici
 *  et non trois écrans plus loin, sous la forme d'une échéance étrange. */
export function reglage(db: DatabaseSync): Reglage {
  const l = db.prepare(`SELECT parameters, desired_retention, learning_steps,
                               relearning_steps, maximum_interval
                          FROM memo_setting WHERE id = 'unique'`)
    .get() as Record<string, unknown> | undefined;
  if (!l) return REGLAGE_DEFAUT;

  const r: Reglage = {
    parametres: l.parameters === null ? REGLAGE_DEFAUT.parametres
      : listeDeNombres(l.parameters, "parameters"),
    retention: l.desired_retention === null ? REGLAGE_DEFAUT.retention
      : Number(l.desired_retention),
    paliers: l.learning_steps === null ? REGLAGE_DEFAUT.paliers
      : listeDeNombres(l.learning_steps, "learning_steps"),
    paliersReapprentissage: l.relearning_steps === null ? REGLAGE_DEFAUT.paliersReapprentissage
      : listeDeNombres(l.relearning_steps, "relearning_steps"),
    intervalleMax: l.maximum_interval === null ? REGLAGE_DEFAUT.intervalleMax
      : Number(l.maximum_interval),
  };
  try { verifierReglage(r); }
  catch (e) {
    if (!(e instanceof ReglageInvalide)) throw e;
    throw new ReglageIllisible(
      `le réglage de cette base ne tient pas debout :\n${e.message}\n` +
      "Le remettre d'aplomb : reviser --reglage-defaut, ou reviser --retention 0.9");
  }
  for (const [nom, v] of [["paliers", r.paliers],
                          ["paliersReapprentissage", r.paliersReapprentissage]] as const)
    if (v.some((m) => !(m > 0)))
      throw new ReglageIllisible(`${nom} : un palier se compte en minutes, et vaut plus de zéro`);
  return r;
}

/** Fixe ce qu'on lui donne, laisse le reste. Vérifie AVANT d'écrire : une base ne doit
 *  jamais contenir un réglage qu'elle refusera de relire. */
export function fixer(db: DatabaseSync, c: Consigne): Reglage {
  const avant = reglageSansControle(db);
  const apres: Reglage = {
    parametres: c.parametres ?? avant.parametres,
    retention: c.retention ?? avant.retention,
    paliers: c.paliers ?? avant.paliers,
    paliersReapprentissage: c.paliersReapprentissage ?? avant.paliersReapprentissage,
    intervalleMax: c.intervalleMax ?? avant.intervalleMax,
  };
  verifierReglage(apres);
  db.prepare(`INSERT INTO memo_setting
                (id, parameters, desired_retention, learning_steps, relearning_steps,
                 maximum_interval)
              VALUES ('unique', ?, ?, ?, ?, ?)
              ON CONFLICT (id) DO UPDATE SET
                parameters = excluded.parameters,
                desired_retention = excluded.desired_retention,
                learning_steps = excluded.learning_steps,
                relearning_steps = excluded.relearning_steps,
                maximum_interval = excluded.maximum_interval,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
    .run(JSON.stringify(apres.parametres), apres.retention, JSON.stringify(apres.paliers),
         JSON.stringify(apres.paliersReapprentissage), apres.intervalleMax);
  return apres;
}

/** Revient à ce que le code propose. La ligne part : une base sans réglage n'est pas une
 *  base réglée aux valeurs d'origine, c'est une base qui n'a rien à dire là-dessus, et
 *  elle suivra le code le jour où celui-ci changera de version de FSRS. */
export function oublierReglage(db: DatabaseSync): boolean {
  return Number(db.prepare("DELETE FROM memo_setting WHERE id = 'unique'").run().changes) > 0;
}

/** Vrai si la base fixe quelque chose, faux si elle suit le code. */
export const regleeALaMain = (db: DatabaseSync): boolean =>
  Number((db.prepare("SELECT count(*) AS n FROM memo_setting").get() as { n: number }).n) > 0;

// `fixer` doit pouvoir partir d'un réglage même si celui de la base est cassé — sinon on
// ne pourrait plus le réparer par la commande, ce qui est exactement le moment où l'on
// en a besoin.
function reglageSansControle(db: DatabaseSync): Reglage {
  try { return reglage(db); } catch { return REGLAGE_DEFAUT; }
}
