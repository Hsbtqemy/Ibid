// MOD-1 — sortir la base de la base.
//
// Le besoin s'est imposé le soir où le lecteur réseau qui portait `ibid.db` a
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
import { readFileSync } from "node:fs";
import { lireMigrations, migrer, ouvrir } from "./migrer.ts";
import { ecrireFichier, estUneBase, CibleEstUneBase } from "./fichier.ts";
import { commencer } from "./transaction.ts";
import { Refusable } from "../refus.ts";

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
  // Ce qu'on sait de l'œuvre au-delà de son titre : ses autres noms et son découpage.
  "work_alias",
  "work_division",
  "zotero_item_cache",
  "edition",
  "passage",
  // Les dossiers avant leurs appartenances, et après les passages qu'elles visent.
  "folder",
  "folder_passage",
  "concept",
  "passage_concept",
  // Les paires de tags déclarées distinctes : sans elles, la page des tags reposerait
  // après restauration toutes les questions auxquelles on avait déjà répondu.
  "concept_distinct",
  "locus",
  "text_version",
  "text_version_fold",
  "text_format",
  "text_version_creator",
  // Ce qu'une machine a cru lire, et la marque qui le dit. Sans elle, une restauration
  // rendrait des textes océrisés impossibles à distinguer de textes relus.
  "ocr_reading",
  "collection",
  "passage_use",
  "passage_use_version",
  // La dernière relecture d'un travail, et ce qu'on a tranché de son approchant :
  // refaire tous les « C'est elle » après une restauration serait un travail perdu.
  "collection_reading",
  "collection_reading_verdict",
  // Les cartes viennent APRÈS ce dont elles pendent, et `card` avant ses liaisons :
  // l'ordre de cette liste est l'ordre de relecture, et une liaison qui arriverait
  // avant sa carte échouerait sur sa clé étrangère.
  "card",
  "card_cloze",
  "card_claim",
  "card_source",
  "card_confrontation",
  // Le journal des révisions n'a pas de clé étrangère — il survit à ses cartes — mais
  // il est de la donnée d'utilisateur au même titre : dix ans de réponses ne se
  // reconstituent pas.
  "card_review",
  // Le paramétrage de FSRS appartient au corpus : il se réentraîne sur SON historique,
  // et un jeu de vingt-et-un nombres appliqué à celui d'un autre ne veut rien dire.
  "memo_setting",
  "base_setting",
  "zotero_sync_state",
  "zotero_annotation",
  "zotero_annotation_ecartee",
  "zotero_couleur",
  // Ce qu'une liseuse a dit d'un surlignage et qui n'est pas du texte cité : la note du
  // lecteur, surtout, qui ne se retrouve nulle part ailleurs.
  "reader_highlight",
  // Ce qu'on a supprimé exprès : sans ce registre, la restauration ramènerait au recueil
  // suivant tout ce qu'on avait retiré.
  "reader_highlight_ecarte",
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

/** Les tables qui pendent d'ELLES-MÊMES, et l'ordre qui met chaque parent avant ses
 *  enfants.
 *
 *  `SELECT *` rend les lignes dans l'ordre d'insertion, et c'était suffisant tant qu'un
 *  parent naissait toujours avant ses enfants. Un dossier qu'on DÉPLACE sous un dossier
 *  créé après lui casse cette hypothèse : la sauvegarde sortait l'enfant d'abord, et la
 *  restauration échouait sur sa clé étrangère — c'est-à-dire le jour où l'on en a
 *  besoin. Le thésaurus avait le même trou, par `promouvoir` sous un nœud plus jeune, et
 *  les travaux l'ont eu en s'emboîtant : un chapitre rangé sous une thèse créée après lui. */
const PARENTS_D_ABORD: Partial<Record<(typeof TABLES)[number], string>> = {
  folder: "folder",
  concept: "concept",
  collection: "collection",
};

function lignesDe(db: DatabaseSync, t: (typeof TABLES)[number]): Array<Record<string, unknown>> {
  const auto = PARENTS_D_ABORD[t];
  if (!auto) return db.prepare(`SELECT * FROM ${t}`).all() as Array<Record<string, unknown>>;
  return db.prepare(`
    WITH RECURSIVE etage(id, profondeur) AS (
      SELECT id, 0 FROM ${auto} WHERE parent_id IS NULL
      UNION ALL
      SELECT x.id, e.profondeur + 1 FROM ${auto} x JOIN etage e ON x.parent_id = e.id
    )
    SELECT t.* FROM ${auto} t JOIN etage e ON e.id = t.id ORDER BY e.profondeur, t.rowid`)
    .all() as Array<Record<string, unknown>>;
}

