// MEM-1 — les cartes : les créer, les lire, y répondre.
//
// Ce module est la couture entre l'ordonnanceur, qui ne connaît que six nombres, et la
// base, qui connaît des citations. Il ne décide rien de ce qui s'affiche : monter un
// recto est l'affaire d'une coque, et ce fichier lui donne de quoi le faire.
//
// Une règle traverse tout : la carte et sa liaison naissent dans la MÊME transaction.
// SQLite ne sait pas exiger qu'une carte de mode `cloze` ait sa ligne de `card_cloze` —
// un sous-type obligatoire ne s'exprime pas par une clé étrangère — donc la garantie
// vit ici, dans le seul chemin d'écriture, et `cartesSansAncrage()` existe pour dire si
// un chemin futur l'oubliait.

import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { ulid } from "../modele/id.ts";
import { commencer } from "../modele/transaction.ts";
import { Refusable } from "../refus.ts";
import { reviser, carteNeuve, joursEcoules, REGLAGE_DEFAUT,
         type Carte, type Note, type Reglage } from "./fsrs.ts";

export type Mode = "cloze" | "claim_to_quote" | "quote_to_source" | "source_to_quote"
                 | "version_confrontation";

export class Introuvable extends Refusable {}
export class MasqueInvalide extends Refusable {}
export class CarteSansAncrage extends Refusable {}
export class MasqueAReprendre extends Refusable {}

/** L'empreinte d'un `text_raw`. Sa seule fonction est de DÉMENTIR : un masque dont
 *  l'empreinte ne correspond plus au texte ne pointe plus sur les mots qu'il masquait. */
export const empreinte = (texte: string): string =>
  createHash("sha256").update(texte, "utf8").digest("hex");

/** Un intervalle de masque, en POINTS DE CODE, borne haute exclue. */
export type Trou = { debut: number; fin: number };

/** Refuse un masque plutôt que de le poser de travers. Un trou qui déborde, qui se
 *  chevauche avec le suivant ou qui est vide ne produit pas d'erreur à la révision : il
 *  produit une carte qui interroge autre chose que ce qu'on croyait. */
export function verifierMasque(trous: readonly Trou[], texte: string): void {
  if (!trous.length) throw new MasqueInvalide("un masque sans trou n'est pas un masque");
  const n = [...texte].length;
  let precedent = -1;
  for (const t of trous) {
    if (!Number.isInteger(t.debut) || !Number.isInteger(t.fin))
      throw new MasqueInvalide(`bornes non entières : [${t.debut}, ${t.fin}[`);
    if (t.fin <= t.debut)
      throw new MasqueInvalide(`trou vide ou inversé : [${t.debut}, ${t.fin}[`);
    if (t.debut < 0 || t.fin > n)
      throw new MasqueInvalide(
        `trou [${t.debut}, ${t.fin}[ hors du texte, qui fait ${n} caractères`);
    if (t.debut < precedent)
      throw new MasqueInvalide(
        `les trous doivent être ordonnés et disjoints : [${t.debut}, ${t.fin}[ chevauche le précédent`);
    precedent = t.fin;
  }
}

const texteDeVersion = (db: DatabaseSync, version: string): string => {
  const l = db.prepare("SELECT text_raw FROM text_version WHERE id = ?").get(version) as
    { text_raw?: string } | undefined;
  if (l?.text_raw === undefined)
    throw new Introuvable(`aucune citation ne porte l'identifiant ${version}`);
  return l.text_raw;
};

function enTransaction<T>(db: DatabaseSync, f: () => T): T {
  const transaction = commencer(db);
  try { const r = f(); transaction.valider(); return r; }
  catch (e) { transaction.annuler(); throw e; }
}

const INSERT_CARTE = `INSERT INTO card (id, mode, state, step, stability, difficulty,
                                        due_at, reviewed_at)
                      VALUES (?, ?, 'learning', 0, NULL, NULL, ?, NULL)`;

/** Une carte de texte à trous. L'empreinte du texte est posée ICI, au moment où le
 *  masque est posé : c'est elle qui rendra la péremption lisible. */
