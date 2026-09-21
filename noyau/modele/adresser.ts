// MOD-4 — ajouter une ADRESSE à un passage déjà saisi.
//
// Le pendant de `versionner`, et le second trou que la même journée a mis au jour. Le
// même passage porte plusieurs adresses « dès qu'on ouvre une bible ou une édition
// bilingue — le psaume 51 de l'hébreu est le 50 de la Vulgate » : c'est la migration 001
// qui le dit, c'est la raison pour laquelle `locus` est une TABLE et non des colonnes, et
// `saisir` n'en prend jamais qu'une.
//
// Le jeu d'essai pose le Miserere avec ses deux adresses — en SQL, à la main. Sixième
// fois que la fixture éprouve un cas que la porte d'entrée refuse.
//
// Ce que la base tient, et qu'on nomme ici plutôt que de la laisser parler :
//   · une adresse par SYSTÈME et par passage  (`locus_un_systeme_par_passage`)
//   · au plus une adresse PRÉFÉRÉE par passage (`locus_une_preferee`)
//
// La seconde décide d'un geste : `--preferee` sur un passage qui en a déjà une DÉPLACE la
// préférence, dans la même transaction. Refuser aurait obligé à un détour par une
// commande qui n'existe pas ; la déplacer en silence aurait changé ce que tout rendu
// affiche. Elle se déplace donc, et la commande dit laquelle a cédé la place.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { encoderIntervalle, type Composante } from "./locus.ts";
import { SystemeInconnu, LocusSansOrdre, systemes } from "./saisie.ts";
import { PassageInconnu } from "./versionner.ts";
import { commencer } from "./transaction.ts";

export class AdresseDejaPrise extends Error {}

export type Adressage = {
  passage: string;
  systeme: string;
  libelle: string;
  debut: readonly Composante[];
  fin?: readonly Composante[];
  /** Déplace la préférence sur celle-ci. Le passage n'en a qu'une. */
  preferee?: boolean;
};

export type Pose = { locus: string; demise: string | null };

/** Ajoute une adresse, et rend son identifiant — avec le libellé de celle qui a perdu la
 *  préférence, s'il y en a une. */
