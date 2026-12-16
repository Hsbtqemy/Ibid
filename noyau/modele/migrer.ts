// MOD-1 — l'applicateur de migrations.
//
// Il ne fait qu'une chose : jouer dans l'ordre les fichiers `migrations/*.sql` qui ne
// l'ont pas encore été, chacun dans sa transaction, et le noter. Aucune fonction
// applicative n'est enregistrée sur la connexion — c'est la garantie que le schéma
// reste lisible par un client `sqlite3` quelconque.

import { DatabaseSync } from "node:sqlite";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { commencer } from "./transaction.ts";
import { Refusable } from "../refus.ts";
// STATIQUE, et c'est la correction. `entree.ts` importe ce module ; l'importer ici par un
// `await import` de haut niveau faisait attendre ce module sur un module qui l'attendait,
// et Node sortait en code 13 sur « unsettled top-level await », sans créer la base ni rien
// dire d'autre. `npm run migrer` — la première commande du README — ne faisait donc plus
// rien depuis le 19 septembre. Un cycle statique est sans danger tant que ni l'un ni
// l'autre ne se sert de l'autre au chargement : ici, seulement dans des fonctions.
import { baseDemandee, lecteur, refuserLesInconnues } from "./entree.ts";

// Calculé à l'appel et non au chargement. Au chargement, `import.meta.url` désigne le
// fichier sur le disque — et dans le greffon Zotero il n'y a pas de disque : les
// migrations y voyagent dans le paquet, et ce module y est chargé sans `node:url`. Une
// constante de haut niveau aurait fait tomber le greffon avant sa première ligne.
const dossierParDefaut = () => join(dirname(fileURLToPath(import.meta.url)), "migrations");

// Une migration déjà jouée n'est PAS rejouée : corriger son fichier ne corrige donc
// aucune base existante. C'est sans conséquence tant qu'aucune base n'existe — d'où
// les retouches à `001` pendant le cadrage — et ça cesse de l'être au premier
// utilisateur. À partir de là, une correction est une migration de plus.
export type Migration = { id: string; sql: string };

export function lireMigrations(dossier: string = dossierParDefaut()): Migration[] {
  return readdirSync(dossier)
    .filter((f) => f.endsWith(".sql"))
    .sort() // les noms sont numérotés : l'ordre lexicographique est l'ordre d'application
    .map((f) => ({ id: f.replace(/\.sql$/, ""), sql: readFileSync(join(dossier, f), "utf8") }));
}

export class BaseIllisible extends Refusable {}

/** Ouvre la base, ou dit pourquoi elle ne s'ouvre pas.
 *
 *  `node:sqlite` rend « unable to open database file » et rien d'autre : ni le chemin,
 *  ni la raison. Or c'est la faute la plus banale de tout l'outil — seize commandes
 *  prennent `--base`, et un chemin mal tapé, un dossier au lieu d'un fichier ou un
 *  dossier parent absent donnent tous la même phrase muette. */
export function ouvrir(chemin: string): DatabaseSync {
  let db: DatabaseSync;
  try {
    db = new DatabaseSync(chemin);
  } catch (e) {
    throw new BaseIllisible(
      `${chemin} ne s'ouvre pas comme une base.\n` +
      "Vérifier le chemin : un dossier au lieu d'un fichier, un dossier parent absent, " +
      "ou un fichier\nqui n'est pas une base SQLite donnent tous cette erreur.\n" +
      `(${(e as Error).message})`);
  }
  // SQLite les laisse inactives par défaut ; sans ça, la moitié des garanties du
  // schéma ne s'appliquerait qu'en théorie.
  db.exec("PRAGMA foreign_keys = ON");
  // ATTENDRE PLUTÔT QUE TOMBER, quand une autre écriture est en cours.
  //
  // « Un seul écrivain, qui est le noyau » — décision du 20 septembre : le verrou de la
  // coque ne vise qu'une SECONDE COQUE, pas les commandes. Une commande EST le noyau, et
  // ce sont justement `indexer`, `importer` et `sauvegarder` qu'on veut lancer sans fermer
  // l'écran. Les deux se croisent donc pour de bon.
  //
  // SQLite sérialise les écrivains et rend SQLITE_BUSY tout de suite si le verrou est
  // pris. Sans ce délai, `npm run indexer` lancé pendant qu'une citation s'enregistre
  // depuis l'écran tomberait sur une erreur brute, pour une seconde d'attente. Cinq
  // secondes : plus qu'il n'en faut à toute transaction de ce dépôt, et assez court pour
  // qu'un vrai blocage se voie.
  db.exec("PRAGMA busy_timeout = 5000");
  return db;
}