export function sauvegarder(db: DatabaseSync): Sauvegarde {
  const tables: Record<string, Array<Record<string, unknown>>> = {};
  for (const t of TABLES) tables[t] = lignesDe(db, t);
  return {
    format: FORMAT,
    faite_le: new Date().toISOString(),
    migrations: db.prepare("SELECT id FROM schema_migration ORDER BY id")
      .all().map((l) => String((l as { id: unknown }).id)),
    tables,
  };
}

export class BaseNonVide extends Refusable {}
export class FormatInconnu extends Refusable {}
export class MigrationsManquantes extends Refusable {}

/** La même sauvegarde, amenée au schéma d'aujourd'hui.
 *
 *  Une migration ne fait pas qu'ajouter des colonnes : elle remplit parfois les lignes déjà
 *  là, et la base refuse ensuite celles qui ne le sont pas. Insérer d'anciennes lignes dans
 *  le schéma neuf sautait cette étape — toute sauvegarde de la 1.0.0 portant un livre de
 *  Zotero était refusée depuis la migration 032. On rejoue donc l'histoire : une base en
 *  mémoire au schéma de la sauvegarde, ses lignes, puis les migrations qui lui manquent. */
function rattraper(s: Sauvegarde): Sauvegarde {
  const connues = new Set(s.migrations);
  const toutes = lireMigrations();
  if (toutes.every((m) => connues.has(m.id))) return s;
  const db = ouvrir(":memory:");
  try {
    migrer(db, toutes.filter((m) => connues.has(m.id)));
    inserer(db, s);
    migrer(db, toutes);
    return { ...sauvegarder(db), faite_le: s.faite_le };
  } finally { db.close(); }
}

/** Relit une sauvegarde dans une base VIDE, et seulement vide.
 *
 *  Le refus n'est pas une précaution timide : fusionner deux bases est un problème
 *  entier — quelle version l'emporte, que faire de deux passages qui décrivent le même
 *  lieu — et le résoudre à la sauvette sous couvert de restauration détruirait du
 *  travail en silence. Restaurer, c'est retrouver un état, pas en mélanger deux. */
export function restaurer(db: DatabaseSync, s: Sauvegarde): Record<string, number> {
  // Un JSON qui ne dit pas son format n'est pas une sauvegarde d'un autre âge : ce n'est
  // pas une sauvegarde d'Ibid du tout. « Format undefined » le disait mal.
  if (s.format === undefined || s.format === null)
    throw new FormatInconnu(
      "ce fichier n'est pas une sauvegarde d'Ibid : il ne dit pas son format.\n" +
      "Une sauvegarde se fait avec :  npm run sauvegarder -- --vers FICHIER.json");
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

  return inserer(db, rattraper(s));
}