export function creerCloze(db: DatabaseSync, version: string, trous: readonly Trou[],
                           maintenant: Date = new Date()): string {
  const texte = texteDeVersion(db, version);
  verifierMasque(trous, texte);
  const id = ulid();
  return enTransaction(db, () => {
    db.prepare(INSERT_CARTE).run(id, "cloze", maintenant.toISOString());
    db.prepare(`INSERT INTO card_cloze (card_id, mode, version_id, mask, text_fingerprint)
                VALUES (?, 'cloze', ?, ?, ?)`)
      .run(id, version, JSON.stringify(trous), empreinte(texte));
    return id;
  });
}

/** Le thème au recto. Refusé si l'usage n'a pas de `claim` : il n'y aurait rien à
 *  demander, et une carte muette est pire qu'une carte absente. */
export function creerClaim(db: DatabaseSync, usage: string,
                           maintenant: Date = new Date()): string {
  const l = db.prepare("SELECT claim FROM passage_use WHERE id = ?").get(usage) as
    { claim?: string | null } | undefined;
  if (l === undefined) throw new Introuvable(`aucun usage ne porte l'identifiant ${usage}`);
  if (!l.claim?.trim())
    throw new Introuvable(
      `l'usage ${usage} ne formule aucun thème : il n'y a rien à demander au recto`);
  const id = ulid();
  return enTransaction(db, () => {
    db.prepare(INSERT_CARTE).run(id, "claim_to_quote", maintenant.toISOString());
    db.prepare("INSERT INTO card_claim (card_id, mode, use_id) VALUES (?, 'claim_to_quote', ?)")
      .run(id, usage);
    return id;
  });
}

/** Les deux sens de la source. Deux cartes distinctes, avec chacune son état : savoir
 *  d'où vient une phrase et savoir ce que dit un passage ne s'apprennent pas ensemble. */
export function creerSource(db: DatabaseSync, version: string,
                            sens: "quote_to_source" | "source_to_quote",
                            maintenant: Date = new Date()): string {
  texteDeVersion(db, version);
  const id = ulid();
  return enTransaction(db, () => {
    db.prepare(INSERT_CARTE).run(id, sens, maintenant.toISOString());
    db.prepare("INSERT INTO card_source (card_id, mode, version_id) VALUES (?, ?, ?)")
      .run(id, sens, version);
    return id;
  });
}

/** Une version contre une autre. Le passage n'est pas un paramètre : il se LIT des deux
 *  versions, et la base refuse si elles n'en partagent pas un. */
export function creerConfrontation(db: DatabaseSync, versionA: string, versionB: string,
                                   maintenant: Date = new Date()): string {
  if (versionA === versionB)
    throw new Introuvable("une version ne se confronte pas à elle-même");
  const passageDe = (v: string): string => {
    const l = db.prepare("SELECT passage_id FROM text_version WHERE id = ?").get(v) as
      { passage_id?: string } | undefined;
    if (l?.passage_id === undefined)
      throw new Introuvable(`aucune citation ne porte l'identifiant ${v}`);
    return l.passage_id;
  };
  const passage = passageDe(versionA);
  if (passage !== passageDe(versionB))
    throw new Introuvable(
      "une confrontation ne se fait qu'entre deux versions du même passage");
  const id = ulid();
  return enTransaction(db, () => {
    db.prepare(INSERT_CARTE).run(id, "version_confrontation", maintenant.toISOString());
    db.prepare(`INSERT INTO card_confrontation
                (card_id, mode, passage_id, version_a_id, version_b_id)
                VALUES (?, 'version_confrontation', ?, ?, ?)`)
      .run(id, passage, versionA, versionB);
    return id;
  });
}

export type Fiche = {
  id: string; mode: Mode; etat: Carte;
  suspendue: { le: string; raison: string } | null;
};

const enFiche = (l: Record<string, unknown>): Fiche => ({
  id: String(l.id),
  mode: String(l.mode) as Mode,
  etat: {
    state: String(l.state) as Carte["state"],
    step: l.step === null ? null : Number(l.step),
    stability: l.stability === null ? null : Number(l.stability),
    difficulty: l.difficulty === null ? null : Number(l.difficulty),
    due_at: new Date(String(l.due_at)),
    reviewed_at: l.reviewed_at === null ? null : new Date(String(l.reviewed_at)),
  },
  suspendue: l.suspended_at === null
    ? null
    : { le: String(l.suspended_at), raison: String(l.suspended_reason) },
});

const COLONNES = `SELECT id, mode, state, step, stability, difficulty, due_at, reviewed_at,
                         suspended_at, suspended_reason FROM card`;

