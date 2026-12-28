// MOD-1 — tout ce qui pend d'une citation, en un seul endroit.
//
// La vérification du 22 septembre l'a montré : chaque chose rattachée à une citation se
// lisait quelque part, et aucune ne se lisait au même endroit. Les tags dans l'index
// locorum, les usages par `ranger --usages`, les cartes dans la séance, la lecture du
// moteur par `oceriser`, les autres versions par `versionner`. Le seul relevé complet
// était l'annonce de `supprimer` sans `--ecrire` — un drôle d'endroit pour consulter, et
// une invitation à effacer pour voir.
//
// Cette commande ne décide rien et n'écrit rien : elle relit, par les mêmes lectures que
// les commandes qui agissent, et les met bout à bout. Une seconde façon de lire les
// mêmes lignes aurait divergé — c'est la faute que ce dépôt répare depuis une semaine.

import type { DatabaseSync } from "node:sqlite";
import { parVersion, type Trouvee } from "./saisie.ts";
import { versionsDe } from "./versionner.ts";
import { adressesDe } from "./adresser.ts";
import { conceptsDe } from "./concepts.ts";
import { usagesDe, collection } from "./collections.ts";
import { lecture, type Lecture } from "./ocr.ts";
import { MODES } from "../memo/seance.ts";
import type { Mode } from "../memo/cartes.ts";
import { Refusable } from "../refus.ts";
import { lienSource } from "../zotero/liens.ts";

export class Introuvable extends Refusable {}

export type Vue = {
  /** La citation telle que les commandes de lecture la voient, traducteurs compris. */
  citation: Trouvee;
  role: string;
  autorite: string;
  /** L'édition a été retirée depuis : la version en est orpheline, ce qui n'est pas
   *  « sans édition ». */
  editionOrpheline: string | null;
  /** D'où le texte est venu, et — pour une annotation Zotero — ce que Zotero en disait. */
  origine: {
    de: string;
    cle: string | null;
    bibliotheque: string | null;
    annotation: {
      forme: string; provenance: string; couleur: string | null;
      /** Ce qui rouvre la source dans Zotero : le PDF à la page quand on le sait, l'item
       *  sinon. */
      lien: string;
    } | null;
  };
  /** La note du lecteur, hors du texte cité : commentaire Zotero ou note de liseuse. */
  note: string | null;
  tireeDe: string | null;
  creeeLe: string;
  modifieeLe: string;
  passage: {
    id: string;
    /** La note du lecteur sur le PASSAGE (`passage.note`), écrite dans Ibid — à ne pas
     *  confondre avec `note`, venue de Zotero ou d'une liseuse avec la version. */
    note: string | null;
    oeuvre: string | null;
    auteurs: string[];
    adresses: ReturnType<typeof adressesDe>;
    /** Toutes les versions du passage, celle-ci comprise, la base d'abord. */
    versions: ReturnType<typeof versionsDe>;
  };
  tags: string[];
  usages: Array<{ id: string; collection: string | null; claim: string | null; contexte: string | null }>;
  cartes: Array<{ id: string; mode: Mode; libelle: string; due: string; suspendue: string | null }>;
  lecture: Lecture | null;
  /** Les versions tirées de celle-ci — ce qui la retient si on voulait la supprimer. */
  derivees: Array<{ id: string; role: string; langue: string }>;
};