export function adresser(db: DatabaseSync, a: Adressage): Pose {
  if (!db.prepare("SELECT 1 FROM passage WHERE id = ?").get(a.passage))
    throw new PassageInconnu(`aucun passage ${a.passage}`);

  const forme = db.prepare("SELECT form FROM locus_system WHERE id = ?").get(a.systeme) as
    { form?: string } | undefined;
  if (!forme?.form)
    throw new SystemeInconnu(
      `système de référence inconnu : ${a.systeme}\n` +
      `Ceux que la base connaît : ${systemes(db).map((x) => x.id).join(", ")}`);

  // Les deux mêmes règles que `saisir`, et par les mêmes mots : une cote ne prend pas de
  // rangs, un lieu du texte les exige.
  const opaque = forme.form === "opaque";
  if (opaque && a.debut.length)
    throw new LocusSansOrdre(
      `« ${a.systeme} » est une cote, pas un lieu du texte : elle ne prend pas de rangs.`);
  if (!opaque && !a.debut.length)
    throw new LocusSansOrdre(
      `« ${a.systeme} » est un lieu du texte : il demande ses rangs.\n` +
      "Sans eux, l'adresse entrerait sans clé de tri — c'est l'invariant 6.");

  const deja = db.prepare("SELECT label FROM locus WHERE passage_id = ? AND system_id = ?")
    .get(a.passage, a.systeme) as { label?: unknown } | undefined;
  if (deja?.label)
    throw new AdresseDejaPrise(
      `ce passage a déjà une adresse en « ${a.systeme} » : « ${String(deja.label)} ».\n` +
      "Une adresse par système et par passage — la base le tient, et une citation " +
      "disjointe dans un même système s'écrit comme deux passages.");

  const bornes = opaque
    ? { sort_start: null, sort_end: null }
    : encoderIntervalle(a.debut, a.fin ?? a.debut);

  const id = ulid();
  let demise: string | null = null;
  const transaction = commencer(db);
  try {
    if (a.preferee) {
      const avant = db.prepare(
        "SELECT id, label FROM locus WHERE passage_id = ? AND is_preferred = 1")
        .get(a.passage) as { id?: unknown; label?: unknown } | undefined;
      if (avant?.id) {
        demise = String(avant.label);
        db.prepare("UPDATE locus SET is_preferred = 0 WHERE id = ?").run(String(avant.id));
      }
    }
    db.prepare(`INSERT INTO locus (id, passage_id, system_id, form, label,
                                  sort_start, sort_end, is_preferred)
                VALUES (?,?,?,?,?,?,?,?)`)
      .run(id, a.passage, a.systeme, forme.form, a.libelle,
           bornes.sort_start, bornes.sort_end, a.preferee ? 1 : 0);
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return { locus: id, demise };
}

/** Les adresses d'un passage, la préférée d'abord. Sert à MONTRER ce que le passage porte
 *  après l'ajout : une commande qui ajoute sans montrer laisse deviner. */
export function adressesDe(db: DatabaseSync, passage: string): Array<{
  systeme: string; libelle: string; preferee: boolean; tri: string | null;
}> {
  return (db.prepare(`SELECT system_id, label, is_preferred, sort_start FROM locus
                       WHERE passage_id = ? ORDER BY is_preferred DESC, created_at`)
    .all(passage) as Record<string, unknown>[])
    .map((l) => ({
      systeme: String(l.system_id), libelle: String(l.label),
      preferee: Number(l.is_preferred) === 1,
      tri: l.sort_start === null || l.sort_start === undefined ? null : String(l.sort_start),
    }));
}

// ─── ligne de commande ────────────────────────────────────────────────────────

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir, baseDemandee, rangs } = await import("./entree.ts");
  const { designer, expliquer } = await import("./designer.ts");

  const args = process.argv.slice(2);
  const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };

  const { OPTIONS_DE_LA_PORTE } = await import("./entree.ts");
  const CONNUES = [...OPTIONS_DE_LA_PORTE, "trouve", "version", "systeme", "libelle",
                   "composantes", "jusqu-a", "preferee", "liste", "help", "aide"];
  const inconnues = args.filter((a) => a.startsWith("--"))
    .map((a) => a.replace(/^--/, "").split("=")[0]!)
    .filter((n) => !CONNUES.includes(n));
  if (inconnues.length) {
    console.error(
      `option inconnue : ${inconnues.map((n) => `--${n}`).join(", ")}\n` +
      "Ignorée, l'adresse entrerait SANS ce qu'elle porte.\n" +
      `Celles qui existent : ${CONNUES.map((n) => `--${n}`).join(" ")}`);
    process.exit(2);
  }

  const lister = args.includes("--liste");
  if (args.includes("--help") || args.includes("--aide")
      || (!arg("trouve") && !arg("version"))
      || (!lister && !arg("systeme"))) {
    console.error(
      "usage : adresser --trouve \"mots\" --systeme vulgate --libelle \"Ps 50, 1\" \\\n" +
      "                 --composantes \"50 1\"\n" +
      "        adresser --trouve \"mots\" --liste\n\n" +
      "  Ajoute une ADRESSE à un passage déjà saisi. Le même passage en porte plusieurs\n" +
      "  dès qu'on ouvre une bible ou une édition bilingue : le psaume 51 de l'hébreu est\n" +
      "  le 50 de la Vulgate, et c'est le même lieu textuel.\n\n" +
      "  --trouve \"mots\"        la citation visée\n" +
      "  --version IDENT        la même, désignée sans ambiguïté\n" +
      "  --liste                les adresses du passage, et rien d'autre\n" +
      "  --systeme <id>         vulgate, masoretic, stephanus, papyrus-inventory…\n" +
      "  --libelle \"Ps 50, 1\"   comment elle s'écrit\n" +
      "  --composantes \"50 1\"   ses rangs, dans l'ordre — sauf pour une cote, qui n'en\n" +
      "                         prend pas\n" +
      "  --jusqu-a \"50 3\"       la borne haute, si la citation couvre un intervalle\n" +
      "  --preferee             DÉPLACE la préférence sur celle-ci : c'est elle que les\n" +
      "                         rendus afficheront. Le passage n'en a qu'une.\n" +
      "  --base FICHIER         défaut : ibid.db");
    process.exit(2);
  }

  const db = baseOuSortir(baseDemandee(arg("base")));
  migrer(db);
  const fin = (code = 0) => { db.close(); process.exit(code); };

  let d;
  try { d = designer(db, { trouve: arg("trouve"), version: arg("version") },
                     (m) => console.error(`${m}\n`)); }
  catch (e) { console.error(expliquer(e)); fin(1); }

  const montrer = () => {
    console.log("Ce passage porte :");
    for (const a of adressesDe(db, d!.passage))
      console.log(`  ${a.preferee ? "★" : " "} ${a.systeme.padEnd(18)} ${a.libelle}` +
                  `${a.tri === null ? "   — hors de l'ordre du texte" : ""}`);
  };

  if (lister) { montrer(); fin(); }

  const libelle = arg("libelle");
  if (!libelle) {
    console.error("--libelle manque : une adresse sans écriture est une adresse qu'aucun " +
                  "rendu ne sait montrer.");
    fin(2);
  }

  try {
    const pose = adresser(db, {
      passage: d!.passage, systeme: arg("systeme")!, libelle: libelle!,
      debut: rangs(arg("composantes")),
      ...(arg("jusqu-a") ? { fin: rangs(arg("jusqu-a")) } : {}),
      preferee: args.includes("--preferee"),
    });
    console.log(`adresse  ${pose.locus}`);
    if (pose.demise)
      console.log(`« ${pose.demise} » n'est plus l'adresse préférée : celle-ci l'est.`);
    console.log("");
    montrer();
  } catch (e) {
    if (!(e instanceof PassageInconnu) && !(e instanceof SystemeInconnu)
        && !(e instanceof LocusSansOrdre) && !(e instanceof AdresseDejaPrise)
        && !(e instanceof RangeError)) throw e;
    console.error((e as Error).message);
    fin(1);
  }
  fin();
}
