// IMP-1 — écrire des surlignages de liseuse comme des citations.
//
// Un seul chemin d'écriture pour Kindle et Kobo : ce qui diffère entre eux est la LECTURE
// du fichier, qui vit dans `kindle.ts` et `kobo.ts`. Ce qui suit est commun, et c'est là
// que se tiennent les garanties de la fiche :
//
//   · rien n'est écrit sans `ecrire` — le défaut annonce, comme l'import Zotero ;
//   · aucun fichier source n'est touché : ce module ne reçoit que des valeurs ;
//   · l'identité est `(file_import, portée, clé)`, et la portée nomme l'APPAREIL : deux
//     appareils dont les clés se rencontreraient donnent deux citations, jamais une
//     écrasée ;
//   · une réimportation ne crée aucun doublon, et ne retire rien — un surlignage effacé
//     de l'appareil laisse sa citation en place (invariant 5) ;
//   · une citation corrigée ICI depuis le dernier import est gardée telle quelle : le
//     texte de l'appareil ne la remplace que si elle n'a pas bougé. La mécanique de ZOT-2 ;
//   · la note du lecteur reste à côté, dans `reader_highlight`, jamais dans `text_raw` ;
//   · un ouvrage donne UNE édition, nommée par son titre, reprise si elle existe déjà.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "../modele/id.ts";
import { plier, REGLE_VERSION } from "../typo/regles.ts";
import { commencer } from "../modele/transaction.ts";
import { editionDeLibelle, nommerEdition } from "../modele/editions.ts";
import { plainteDeLangue } from "../typo/langue.ts";

export type Appareil = "kindle" | "kobo" | "apple_books";

/** Un surlignage, tel que la lecture d'un fichier le rend — quel que soit l'appareil. */
export type Surlignage = {
  cle: string;
  ouvrage: string;
  texte: string;
  note: string | null;
  langue: string | null;
  page: string | null;
  emplacement: string | null;
  position: string | null;
  ajouteLe: string | null;
};

export type RapportLiseuse = {
  surlignages: number;
  nouveaux: number;
  inchanges: number;
  majes: number;
  /** Corrigés ici depuis le dernier import : le texte local est gardé. */
  preserves: number;
  /** Supprimés ici depuis : écartés, ils ne reviennent pas. */
  ecartes: number;
  notes: number;
  ouvrages: { total: number; nouveaux: string[] };
  /** Les ouvrages dont le titre ressemble à une notice venue de Zotero. Signalés, jamais
   *  rapprochés : le rapprochement est un geste, et la fiche le dit. */
  connusDeZotero: Array<{ ouvrage: string; notice: string }>;
  ecrit: boolean;
};

/** Le titre sans l'auteur que Kindle met entre parenthèses à la fin. */
const titreNu = (ouvrage: string) => ouvrage.replace(/\s*\([^()]*\)\s*$/, "").trim();

export function portee(appareil: Appareil, nom: string): string {
  return `${appareil}:${nom.trim() || appareil}`;
}

