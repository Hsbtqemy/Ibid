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
import { Refusable } from "../refus.ts";

/** Ce qu'on peut fixer. Tout est facultatif : ce qui n'est pas fixé suit le code. */
export type Consigne = {
  parametres?: readonly number[];
  retention?: number;
  paliers?: readonly number[];
  paliersReapprentissage?: readonly number[];
  intervalleMax?: number;
};

export class ReglageIllisible extends Refusable {}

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
  return r;
}

/** Le résultat d'un `fixer` : ce que la base dira désormais, et ce qu'il a fallu jeter
 *  pour y arriver. */
export type Fixation = { reglage: Reglage; repare: Array<keyof Consigne> };

type Champ = {
  nom: keyof Consigne; colonne: string;
  lire: (brut: unknown) => unknown;
  ecrire: (v: unknown) => unknown;
};

const CHAMPS: readonly Champ[] = [
  { nom: "parametres", colonne: "parameters",
    lire: (b) => listeDeNombres(b, "parameters"), ecrire: (v) => JSON.stringify(v) },
  { nom: "retention", colonne: "desired_retention",
    lire: Number, ecrire: (v) => v },
  { nom: "paliers", colonne: "learning_steps",
    lire: (b) => listeDeNombres(b, "learning_steps"), ecrire: (v) => JSON.stringify(v) },
  { nom: "paliersReapprentissage", colonne: "relearning_steps",
    lire: (b) => listeDeNombres(b, "relearning_steps"), ecrire: (v) => JSON.stringify(v) },
  { nom: "intervalleMax", colonne: "maximum_interval",
    lire: Number, ecrire: (v) => v },
];

/** Fixe ce qu'on lui donne, laisse le reste, et répare ce qui l'empêche.
 *
 *  « Laisse le reste » veut dire : ce qui n'était pas fixé RESTE non fixé, donc NULL en
 *  base, donc « ce que le code propose ». La première version écrivait les cinq colonnes
 *  à chaque appel, et le prix ne se voyait pas : `--retention 0.85` gravait du même geste
 *  les vingt-et-un paramètres du jour dans la base. L'utilisateur croyait n'avoir touché
 *  qu'un réglage, et le jour où le code passerait à FSRS-7 il ne recevrait rien, sans que
 *  rien ne le lui dise. Le schéma disait déjà que NULL vaut « suis le code » ; encore
 *  fallait-il que quelque chose le laisse NULL.
 *
 *  La deuxième version préservait trop bien : une colonne illisible était CONSERVÉE, et
 *  `fixer` écrivait donc une ligne qu'il refuserait ensuite de relire — la base restait
 *  bloquée par le geste censé la débloquer, alors que ce geste est précisément celui que
 *  le message d'erreur recommande. D'où la réparation : une colonne que la base ne sait
 *  plus relire retourne à NULL, la fiche le dit, et ce que l'appelant DEMANDE, lui, est
 *  refusé plutôt que réparé — on ne corrige pas en silence ce qu'on vient de taper.
 *
 *  Chaque champ se vérifie posé sur les précédents, et non à part : les bornes de FSRS
 *  portent sur le jeu entier. */
export function fixer(db: DatabaseSync, c: Consigne): Fixation {
  const brut = db.prepare(`SELECT parameters, desired_retention, learning_steps,
                                  relearning_steps, maximum_interval
                             FROM memo_setting WHERE id = 'unique'`)
    .get() as Record<string, unknown> | undefined;

  const courant: Reglage = { ...REGLAGE_DEFAUT };
  const lignes: Record<string, unknown> = {};
  const repare: Array<keyof Consigne> = [];

  for (const champ of CHAMPS) {
    const demande = c[champ.nom];
    const garde = brut?.[champ.colonne];
    let valeur: unknown;
    if (demande !== undefined) valeur = demande;
    else if (garde === undefined || garde === null) { lignes[champ.colonne] = null; continue; }
    else {
      try { valeur = champ.lire(garde); }
      catch { lignes[champ.colonne] = null; repare.push(champ.nom); continue; }
    }
    try {
      verifierReglage({ ...courant, [champ.nom]: valeur } as Reglage);
    } catch (e) {
      // Ce que l'appelant demande est refusé ; ce que la base gardait est jeté.
      if (demande !== undefined) throw e;
      lignes[champ.colonne] = null;
      repare.push(champ.nom);
      continue;
    }
    (courant as Record<string, unknown>)[champ.nom] = valeur;
    lignes[champ.colonne] = champ.ecrire(valeur);
  }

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
    .run(lignes.parameters as never, lignes.desired_retention as never,
         lignes.learning_steps as never, lignes.relearning_steps as never,
         lignes.maximum_interval as never);
  return { reglage: courant, repare };
}

/** Ce que la base fixe explicitement, colonne par colonne. Le reste suit le code, et
 *  l'écran doit pouvoir le dire — « rétention 0,9 » n'a pas le même sens selon qu'elle
 *  est choisie ou héritée. */
export function fixees(db: DatabaseSync): Set<keyof Consigne> {
  const l = db.prepare(`SELECT parameters, desired_retention, learning_steps,
                               relearning_steps, maximum_interval
                          FROM memo_setting WHERE id = 'unique'`)
    .get() as Record<string, unknown> | undefined;
  const vues = new Set<keyof Consigne>();
  if (!l) return vues;
  for (const [colonne, nom] of [
    ["parameters", "parametres"], ["desired_retention", "retention"],
    ["learning_steps", "paliers"], ["relearning_steps", "paliersReapprentissage"],
    ["maximum_interval", "intervalleMax"],
  ] as const) if (l[colonne] !== null) vues.add(nom);
  return vues;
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