export function lire(db: DatabaseSync, carte: string): Fiche {
  const l = db.prepare(`${COLONNES} WHERE id = ?`).get(carte) as Record<string, unknown> | undefined;
  if (!l) throw new Introuvable(`aucune carte ne porte l'identifiant ${carte}`);
  return enFiche(l);
}

/** Ce qui est dû. L'index partiel `card_du` est fait pour cette requête exactement :
 *  elle ne parcourt ni les suspendues ni ce qui n'est pas encore échu.
 *
 *  `limite` est obligatoire et c'est délibéré : une séance est bornée, et un appelant
 *  qui demande « tout » sur dix mille cartes n'en affichera jamais dix mille. */
export function dues(db: DatabaseSync, maintenant: Date, limite: number,
                     filtre?: Mode | Filtre): Fiche[] {
  const f = leFiltre(filtre);
  const sql = `${COLONNES} WHERE suspended_at IS NULL AND due_at <= ?${f.sql} ORDER BY due_at LIMIT ?`;
  return db.prepare(sql).all(...[maintenant.toISOString(), ...f.args, limite] as never[])
    .map((l) => enFiche(l as Record<string, unknown>));
}

export function compterDues(db: DatabaseSync, maintenant: Date, filtre?: Mode | Filtre): number {
  const f = leFiltre(filtre);
  const sql = `SELECT count(*) AS n FROM card WHERE suspended_at IS NULL AND due_at <= ?${f.sql}`;
  return Number((db.prepare(sql).get(...[maintenant.toISOString(), ...f.args] as never[]) as { n: number }).n);
}

/** Ce qui restreint une séance : un mode, un travail, ou les deux.
 *
 *  Une carte est « dans un travail » quand le passage qu'elle interroge y est cité — par
 *  n'importe lequel de ses usages. Une carte de thème, elle, est l'usage même : elle n'est
 *  dans le travail que si CET usage y est. Un même passage cité dans deux chapitres fait
 *  donc réviser son texte dans les deux, et le thème de chacun dans le sien. */
export type Filtre = { mode?: Mode; travail?: string };

const DANS_LE_TRAVAIL = `
  id IN (
    SELECT cc.card_id FROM card_cloze cc JOIN text_version v ON v.id = cc.version_id
      JOIN passage_use u ON u.passage_id = v.passage_id WHERE u.collection_id = ?
    UNION SELECT cs.card_id FROM card_source cs JOIN text_version v ON v.id = cs.version_id
      JOIN passage_use u ON u.passage_id = v.passage_id WHERE u.collection_id = ?
    UNION SELECT cl.card_id FROM card_claim cl JOIN passage_use u ON u.id = cl.use_id
      WHERE u.collection_id = ?
    UNION SELECT cf.card_id FROM card_confrontation cf
      JOIN passage_use u ON u.passage_id = cf.passage_id WHERE u.collection_id = ?)`;

function leFiltre(filtre?: Mode | Filtre): { sql: string; args: string[] } {
  const f: Filtre = typeof filtre === "string" ? { mode: filtre } : filtre ?? {};
  const sql: string[] = [], args: string[] = [];
  if (f.mode) { sql.push(" AND mode = ?"); args.push(f.mode); }
  if (f.travail) { sql.push(` AND ${DANS_LE_TRAVAIL}`); args.push(f.travail, f.travail, f.travail, f.travail); }
  return { sql: sql.join(""), args };
}

/** La prochaine carte qui tombera, après `maintenant` : ce que la fin de séance annonce.
 *  Les suspendues n'y sont pas — elles ne tomberont pas tant qu'on ne les reprend pas. */
export function prochaineEcheance(db: DatabaseSync, maintenant: Date, filtre?: Mode | Filtre): Fiche | null {
  const f = leFiltre(filtre);
  const l = db.prepare(`${COLONNES} WHERE suspended_at IS NULL AND due_at > ?${f.sql} ORDER BY due_at LIMIT 1`)
    .get(...[maintenant.toISOString(), ...f.args] as never[]) as Record<string, unknown> | undefined;
  return l ? enFiche(l) : null;
}

/** Le passage qu'une carte interroge, quel que soit son mode.
 *  Quatre `?` et non `?1` répété : node:sqlite 22.18 refuse ce dernier (voir ocr.ts). */