export function voir(db: DatabaseSync, version: string): Vue {
  const citation = parVersion(db, version);
  if (!citation) throw new Introuvable(`aucune citation ne porte l'identifiant ${version}`);
  const l = db.prepare(`
    SELECT v.role, v.authority, v.origin, v.origin_key, v.origin_scope, v.derived_from_id,
           v.edition_orphaned_at, v.created_at, v.updated_at,
           w.title AS oeuvre, p.id AS passage, p.note AS note_passage
      FROM text_version v
      JOIN passage p ON p.id = v.passage_id
 LEFT JOIN work w ON w.id = p.work_id
     WHERE v.id = ?`).get(version) as Record<string, unknown>;
  const passage = String(l.passage);
  const annotation = db.prepare(
    `SELECT forme, provenance, couleur, position_json, piece, piece_format, commentaire
       FROM zotero_annotation WHERE version_id = ?`)
    .get(version) as Record<string, unknown> | undefined;
  // La note du lecteur — commentaire Zotero ou note de liseuse — était gardée et montrée
  // nulle part : la passe des liseuses demandait qu'elle soit visible, et `voir` est
  // l'endroit qui dit « tout ce qui pend d'une citation ».
  const liseuse = db.prepare(`SELECT note FROM reader_highlight WHERE version_id = ?`)
    .get(version) as { note?: unknown } | undefined;
  const nul = (v: unknown) => (v === null || v === undefined ? null : String(v));

  // Les trois tables d'ancrage, une par famille de mode. Une carte ne peut figurer que
  // dans une seule : l'union est une liste de cartes, sans doublon.
  const cartes = (db.prepare(`
    SELECT c.id, c.mode, c.due_at, c.suspended_reason FROM card c
     WHERE c.id IN (SELECT card_id FROM card_cloze WHERE version_id = ?)
        OR c.id IN (SELECT card_id FROM card_source WHERE version_id = ?)
        OR c.id IN (SELECT card_id FROM card_confrontation WHERE version_a_id = ? OR version_b_id = ?)
     ORDER BY c.due_at`).all(version, version, version, version) as Record<string, unknown>[])
    .map((c) => ({
      id: String(c.id), mode: String(c.mode) as Mode, libelle: MODES[String(c.mode) as Mode],
      due: String(c.due_at), suspendue: nul(c.suspended_reason),
    }));

  return {
    citation,
    role: String(l.role), autorite: String(l.authority),
    editionOrpheline: nul(l.edition_orphaned_at),
    origine: {
      de: String(l.origin), cle: nul(l.origin_key),
      bibliotheque: l.origin_scope ? String(l.origin_scope) : null,
      annotation: annotation
        ? { forme: String(annotation.forme), provenance: String(annotation.provenance),
            couleur: nul(annotation.couleur),
            lien: lienSource(String(l.origin_key ?? ""),
              annotation.piece ? { cle: String(annotation.piece), format: nul(annotation.piece_format) } : null,
              nul(annotation.position_json)) }
        : null,
    },
    note: nul(annotation?.commentaire ?? liseuse?.note),
    tireeDe: nul(l.derived_from_id),
    creeeLe: String(l.created_at), modifieeLe: String(l.updated_at),
    passage: {
      id: passage,
      note: nul(l.note_passage),
      oeuvre: nul(l.oeuvre),
      auteurs: (db.prepare(`
        SELECT pe.name AS nom FROM work_creator wc
          JOIN person pe ON pe.id = wc.person_id
          JOIN passage p ON p.work_id = wc.work_id
         WHERE p.id = ? AND wc.role = 'author' ORDER BY wc.rank`).all(passage) as Array<{ nom: string }>)
        .map((x) => String(x.nom)),
      adresses: adressesDe(db, passage),
      versions: versionsDe(db, passage),
    },
    tags: conceptsDe(db, passage).map((c) => c.label),
    usages: usagesDe(db, passage).map((u) => ({
      id: u.id, claim: u.claim, contexte: u.contexte,
      collection: u.collection ? collection(db, u.collection).label : null,
    })),
    cartes,
    lecture: lecture(db, version),
    derivees: (db.prepare(
      "SELECT id, role, language FROM text_version WHERE derived_from_id = ? ORDER BY created_at")
      .all(version) as Record<string, unknown>[])
      .map((d) => ({ id: String(d.id), role: String(d.role), langue: String(d.language) })),
  };
}

