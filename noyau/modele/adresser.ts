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
import { Refusable } from "../refus.ts";

export class AdresseDejaPrise extends Refusable {}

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

/** La forme du système et les bornes de tri d'une adresse, ou le refus qui dit ce qui manque. */
function lireLAdresse(db: DatabaseSync, a: Pick<Adressage, "systeme" | "debut" | "fin">): {
  forme: string; bornes: { sort_start: string | null; sort_end: string | null };
} {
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
  const bornes = opaque
    ? { sort_start: null, sort_end: null }
    : encoderIntervalle(a.debut, a.fin ?? a.debut);
  return { forme: forme.form, bornes };
}

/** Ajoute une adresse, et rend son identifiant — avec le libellé de celle qui a perdu la
 *  préférence, s'il y en a une. */
export function adresser(db: DatabaseSync, a: Adressage): Pose {
  if (!db.prepare("SELECT 1 FROM passage WHERE id = ?").get(a.passage))
    throw new PassageInconnu(`aucun passage ${a.passage}`);

  const { forme, bornes } = lireLAdresse(db, a);

  const deja = db.prepare("SELECT label FROM locus WHERE passage_id = ? AND system_id = ?")
    .get(a.passage, a.systeme) as { label?: unknown } | undefined;
  if (deja?.label)
    throw new AdresseDejaPrise(
      `ce passage a déjà une adresse en « ${a.systeme} » : « ${String(deja.label)} ».\n` +
      "Une adresse par système et par passage — la base le tient, et une citation " +
      "disjointe dans un même système s'écrit comme deux passages.");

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
      .run(id, a.passage, a.systeme, forme, a.libelle,
           bornes.sort_start, bornes.sort_end, a.preferee ? 1 : 0);
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return { locus: id, demise };
}

/** Une adresse telle que « Modifier » la rend : une de celles du passage, ou une neuve. */
export type AdresseVoulue = Omit<Adressage, "passage"> & { id?: string };

/** TOUTES les adresses voulues pour un passage : celles qui manquent à la liste s'en vont.
 *  Rend faux quand rien n'a changé. À appeler dans une transaction.
 *
 *  Une des adresses est la préférée, toujours — la première si on n'en désigne aucune : sans
 *  elle, la citation perdrait son repère dans les listes tout en l'ayant. */
export function poserLesAdresses(db: DatabaseSync, passage: string, voulues: readonly AdresseVoulue[]): boolean {
  const avant = db.prepare(`SELECT id, system_id, label, sort_start, sort_end, is_preferred, created_at
                              FROM locus WHERE passage_id = ? ORDER BY id`).all(passage) as Array<{
    id: string; system_id: string; label: string; sort_start: string | null; sort_end: string | null;
    is_preferred: number; created_at: string }>;
  const preferee = Math.max(voulues.findIndex((a) => a.preferee), 0);
  const vus = new Set<string>();
  const apres = voulues.map((a, i) => {
    const { forme, bornes } = lireLAdresse(db, a);
    if (!a.libelle.trim()) throw new LocusSansOrdre("une adresse sans écriture est une adresse qu'aucun rendu ne sait montrer.");
    if (vus.has(a.systeme)) throw new AdresseDejaPrise(
      `deux repères en « ${a.systeme} » : une citation n'en a qu'un par système.`);
    vus.add(a.systeme);
    const deja = avant.find((x) => x.id === a.id);
    if (a.id && !deja) throw new PassageInconnu(`le repère ${a.id} n'est pas de cette citation`);
    return { id: deja?.id ?? ulid(), system_id: a.systeme, forme, label: a.libelle.trim(), ...bornes,
             is_preferred: i === preferee ? 1 : 0, created_at: deja?.created_at ?? null };
  });
  const trace = (l: Omit<(typeof apres)[number], "forme" | "created_at">) =>
    [l.id, l.system_id, l.label, l.sort_start, l.sort_end, l.is_preferred].join("\u0000");
  if (avant.map(trace).sort().join("\n") === apres.map(trace).sort().join("\n")) return false;
  // Tout retirer puis reposer : deux adresses qui échangent leur système se heurteraient, une
  // par une, à la règle « une par système ». Rien d'autre ne pend d'un locus.
  db.prepare("DELETE FROM locus WHERE passage_id = ?").run(passage);
  const poser = db.prepare(`INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end, is_preferred, created_at)
    VALUES (?,?,?,?,?,?,?,?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')))`);
  for (const l of apres)
    poser.run(l.id, passage, l.system_id, l.forme, l.label, l.sort_start, l.sort_end, l.is_preferred, l.created_at);
  return true;
}

/** Une clé de tri, dans les rangs qu'on avait tapés : « 00000514.a » rend « 514 a ». */
const enRangs = (cle: string): string =>
  cle.replace(/~$/, "").split(".").map((c) => (/^\d{8}$/.test(c) ? String(Number(c)) : c)).join(" ");

/** Les adresses d'un passage, la préférée d'abord. Sert à MONTRER ce que le passage porte
 *  après l'ajout : une commande qui ajoute sans montrer laisse deviner. */
export function adressesDe(db: DatabaseSync, passage: string): Array<{
  id: string; systeme: string; libelle: string; preferee: boolean; tri: string | null;
  /** Ses rangs, tels qu'on les tape. Vides pour une cote ; `a` vide pour un point. */
  de: string; a: string;
}> {
  return (db.prepare(`SELECT id, system_id, label, is_preferred, sort_start, sort_end FROM locus
                       WHERE passage_id = ? ORDER BY is_preferred DESC, created_at`)
    .all(passage) as Array<{ id: string; system_id: string; label: string; is_preferred: number;
                             sort_start: string | null; sort_end: string | null }>)
    .map((l) => {
      const de = l.sort_start === null ? "" : enRangs(l.sort_start), a = l.sort_end === null ? "" : enRangs(l.sort_end);
      return { id: l.id, systeme: l.system_id, libelle: l.label, preferee: Number(l.is_preferred) === 1,
               tri: l.sort_start, de, a: a === de ? "" : a };
    });
}

// ─── ligne de commande ────────────────────────────────────────────────────────

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir, baseDemandee, rangs, lecteur, drapeau } = await import("./entree.ts");
  const { designer, expliquer } = await import("./designer.ts");

  const args = process.argv.slice(2);
  const arg = lecteur(args);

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

  const lister = drapeau(args, "liste");
  if (drapeau(args, "help") || drapeau(args, "aide")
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
      preferee: drapeau(args, "preferee"),
    });
    console.log(`adresse  ${pose.locus}`);
    if (pose.demise)
      console.log(`« ${pose.demise} » n'est plus l'adresse préférée : celle-ci l'est.`);
    console.log("");
    montrer();
  } catch (e) {
    // `RangeError` avec le type : elle vient de la lecture des rangs, où elle EST le
    // refus normal d'un intervalle impossible.
    if (!(e instanceof Refusable) && !(e instanceof RangeError)) throw e;
    console.error((e as Error).message);
    fin(1);
  }
  fin();
}