export function passageDeLaCarte(db: DatabaseSync, carte: string): string | null {
  const l = db.prepare(`
    SELECT v.passage_id AS p FROM card_cloze c JOIN text_version v ON v.id = c.version_id WHERE c.card_id = ?
    UNION ALL SELECT v.passage_id FROM card_source c JOIN text_version v ON v.id = c.version_id WHERE c.card_id = ?
    UNION ALL SELECT u.passage_id FROM card_claim c JOIN passage_use u ON u.id = c.use_id WHERE c.card_id = ?
    UNION ALL SELECT passage_id FROM card_confrontation WHERE card_id = ?
    LIMIT 1`).get(carte, carte, carte, carte) as { p?: string } | undefined;
  return l?.p ?? null;
}

/** Répondre. L'état de la carte et la ligne de journal s'écrivent ensemble : les deux
 *  tiennent, ou aucune. C'est ce qui fait qu'une séance interrompue ne perd pas la
 *  réponse qu'on venait de donner. */
export function repondre(db: DatabaseSync, carte: string, note: Note, maintenant: Date,
                         reglage: Reglage = REGLAGE_DEFAUT, dureeMs?: number): Fiche {
  const avant = lire(db, carte);
  if (avant.suspendue)
    throw new Introuvable(
      `la carte ${carte} est en attente (${avant.suspendue.raison}) : elle ne se révise pas`);
  const apres = reviser(avant.etat, note, maintenant, reglage);
  // Le MÊME compte que celui qui a servi au calcul, et non une seconde copie de la
  // formule : le journal doit raconter la même histoire que l'ordonnanceur, sans quoi
  // une réoptimisation future serait fausse sans que rien ne le signale.
  const ecoules = avant.etat.reviewed_at === null
    ? null : joursEcoules(avant.etat.reviewed_at, maintenant);

  return enTransaction(db, () => {
    db.prepare(`UPDATE card SET state = ?, step = ?, stability = ?, difficulty = ?,
                                due_at = ?, reviewed_at = ? WHERE id = ?`)
      .run(apres.state, apres.step, apres.stability, apres.difficulty,
           apres.due_at.toISOString(), apres.reviewed_at!.toISOString(), carte);
    db.prepare(`INSERT INTO card_review
                (id, card_id, mode, rating, reviewed_at, state, stability, difficulty,
                 elapsed_days, duration_ms)
                VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(ulid(), carte, avant.mode, note, maintenant.toISOString(), apres.state,
           apres.stability, apres.difficulty, ecoules, dureeMs ?? null);
    return { id: carte, mode: avant.mode, etat: apres, suspendue: null };
  });
}

/** Met une carte de côté à la main, ou la reprend. La péremption d'un masque, elle, est
 *  posée par la base — voir le déclencheur `card_cloze_perime`. */
export function suspendre(db: DatabaseSync, carte: string): boolean {
  const n = db.prepare(`UPDATE card SET suspended_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
                                        suspended_reason = 'manual'
                         WHERE id = ? AND suspended_at IS NULL`).run(carte).changes;
  return Number(n) > 0;
}

/** Reprendre une carte dont le masque avait péri suppose que le masque a été refait :
 *  l'empreinte est donc reposée sur le texte courant. Sans ça, la carte reviendrait en
 *  séance avec exactement le masque qui avait été déclaré faux. */
export function reprendre(db: DatabaseSync, carte: string): boolean {
  return enTransaction(db, () => {
    const fiche = lire(db, carte);
    if (!fiche.suspendue) return false;
    // Le contrôle porte sur l'ANCRAGE, pas sur la raison de la mise à l'écart. Il a
    // d'abord été écrit à l'envers — « si la raison est mask_stale » — et une carte mise
    // de côté à la main, dont le texte changeait pendant ce temps, revenait en séance
    // avec un masque posé sur un texte qui n'existait plus. Une carte à trous se
    // revérifie toujours ; les autres n'ont rien à revérifier.
    const l = db.prepare(`SELECT c.mask, c.text_fingerprint, v.text_raw FROM card_cloze c
                            JOIN text_version v ON v.id = c.version_id
                           WHERE c.card_id = ?`).get(carte) as
      { mask?: string; text_fingerprint?: string; text_raw?: string } | undefined;
    if (l) {
      if (!l.mask || l.text_raw === undefined)
        throw new CarteSansAncrage(`la carte ${carte} n'a pas de masque à reprendre`);
      // Et l'on ne repose PAS l'empreinte au passage, ce qui était la première version et
      // qui était faux. Un masque dont le texte a changé tient encore dans le texte neuf
      // huit fois sur dix — il est simplement posé ailleurs. Reposer l'empreinte aurait
      // donc rendu la carte active avec un masque qui ne masque plus rien de voulu :
      // l'invalidation silencieuse, obtenue par la fonction chargée de l'empêcher.
      // Un masque périmé se REFAIT ; il ne se reprend pas.
      if (empreinte(l.text_raw) !== l.text_fingerprint)
        throw new MasqueAReprendre(
          `le texte de la carte ${carte} a changé depuis que son masque a été posé.\n` +
          "Le masque ne peut pas se replacer tout seul : les mots ont bougé. Le refaire " +
          "sur le\ntexte d'aujourd'hui, et la carte repart avec.");
      verifierMasque(JSON.parse(l.mask) as Trou[], l.text_raw);
    }
    db.prepare("UPDATE card SET suspended_at = NULL, suspended_reason = NULL WHERE id = ?")
      .run(carte);
    return true;
  });
}