export function appliquees(db: DatabaseSync): Set<string> {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migration (
    id          TEXT PRIMARY KEY,
    applied_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  ) STRICT`);
  return new Set(
    db.prepare("SELECT id FROM schema_migration").all().map((l) => String(l.id)),
  );
}

/** Applique ce qui manque et rend la liste de ce qui a été joué. Rejouable : un
 *  second appel sur une base à jour ne fait rien et ne se plaint pas. */
export function migrer(db: DatabaseSync, migrations: Migration[] = lireMigrations()): string[] {
  const deja = appliquees(db);
  const jouees: string[] = [];
  for (const m of migrations) {
    if (deja.has(m.id)) continue;
    const reconstruit = RECONSTRUIT.test(m.sql);
    if (reconstruit) {
      // Le pragma est sans effet dans une transaction ouverte : SQLite l'ignore sans le
      // dire, et la reconstruction viderait alors les tables qui pointent vers celle-ci.
      if (db.isTransaction) throw new Error(
        `migration ${m.id} : elle reconstruit une table et ne peut pas se jouer dans une transaction ouverte.`);
      db.exec("PRAGMA foreign_keys = OFF");
    }
    const transaction = commencer(db);
    try {
      db.exec(m.sql);
      if (reconstruit) {
        const cassees = db.prepare("PRAGMA foreign_key_check").all();
        if (cassees.length) throw new Error(
          `${cassees.length} référence(s) cassée(s) après reconstruction, dans ${[...new Set(cassees.map((c) => String(c.table)))].join(", ")}`);
      }
      db.prepare("INSERT INTO schema_migration (id) VALUES (?)").run(m.id);
      transaction.valider();
    } catch (e) {
      transaction.annuler();
      throw new Error(`migration ${m.id} : ${(e as Error).message}`, { cause: e });
    } finally {
      if (reconstruit) db.exec("PRAGMA foreign_keys = ON");
    }
    jouees.push(m.id);
  }
  return jouees;
}

/** La marque d'une migration qui RECONSTRUIT une table que d'autres tables visent.
 *
 *  SQLite ne sait ni retirer une contrainte UNIQUE ni changer une clé : la table se
 *  recrée, se remplit, et l'ancienne part. Avec les clés étrangères actives, ce DROP
 *  est un DELETE implicite, et ses actions se jouent — `ON DELETE SET NULL` détacherait
 *  tous les usages d'un coup, `CASCADE` effacerait des relectures. La marque fait jouer
 *  la migration clés étrangères suspendues, comme le prescrit la documentation de
 *  SQLite (« Making Other Kinds Of Table Schema Changes »), puis vérifie avant de
 *  valider qu'aucune référence n'est restée en l'air. */
const RECONSTRUIT = /^-- ibid: reconstruit$/m;

// ─── ligne de commande ────────────────────────────────────────────────────────
// Tout dans le noyau s'exerce en ligne de commande, y compris ceci.
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  // « migrer --help » créait ibid.db en silence, là où on l'avait tapé : la seule
  // commande qui crée une base n'avait ni mode d'emploi ni refus des options.
  if (args.includes("--help") || args.includes("--aide") || args.includes("-h")) {
    console.log(
      "usage : migrer [BASE] [--etat]\n" +
      "        migrer --base BASE [--etat]\n\n" +
      "  Crée la base si elle n'existe pas, puis lui applique les migrations qui lui\n" +
      "  manquent. Sans BASE, la base par défaut.\n\n" +
      "  --etat   liste les migrations, appliquées (✓) ou non (·), sans rien appliquer");
    process.exit(0);
  }
  refuserLesInconnues(args, ["base", "etat"], "la commande aurait créé ou migré une autre base que celle-ci.");
  const nommee = lecteur(args)("base");
  const libres = args.filter((a) => !a.startsWith("-") && a !== nommee);
  if (libres.length > 1 || (nommee !== undefined && libres.length)) {
    console.error(`une seule base à la fois, et en voici plusieurs : ${[nommee, ...libres].filter(Boolean).join(", ")}`);
    process.exit(2);
  }
  const chemin = baseDemandee(nommee ?? libres[0]);
  const neuve = !existsSync(chemin);
  const db = ouvrir(chemin);
  if (neuve) console.log(`base créée : ${resolve(chemin)}`);
  if (args.includes("--etat")) {
    const deja = appliquees(db);
    for (const m of lireMigrations()) console.log(`${deja.has(m.id) ? "✓" : "·"} ${m.id}`);
  } else {
    const jouees = migrer(db);
    console.log(jouees.length ? `appliquées : ${jouees.join(", ")}` : "à jour, rien à faire");
  }
  db.close();
}