export function ecrireSurlignages(
  db: DatabaseSync, appareil: Appareil, laPortee: string, liste: readonly Surlignage[],
  o: { ecrire: boolean; langueParDefaut: string },
): RapportLiseuse {
  const r: RapportLiseuse = {
    surlignages: liste.length, nouveaux: 0, inchanges: 0, majes: 0, preserves: 0, ecartes: 0, notes: 0,
    ouvrages: { total: 0, nouveaux: [] }, connusDeZotero: [], ecrit: o.ecrire,
  };

  const existante = db.prepare(`
    SELECT v.id, v.text_raw AS local, rh.texte_importe AS base
      FROM text_version v LEFT JOIN reader_highlight rh ON rh.version_id = v.id
     WHERE v.origin = 'file_import' AND v.origin_scope = ? AND v.origin_key = ?`);
  const zotero = db.prepare(
    "SELECT label FROM edition WHERE zotero_item_key IS NOT NULL").all()
    .map((l) => String((l as { label: unknown }).label));

  const ecartes = surlignagesEcartes(db, laPortee);
  const ouvrages = [...new Set(liste.filter((s) => !ecartes.has(s.cle)).map((s) => s.ouvrage))];
  r.ouvrages.total = ouvrages.length;
  for (const ouv of ouvrages) {
    if (!editionDeLibelle(db, ouv)) r.ouvrages.nouveaux.push(ouv);
    const nu = plier(titreNu(ouv));
    // Un titre trop court ressemble à tout : « Odes » est dans trop de notices pour dire
    // quoi que ce soit. Huit caractères pliés, et on se tait en deçà.
    const notice = nu.length >= 8 ? zotero.find((l) => plier(l).includes(nu)) : undefined;
    if (notice) r.connusDeZotero.push({ ouvrage: ouv, notice });
  }

  const transaction = o.ecrire ? commencer(db) : null;
  try {
    const editions = new Map<string, string>();
    for (const s of liste) {
      // Supprimé ici exprès : on ne le recrée pas. Compté, pour que l'annonce dise
      // pourquoi le fichier porte plus de surlignages que la base n'en reçoit.
      if (ecartes.has(s.cle)) { r.ecartes++; continue; }
      if (s.note) r.notes++;
      const vue = existante.get(laPortee, s.cle) as { id?: string; local?: string; base?: string | null } | undefined;
      let issue: "nouveau" | "inchange" | "maj" | "preserve";
      if (!vue?.id) issue = "nouveau";
      else if (vue.local === s.texte) issue = "inchange";
      else if (vue.base === null || vue.base === undefined || vue.local === vue.base) issue = "maj";
      else issue = "preserve";
      r[issue === "nouveau" ? "nouveaux" : issue === "inchange" ? "inchanges" : issue === "maj" ? "majes" : "preserves"]++;
      if (!o.ecrire) continue;

      let edition = editions.get(s.ouvrage);
      if (!edition) { edition = nommerEdition(db, s.ouvrage); editions.set(s.ouvrage, edition); }
      const texte = issue === "preserve" ? vue!.local! : s.texte;
      const locator = appareil === "kindle" ? (s.emplacement ?? s.page) : s.page;
      const kind = !locator ? null : appareil === "kindle" && s.emplacement ? "kindle_location" : "page";

      let version: string;
      if (vue?.id) {
        version = vue.id;
        // Une lecture qui ne dit pas la position ne l'efface pas : le carnet de l'appli
        // Kindle et le `My Clippings.txt` décrivent le même surlignage, et l'un peut ne
        // porter que ce que l'autre tait.
        db.prepare(`UPDATE text_version SET text_raw = ?,
                       locator = COALESCE(?, locator),
                       locator_kind = CASE WHEN ? IS NULL THEN locator_kind ELSE ? END
                     WHERE id = ?`).run(texte, locator, locator, kind, version);
      } else {
        version = ulid();
        const passage = ulid();
        db.prepare("INSERT INTO passage (id, work_id) VALUES (?, (SELECT work_id FROM edition WHERE id = ?))")
          .run(passage, edition);
        db.prepare(`INSERT INTO text_version
                    (id, passage_id, role, language, text_raw, authority, origin, origin_key,
                     origin_scope, edition_id, locator, locator_kind, is_base)
                    VALUES (?,?,'original',?,?,'published','file_import',?,?,?,?,?,1)`)
          .run(version, passage, s.langue && !plainteDeLangue(s.langue) ? s.langue : o.langueParDefaut,
               texte, s.cle, laPortee,
               edition, locator, kind);
      }
      db.prepare(`INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)
                  ON CONFLICT (version_id) DO UPDATE SET fold_key = excluded.fold_key,
                    rule_version = excluded.rule_version,
                    computed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
        .run(version, plier(texte), REGLE_VERSION);
      // La base ne bouge pas tant qu'une correction locale est gardée : l'adopter ferait
      // passer la correction pour le texte de l'appareil, et le prochain import l'écraserait.
      //
      // La note, la position et la date ne s'effacent pas sur une lecture qui ne les porte
      // pas. Le carnet de l'appli Kindle a les notes mais pas les dates ; le
      // `My Clippings.txt` a les dates, et pas toujours les notes. Recueillir l'un puis
      // l'autre effaçait ce que le premier avait apporté — rien ne se retire par un import.
      db.prepare(`INSERT INTO reader_highlight
                  (version_id, device, ouvrage, texte_importe, note, position_json, ajoute_le)
                  VALUES (?,?,?,?,?,?,?)
                  ON CONFLICT (version_id) DO UPDATE SET ouvrage = excluded.ouvrage,
                    texte_importe = excluded.texte_importe,
                    note = COALESCE(excluded.note, note),
                    position_json = COALESCE(excluded.position_json, position_json),
                    ajoute_le = COALESCE(excluded.ajoute_le, ajoute_le)`)
        .run(version, appareil, s.ouvrage, issue === "preserve" ? vue!.base! : s.texte,
             s.note, s.position, s.ajouteLe);
    }
    transaction?.valider();
  } catch (e) {
    transaction?.annuler();
    throw e;
  }
  return r;
}

/** Les citations déjà en base sous une clé que ce fichier dit remplacée. */
export function dejaEnBase(db: DatabaseSync, laPortee: string, cles: readonly string[]): number {
  if (!cles.length) return 0;
  const q = db.prepare(
    "SELECT 1 FROM text_version WHERE origin = 'file_import' AND origin_scope = ? AND origin_key = ?");
  return cles.filter((c) => q.get(laPortee, c)).length;
}

// ─── le registre des surlignages écartés ─────────────────────────────────────

export type SurlignageEcarte = {
  origin_scope: string; origin_key: string; ouvrage: string | null; extrait: string | null;
  raison: string | null; ecarte_at: string;
};

/** Idempotent, comme pour Zotero : écarter deux fois garde la première raison. */
export function ecarterSurlignage(
  db: DatabaseSync, laPortee: string, cle: string,
  o: { ouvrage?: string | null; texte?: string | null; raison?: string | null } = {},
): void {
  const extrait = o.texte ? (o.texte.length > 80 ? `${o.texte.slice(0, 80)}…` : o.texte) : null;
  db.prepare(`INSERT INTO reader_highlight_ecarte (origin_scope, origin_key, ouvrage, extrait, raison)
              VALUES (?, ?, ?, ?, ?) ON CONFLICT (origin_scope, origin_key) DO NOTHING`)
    .run(laPortee, cle, o.ouvrage ?? null, extrait, o.raison ?? null);
}

export function surlignagesEcartes(db: DatabaseSync, laPortee: string): Set<string> {
  return new Set(db.prepare("SELECT origin_key FROM reader_highlight_ecarte WHERE origin_scope = ?")
    .all(laPortee).map((l) => String((l as { origin_key: unknown }).origin_key)));
}

/** Par la CLÉ, tous appareils confondus — comme `reprendre` pour Zotero : on désigne ce
 *  qu'on a sous les yeux dans la liste. */
export function reprendreSurlignage(db: DatabaseSync, cle: string): boolean {
  return Number(db.prepare("DELETE FROM reader_highlight_ecarte WHERE origin_key = ?").run(cle).changes) > 0;
}

export function listerSurlignagesEcartes(db: DatabaseSync): SurlignageEcarte[] {
  return db.prepare(`SELECT origin_scope, origin_key, ouvrage, extrait, raison, ecarte_at
                       FROM reader_highlight_ecarte ORDER BY ecarte_at`).all()
    .map((l) => {
      const r = l as Record<string, unknown>;
      const ou = (k: string) => (r[k] === null ? null : String(r[k]));
      return { origin_scope: String(r.origin_scope), origin_key: String(r.origin_key),
               ouvrage: ou("ouvrage"), extrait: ou("extrait"), raison: ou("raison"),
               ecarte_at: String(r.ecarte_at) };
    });
}