/** Refaire le masque d'une carte, et la remettre en jeu.
 *
 *  C'est le geste que la péremption appelle : les mots ont bougé, on les redésigne sur le
 *  texte d'aujourd'hui. L'état FSRS ne bouge PAS — la carte a déjà une histoire, et ce
 *  n'est pas la même chose de redécouper un trou que de recommencer à apprendre. */
export function refaireMasque(db: DatabaseSync, carte: string,
                              trous: readonly Trou[]): void {
  return enTransaction(db, () => {
    const l = db.prepare(`SELECT v.id AS version, v.text_raw FROM card_cloze c
                            JOIN text_version v ON v.id = c.version_id
                           WHERE c.card_id = ?`).get(carte) as
      { version?: string; text_raw?: string } | undefined;
    if (!l?.version || l.text_raw === undefined)
      throw new CarteSansAncrage(`la carte ${carte} n'est pas un texte à trous`);
    verifierMasque(trous, l.text_raw);
    db.prepare("UPDATE card_cloze SET mask = ?, text_fingerprint = ? WHERE card_id = ?")
      .run(JSON.stringify(trous), empreinte(l.text_raw), carte);
    db.prepare(`UPDATE card SET suspended_at = NULL, suspended_reason = NULL
                 WHERE id = ? AND suspended_reason = 'mask_stale'`).run(carte);
  });
}

/** Les cartes qui n'ont pas de liaison — donc rien à interroger.
 *
 *  C'est le contrôle que SQLite ne sait pas faire tenir par une contrainte. Il doit
 *  toujours rendre une liste vide ; le jour où il ne le fait plus, c'est qu'un chemin
 *  d'écriture a écrit une carte sans son ancrage. */
export function cartesSansAncrage(db: DatabaseSync): string[] {
  return db.prepare(`
    SELECT id FROM card WHERE id NOT IN (
      SELECT card_id FROM card_cloze
      UNION ALL SELECT card_id FROM card_claim
      UNION ALL SELECT card_id FROM card_source
      UNION ALL SELECT card_id FROM card_confrontation)`)
    .all().map((l) => String((l as { id: unknown }).id));
}

/** Le masque d'une carte, et l'état de son empreinte. L'empreinte est recalculée à la
 *  lecture : le déclencheur suspend, mais ce contrôle-ci DÉMENTIT — il attrape un
 *  chemin d'écriture qui aurait contourné le déclencheur. */
export function masque(db: DatabaseSync, carte: string):
    { version: string; trous: Trou[]; texte: string; perime: boolean } {
  const l = db.prepare(`SELECT c.version_id, c.mask, c.text_fingerprint, v.text_raw
                          FROM card_cloze c JOIN text_version v ON v.id = c.version_id
                         WHERE c.card_id = ?`).get(carte) as Record<string, unknown> | undefined;
  if (!l) throw new CarteSansAncrage(`la carte ${carte} n'est pas un texte à trous`);
  const texte = String(l.text_raw);
  return {
    version: String(l.version_id),
    trous: JSON.parse(String(l.mask)) as Trou[],
    texte,
    perime: empreinte(texte) !== String(l.text_fingerprint),
  };
}
