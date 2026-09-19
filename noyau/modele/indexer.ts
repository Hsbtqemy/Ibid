// TYP-1 / MOD-1 — le calcul des clés de rapprochement.
//
// Il ne touche jamais `text_version` : la clé est dérivée, elle vit à part, et sa
// mise à jour ne doit pas faire passer un texte pour modifié.
//
// Rejouable sans condition : ce qui est à jour n'est pas recalculé, ce qui manque ou
// porte une règle ancienne l'est.

import type { DatabaseSync } from "node:sqlite";
import { plier, REGLE_VERSION } from "../typo/regles.ts";

/** Les versions dont la clé manque ou date d'une règle antérieure. */
export function perimees(db: DatabaseSync): number {
  return db.prepare(`
    SELECT count(*) AS n FROM text_version v
      LEFT JOIN text_version_fold f ON f.version_id = v.id
     WHERE f.version_id IS NULL OR f.rule_version <> ?`).get(REGLE_VERSION)!.n as number;
}

/** Calcule ce qui manque et rend le nombre de clés écrites.
 *
 *  Par lots, et une transaction par lot : une bibliothèque entière ne tient pas en
 *  mémoire, et un réindexage interrompu doit laisser derrière lui ce qu'il a déjà
 *  fait — il est idempotent, donc reprendre coûte ce qui reste et rien de plus. */
export function indexer(db: DatabaseSync, lot = 500): number {
  const aFaire = db.prepare(`
    SELECT v.id AS id, v.text_raw AS text_raw FROM text_version v
      LEFT JOIN text_version_fold f ON f.version_id = v.id
     WHERE f.version_id IS NULL OR f.rule_version <> ?
     LIMIT ?`);

  const ecrire = db.prepare(`
    INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?, ?, ?)
    ON CONFLICT (version_id) DO UPDATE
       SET fold_key = excluded.fold_key,
           rule_version = excluded.rule_version,
           computed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`);

  let total = 0;
  for (;;) {
    const lignes = aFaire.all(REGLE_VERSION, lot);
    if (lignes.length === 0) return total;
    db.exec("BEGIN");
    try {
      for (const l of lignes) ecrire.run(String(l.id), plier(String(l.text_raw)), REGLE_VERSION);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    total += lignes.length;
  }
}

/** L'avertissement à donner avant tout résultat, ou rien.
 *
 *  L'invariant 7 est en jeu, et directement : « ce qui est donné pour une liste de
 *  résultats l'est intégralement ». Une clé périmée est exclue des recherches — c'est
 *  voulu, une clé produite par une règle ancienne ne doit pas répondre pour la
 *  nouvelle —, mais alors la liste rendue est INCOMPLÈTE, et le taire la donnerait
 *  pour entière.
 *
 *  Le cas arrive à chaque amélioration de la règle de pliage. La version 2, qui recolle
 *  les mots coupés en fin de ligne, a périmé d'un coup toutes les clés de toutes les
 *  bases existantes. */
export function avertirIndex(db: DatabaseSync): string | null {
  const n = perimees(db);
  return n === 0 ? null
    : `${n} citation(s) ont une clé périmée et n'apparaissent dans AUCUN résultat.\n` +
      "Cette liste est donc incomplète. La compléter : npm run indexer";
}

// `%` et `_` sont les jokers de LIKE. Les laisser passer rendait « % » égal à toute la
// base et faisait de « a_b » un motif qui attrape « axb ».
const ECHAPPE_LIKE = /[\\%_]/g;

/** Les versions dont le texte se rapproche de la requête, sous la règle courante.
 *
 *  Provisoire, et assumé comme tel : c'est une recherche par sous-chaîne, qui sert à
 *  prouver que la règle s'applique des deux côtés. La vraie recherche — mots,
 *  locutions, classement — est l'affaire de RCH-1. */
export function chercher(db: DatabaseSync, requete: string): string[] {
  // Chercher contre un index en retard, c'est rendre moins que ce qui existe sans
  // rien dire. C'est le défaut que ce chantier interdit : on refuse plutôt.
  const enRetard = perimees(db);
  if (enRetard > 0)
    throw new Error(`${enRetard} version(s) non indexée(s) : appeler indexer() avant de chercher`);

  const cle = plier(requete);
  // Une requête vide ne veut pas dire « tout » : elle ne veut rien dire.
  if (cle === "") return [];

  return db.prepare(`
    SELECT version_id FROM text_version_fold
     WHERE rule_version = ? AND fold_key LIKE '%' || ? || '%' ESCAPE '\\'`)
    .all(REGLE_VERSION, cle.replace(ECHAPPE_LIKE, "\\$&")).map((l) => String(l.version_id));
}

// ─── ligne de commande ────────────────────────────────────────────────────────
//
// Elle agit sans `--ecrire`, contrairement à l'import, à `oublier` et à `supprimer`.
// Ce n'est pas une inconséquence : ces commandes-là touchent ce qui est à
// l'utilisateur, celle-ci ne recalcule qu'une donnée DÉRIVÉE, déjà périmée, qu'aucun
// texte ne perd. Exiger un drapeau pour réparer ce qui est cassé serait une friction
// sans contrepartie — et l'utilisateur arrive ici parce qu'une autre commande vient de
// lui dire que son index est en retard.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { ouvrir, migrer } = await import("./migrer.ts");
  const args = process.argv.slice(2);
  const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };

  if (args.includes("--help")) {
    console.error(
      "usage : indexer [--base FICHIER]\n\n" +
      "  Recalcule les clés de rapprochement qui manquent ou qui datent d'une règle\n" +
      "  antérieure. Rejouable, et interrompable : ce qui est fait reste fait.\n\n" +
      "  Aucun texte n'est touché — la clé est dérivée et vit à part.");
    process.exit(2);
  }

  // Le chemin peut rester positionnel : c'est ainsi qu'il était, et le casser
  // gratuitement n'apporte rien.
  const db = ouvrir(arg("base") ?? args.find((a) => !a.startsWith("--")) ?? "sitacion.db");
  migrer(db);
  const avant = perimees(db);
  if (avant === 0) console.log("Toutes les clés sont à jour.");
  else {
    const faites = indexer(db);
    const reste = perimees(db);
    console.log(`${avant} clé(s) à recalculer — ${faites} écrite(s)` +
                (reste ? `, ${reste} encore en retard` : ", aucune en retard"));
  }
  db.close();
}