// ─── ligne de commande ────────────────────────────────────────────────────────

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir, baseDemandee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } =
    await import("./entree.ts");
  const { designer, expliquer } = await import("./designer.ts");
  const { annoncerLocator } = await import("../rendu/formes.ts");

  const args = process.argv.slice(2);
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "trouve", "version", "help", "aide"],
    "la commande aurait montré une autre citation que celle qu'on désigne.");
  const arg = lecteur(args);

  if (drapeau(args, "help") || drapeau(args, "aide") || (!arg("trouve") && !arg("version"))) {
    console.error(
      "usage : voir --trouve \"mots\"\n" +
      "        voir --version IDENTIFIANT\n\n" +
      "  Tout ce qui pend d'une citation, en un seul endroit : ses versions, ses adresses,\n" +
      "  ses tags, ses usages, ses cartes, sa lecture de moteur, son origine. Rien n'est\n" +
      "  écrit. C'est ce que `supprimer` annonce, sans avoir à menacer de supprimer.\n\n" +
      "  --base FICHIER   défaut : ibid.db");
    process.exit(2);
  }

  const db = baseOuSortir(baseDemandee(arg("base")));
  migrer(db);
  const fin = (code = 0) => { db.close(); process.exit(code); };

  let d;
  try { d = designer(db, { trouve: arg("trouve"), version: arg("version") },
                     (m) => console.error(`${m}\n`)); }
  catch (e) { console.error(expliquer(e)); fin(1); }
  const v = voir(db, d!.version);
  const t = v.citation;
  const court = (s: string, n = 60) => `${s.slice(0, n)}${s.length > n ? "…" : ""}`;
  const jour = (iso: string) => iso.slice(0, 10);

  // La même première ligne que `trouver`, pour que la citation se reconnaisse d'une
  // commande à l'autre ; puis une ligne par chose rattachée, et seulement si elle
  // existe — sauf les usages et les cartes, dont l'absence se dit, parce que c'est
  // elle qu'on vient souvent vérifier avant de supprimer.
  const situation = [t.traducteurs.length ? `trad. ${t.traducteurs.join(", ")}` : null,
                     t.adresse, t.locator ? annoncerLocator(t.locator, t.typeLocator) : null,
                     t.lecture ? annoncerLocator(t.lecture.locator, t.lecture.type) : null]
    .filter(Boolean).join(", ");
  const marque = t.aVerifier ? ` · à vérifier${t.moteur ? ` (${t.moteur})` : ""}` : "";
  const lignes = [
    t.texte,
    `  — ${t.source ?? "source non identifiée"}${situation ? ` · ${situation}` : ""}${marque} [${t.langue}]`,
    "",
    `rôle       ${v.role} (${v.autorite})${v.tireeDe ? `, tirée de ${v.tireeDe}` : ""}`,
    ...(v.editionOrpheline ? [`           édition retirée le ${jour(v.editionOrpheline)} — orpheline`] : []),
    ...(v.passage.oeuvre
      ? [`œuvre      ${v.passage.oeuvre}${v.passage.auteurs.length ? ` — ${v.passage.auteurs.join(", ")}` : ""}`]
      : []),
    `adresses   ${v.passage.adresses.length
      ? v.passage.adresses.map((a) => `${a.libelle} [${a.systeme}]${a.preferee ? " ★" : ""}`).join(" · ")
      : "aucune"}`,
    `versions   ${v.passage.versions.length} sur ce passage :`,
    ...v.passage.versions.map((x) =>
      `  ${x.base ? "★" : " "} ${x.id === t.version ? "▸" : " "} ${x.langue.padEnd(4)} ${x.role.padEnd(15)} ` +
      `${court(x.texte, 40)}${x.traducteurs.length ? `  — trad. ${x.traducteurs.join(", ")}` : ""}`),
    ...(v.derivees.length
      ? [`dérivées   ${v.derivees.map((x) => `${x.id} (${x.role}, ${x.langue})`).join(" · ")}`]
      : []),
    ...(v.tags.length ? [`tags       ${v.tags.join(", ")}`] : []),
    v.usages.length
      ? `usages     ${v.usages.length} :`
      : "usages     aucun — la citation se supprime sans rien retenir",
    ...v.usages.map((u) =>
      `  ${u.id}  [${u.collection ?? "détaché"}] ${u.claim ?? "— sans claim"}${u.contexte ? `  (${u.contexte})` : ""}`),
    v.cartes.length ? `cartes     ${v.cartes.length} :` : "cartes     aucune",
    ...v.cartes.map((c) =>
      `  ${c.id}  ${c.libelle}${c.suspendue ? `  — suspendue (${c.suspendue})` : `  — due le ${jour(c.due)}`}`),
    ...(v.lecture
      ? [`lecture    ${v.lecture.moteur} ${v.lecture.versionMoteur}` +
         `${v.lecture.confiance !== null ? `, confiance ${v.lecture.confiance}` : ""}` +
         `${v.lecture.relueLe ? `, relue le ${jour(v.lecture.relueLe)} (${v.lecture.relecture})` : ", à vérifier"}`]
      : []),
    ...(v.origine.de !== "manual"
      ? [`origine    ${v.origine.de}${v.origine.cle ? ` ${v.origine.cle}` : ""}` +
         `${v.origine.bibliotheque ? ` (bibliothèque ${v.origine.bibliotheque})` : ""}` +
         `${v.origine.annotation ? ` · ${v.origine.annotation.forme}, provenance ${v.origine.annotation.provenance}` : ""}`,
         ...(v.origine.annotation ? [`source     ${v.origine.annotation.lien}`] : [])]
      : []),
    ...(v.note ? [`note       ${v.note.split("\n").join("\n           ")}`] : []),
    "",
    `version    ${t.version}   créée le ${jour(v.creeeLe)}${v.modifieeLe !== v.creeeLe ? `, modifiée le ${jour(v.modifieeLe)}` : ""}`,
    `passage    ${v.passage.id}`,
  ];
  console.log(lignes.join("\n"));
  fin();
}