function inserer(db: DatabaseSync, s: Sauvegarde): Record<string, number> {
  const comptes: Record<string, number> = {};
  const transaction = commencer(db);
  try {
    for (const t of TABLES) {
      const lignes = s.tables[t] ?? [];
      comptes[t] = lignes.length;
      if (!lignes.length) continue;
      // Les colonnes viennent de la PREMIÈRE ligne : une sauvegarde est homogène par
      // construction, elle sort d'un `SELECT *`.
      const colonnes = Object.keys(lignes[0]!);
      const req = db.prepare(
        `INSERT INTO ${t} (${colonnes.join(", ")}) VALUES (${colonnes.map(() => "?").join(", ")})`);
      for (const l of lignes) req.run(...colonnes.map((c) => l[c] ?? null) as never[]);
    }
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return comptes;
}

export class SourceEstUneBase extends Refusable {}
export class SourceIntrouvable extends Refusable {}
export { CibleEstUneBase };

/** Écrit la sauvegarde dans un fichier. Le refus d'écrire sur une base et l'écriture en
 *  deux temps sont ceux de `fichier.ts` : ce module-ci n'a rien de particulier à dire
 *  là-dessus, et deux copies de la même garde divergent toujours.
 *
 *  Le cas qui a fait écrire la garde est pourtant celui-ci : `sauvegarder --base
 *  ibid.db --vers ibid.db` remplaçait la base par sa propre sauvegarde. Rien
 *  n'était perdu — ce qui écrasait était justement une sauvegarde complète — mais c'est
 *  un hasard, pas une garantie, et un module dont la raison d'être est le soir où la base
 *  a disparu ne peut pas être ce qui la fait disparaître. */
export function ecrire(chemin: string, s: Sauvegarde, base?: string): void {
  ecrireFichier(chemin, JSON.stringify(s, null, 1) + "\n", base);
}

/** Relit un fichier de sauvegarde. Le refus d'une base est ici aussi : sans lui,
 *  `--depuis ma-base.db` ne donnait qu'une erreur d'analyse JSON sur un octet
 *  quelconque, ce qui n'apprend rien à qui s'est trompé de fichier. */
export function lire(chemin: string): Sauvegarde {
  if (estUneBase(chemin))
    throw new SourceEstUneBase(
      `${chemin} est une base SQLite, pas une sauvegarde. Pour en tirer une : ` +
      `sauvegarder --base ${chemin} --vers une-sauvegarde.json`);
  let texte: string;
  try {
    texte = readFileSync(chemin, "utf8");
  } catch (e) {
    // Un chemin mal tapé rendait la pile de `node:fs`. C'est la même leçon que celle
    // écrite dans `entree.ts` : un outil qui jette ses entrailles n'apprend rien.
    throw new SourceIntrouvable(
      (e as NodeJS.ErrnoException).code === "ENOENT"
        ? `aucune sauvegarde à ${chemin}.`
        : `${chemin} ne se lit pas : ${(e as Error).message}`);
  }
  try {
    return JSON.parse(texte) as Sauvegarde;
  } catch (e) {
    throw new SourceIntrouvable(`${chemin} n'est pas du JSON lisible — ${(e as Error).message}`);
  }
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");

  const args = process.argv.slice(2);
  const { baseOuSortir, baseDemandee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("./entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "depuis", "vers"],
    "la sauvegarde serait partie ailleurs, ou n'aurait rien écrit.");
  const arg = lecteur(args);
  const base = baseDemandee(arg("base"));
  const vers = arg("vers");
  const depuis = arg("depuis");

  if ((!vers && !depuis) || drapeau(args, "help")) {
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

  // ─── L'ISSUE DE SECOURS, et c'est pour ça qu'elle passe outre ───────────────
  //
  // Une base dans un dossier synchronisé est refusée par `baseOuSortir`, et le refus
  // conseille de « transporter le travail par npm run sauvegarder ». Cette commande-ci
  // était refusée comme les autres : le message envoyait donc vers une porte qu'il
  // venait de fermer, et enfermait exactement les gens pour qui le garde-fou existe.
  //
  // Elle passe donc outre, parce qu'elle est la SORTIE : une lecture unique, sans
  // écriture dans la base, qui produit un JSON — un format qu'un service de
  // synchronisation peut copier sans rien casser. Si le fichier est arrivé à moitié,
  // SQLite le dira bruyamment ; ce n'est pas le silence qu'on craint.
  //
  // Mais elle le DIT : l'issue de secours informe, elle ne dissimule pas.
  const { serviceDeSynchro } = await import("./entree.ts");
  const service = serviceDeSynchro(base);
  if (service)
    console.error(
      `— cette base est dans un dossier synchronisé par ${service}.\n` +
      "  La sauvegarde, elle, se lit sans risque : c'est la sortie. Mais la base ne\n" +
      "  devrait pas rester là — voir le refus des autres commandes.\n");
  const { existsSync, rmSync } = await import("node:fs");
  const creee = base !== ":memory:" && !existsSync(base);
  const db = baseOuSortir(base, { malgreLaSynchro: true, pourRestaurer: !vers });
  migrer(db);

  if (vers) try {
    const s = sauvegarder(db);
    ecrire(vers, s, base);
    const total = Object.values(s.tables).reduce((n, l) => n + l.length, 0);
    // `sauvegarder` écrit toutes les tables de la liste ; celle-ci en fait partie.
    const citations = s.tables.text_version!.length;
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
             || e instanceof SourceEstUneBase || e instanceof SourceIntrouvable)
      console.error((e as Error).message);
    else throw e;
    db.close();
    // Une base créée pour CETTE restauration et restée vide ne sert à rien, et elle
    // ferait croire au prochain essai qu'il y a déjà une base à cet endroit.
    if (creee) for (const s of ["", "-wal", "-shm"]) rmSync(base + s, { force: true });
    process.exit(1);
  }
  db.close();
}
