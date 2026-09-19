// MOD-1 — sortir la base de la base.
//
// Le besoin s'est imposé le soir où le lecteur réseau qui portait `sitacion.db` a
// disparu : le code, les fiches et les notes étaient sur GitHub, le travail de saisie
// nulle part. Une base locale sans sortie, c'est un fichier qu'on copie à la main en
// espérant ne pas l'oublier.
//
// Mais la vraie raison est plus longue que l'incident. Les citations d'un chercheur
// doivent survivre à l'outil qui les tient — à ce projet, à SQLite, à ce schéma. Un
// fichier JSON lisible, qu'un éditeur de texte ouvre et qu'un script quelconque relit,
// est ce qui rend cette promesse tenable. C'est l'esprit de l'invariant 1 appliqué à
// la base entière : ce qui compte, c'est le texte, pas le contenant.
//
// Ce n'est PAS un rendu. Aucun profil, aucune mise en forme, aucun CSL : REN-1 s'en
// charge, et pour d'autres destinataires. Ici on écrit ce qui est, tel quel.

import type { DatabaseSync } from "node:sqlite";
import { openSync, readSync, closeSync, writeFileSync, renameSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Le numéro de format, à incrémenter dès qu'une sauvegarde ancienne cesserait d'être
 *  relisible telle quelle. Un fichier sans numéro serait indéchiffrable dans cinq ans,
 *  ce qui est précisément la durée qui justifie ce module. */
export const FORMAT = 1;

/** Les tables, dans l'ordre où elles se relisent — une table ne vient jamais avant
 *  celle dont ses clés étrangères dépendent.
 *
 *  Énumérées à la main plutôt que lues dans `sqlite_master` : une liste explicite
 *  refuse d'elle-même de sauvegarder une table qu'on aurait ajoutée sans y penser,
 *  alors qu'une liste déduite l'emporterait en silence dans un format qui n'en dit
 *  rien. Ajouter une table est un geste ; l'inscrire ici en est la seconde moitié. */
export const TABLES = [
  "person",
  "work",
  "work_creator",
  "zotero_item_cache",
  "edition",
  "passage",
  "concept",
  "passage_concept",
  "locus",
  "text_version",
  "text_version_fold",
  "text_version_creator",
  "collection",
  "passage_use",
  "passage_use_version",
  "zotero_sync_state",
  "zotero_annotation",
  "zotero_annotation_ecartee",
  "zotero_couleur",
  "saved_search",
] as const;

// `locus_system` n'y est pas : c'est du contenu de migration, posé à l'identique sur
// toute base. Le sauvegarder ferait croire qu'il nous appartient, et le relire
// entrerait en conflit avec ce que la migration a déjà écrit.

export type Sauvegarde = {
  format: number;
  faite_le: string;
  /** Les migrations appliquées à la base d'origine. Relire une sauvegarde dans une
   *  base plus ancienne que la sienne écrirait dans des colonnes qui n'existent pas. */
  migrations: string[];
  tables: Record<string, Array<Record<string, unknown>>>;
};

export function sauvegarder(db: DatabaseSync): Sauvegarde {
  const tables: Record<string, Array<Record<string, unknown>>> = {};
  for (const t of TABLES) {
    tables[t] = db.prepare(`SELECT * FROM ${t}`).all() as Array<Record<string, unknown>>;
  }
  return {
    format: FORMAT,
    faite_le: new Date().toISOString(),
    migrations: db.prepare("SELECT id FROM schema_migration ORDER BY id")
      .all().map((l) => String((l as { id: unknown }).id)),
    tables,
  };
}

export class BaseNonVide extends Error {}
export class FormatInconnu extends Error {}
export class MigrationsManquantes extends Error {}

/** Relit une sauvegarde dans une base VIDE, et seulement vide.
 *
 *  Le refus n'est pas une précaution timide : fusionner deux bases est un problème
 *  entier — quelle version l'emporte, que faire de deux passages qui décrivent le même
 *  lieu — et le résoudre à la sauvette sous couvert de restauration détruirait du
 *  travail en silence. Restaurer, c'est retrouver un état, pas en mélanger deux. */
export function restaurer(db: DatabaseSync, s: Sauvegarde): Record<string, number> {
  if (s.format !== FORMAT)
    throw new FormatInconnu(
      `sauvegarde au format ${s.format}, cet outil lit le format ${FORMAT}`);

  const ici = new Set(db.prepare("SELECT id FROM schema_migration").all()
    .map((l) => String((l as { id: unknown }).id)));
  const absentes = s.migrations.filter((m) => !ici.has(m));
  if (absentes.length)
    throw new MigrationsManquantes(
      `la sauvegarde vient d'une base plus récente : ${absentes.join(", ")} manque(nt) ici`);

  for (const t of TABLES) {
    const n = (db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
    if (Number(n) > 0) throw new BaseNonVide(`la table ${t} contient déjà ${n} ligne(s)`);
  }

  const comptes: Record<string, number> = {};
  db.exec("BEGIN");
  try {
    for (const t of TABLES) {
      const lignes = s.tables[t] ?? [];
      comptes[t] = lignes.length;
      if (!lignes.length) continue;
      // Les colonnes viennent de la PREMIÈRE ligne : une sauvegarde est homogène par
      // construction, elle sort d'un `SELECT *`.
      const colonnes = Object.keys(lignes[0]);
      const req = db.prepare(
        `INSERT INTO ${t} (${colonnes.join(", ")}) VALUES (${colonnes.map(() => "?").join(", ")})`);
      for (const l of lignes) req.run(...colonnes.map((c) => l[c] ?? null) as never[]);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return comptes;
}

export class CibleEstUneBase extends Error {}
export class SourceEstUneBase extends Error {}

// Les seize premiers octets de tout fichier SQLite. C'est le seul moyen honnête de
// reconnaître une base : l'extension ne prouve rien, et l'utilisateur est libre de
// nommer la sienne comme il veut.
const SIGNATURE = Buffer.from("SQLite format 3\u0000", "latin1");

function estUneBase(chemin: string): boolean {
  let fd: number;
  try { fd = openSync(chemin, "r"); } catch { return false; } // absent : rien à écraser
  try {
    const tete = Buffer.alloc(SIGNATURE.length);
    return readSync(fd, tete, 0, tete.length, 0) === tete.length && tete.equals(SIGNATURE);
  } finally { closeSync(fd); }
}

/** Écrit la sauvegarde dans un fichier, et refuse d'écrire sur une base.
 *
 *  Les deux gardes sont ici, et non dans la ligne de commande, parce que c'est ici
 *  qu'est le geste : une coque, un script de sauvegarde automatique, un appelant qu'on
 *  n'a pas écrit en hériteraient sinon sans rien y pouvoir.
 *
 *  ─── Écrire sur une base ─────────────────────────────────────────────────────
 *
 *  `sauvegarder --base sitacion.db --vers sitacion.db` remplaçait la base par sa propre
 *  sauvegarde : trois cent soixante ko de SQLite devenaient treize ko de JSON, et le
 *  fichier cessait d'être une base. Rien n'était perdu — ce qui écrasait était
 *  justement une sauvegarde complète — mais c'est un hasard, pas une garantie, et il
 *  faut le savoir pour s'en servir. Un module dont la raison d'être est le jour où la
 *  base a disparu ne peut pas être ce qui la fait disparaître.
 *
 *  La signature plutôt que l'extension : on refuse TOUTE base, pas seulement celle
 *  qu'on est en train de lire, et un fichier nommé autrement n'y échappe pas.
 *
 *  ─── Écrire à moitié ─────────────────────────────────────────────────────────
 *
 *  L'écriture directe remplaçait la sauvegarde précédente avant d'avoir produit la
 *  suivante : disque plein, machine éteinte, et il ne restait ni l'une ni l'autre. On
 *  écrit donc à côté, puis on renomme — un renommage ne laisse jamais voir un état
 *  intermédiaire, et l'ancienne sauvegarde tient jusqu'à la dernière seconde. */
export function ecrire(chemin: string, s: Sauvegarde, base?: string): void {
  if (base && resolve(chemin) === resolve(base))
    throw new CibleEstUneBase(
      `${chemin} est la base qu'on est en train de lire : la sauvegarder sur elle-même ` +
      "l'effacerait.");
  if (estUneBase(chemin))
    throw new CibleEstUneBase(
      `${chemin} est une base SQLite, pas un fichier de sauvegarde : l'écraser ` +
      "détruirait ce qu'elle contient.");

  const provisoire = `${chemin}.part`;
  writeFileSync(provisoire, JSON.stringify(s, null, 1) + "\n", "utf8");
  renameSync(provisoire, chemin);
}

/** Relit un fichier de sauvegarde. Le refus d'une base est ici aussi : sans lui,
 *  `--depuis ma-base.db` ne donnait qu'une erreur d'analyse JSON sur un octet
 *  quelconque, ce qui n'apprend rien à qui s'est trompé de fichier. */
export function lire(chemin: string): Sauvegarde {
  if (estUneBase(chemin))
    throw new SourceEstUneBase(
      `${chemin} est une base SQLite, pas une sauvegarde. Pour en tirer une : ` +
      `sauvegarder --base ${chemin} --vers une-sauvegarde.json`);
  return JSON.parse(readFileSync(chemin, "utf8")) as Sauvegarde;
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { ouvrir, migrer } = await import("./migrer.ts");

  const args = process.argv.slice(2);
  const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };
  const base = arg("base") ?? "sitacion.db";
  const vers = arg("vers");
  const depuis = arg("depuis");

  if ((!vers && !depuis) || args.includes("--help")) {
    console.error(
      "usage : sauvegarder --vers FICHIER.json [--base FICHIER]\n" +
      "        sauvegarder --depuis FICHIER.json [--base FICHIER]\n\n" +
      "  Écrit tout ce que la base contient dans un fichier JSON lisible, ou le\n" +
      "  relit dans une base VIDE.\n\n" +
      "  Ce n'est pas un rendu : aucun profil, aucune mise en forme. C'est ce qu'il\n" +
      "  faut pour que tes citations survivent à cet outil.\n\n" +
      "  La relecture refuse une base qui contient déjà quelque chose. Fusionner deux\n" +
      "  bases est un autre problème, et le résoudre à la sauvette détruirait du\n" +
      "  travail sans le dire.");
    process.exit(2);
  }

  const db = ouvrir(base);
  migrer(db);

  if (vers) try {
    const s = sauvegarder(db);
    ecrire(vers, s, base);
    const total = Object.values(s.tables).reduce((n, l) => n + l.length, 0);
    const citations = s.tables.text_version.length;
    console.log([
      `${vers}`,
      `  ${citations} citation(s), ${total} ligne(s) au total`,
      `  format ${s.format}, migrations ${s.migrations.length}`,
    ].join("\n"));
  } catch (e) {
    if (!(e instanceof CibleEstUneBase)) throw e;
    console.error(`${(e as Error).message}\nChoisir un autre fichier : --vers une-sauvegarde.json`);
    db.close();
    process.exit(1);
  } else try {
    const comptes = restaurer(db, lire(depuis!));
    for (const [t, n] of Object.entries(comptes)) if (n) console.log(`  ${t}  ${n}`);
    console.log("\nRestauré.");
  } catch (e) {
    if (e instanceof BaseNonVide)
      console.error(`${(e as Error).message}.\nRestaurer dans une base vide : --base une-base-neuve.db`);
    else if (e instanceof FormatInconnu || e instanceof MigrationsManquantes
             || e instanceof SourceEstUneBase)
      console.error((e as Error).message);
    else throw e;
    db.close();
    process.exit(1);
  }
  db.close();
}
