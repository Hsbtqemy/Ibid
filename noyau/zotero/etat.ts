// ZOT-1 — où en est la lecture d'une bibliothèque.
//
// Le compteur de version de l'API, gardé d'une exécution à l'autre, est tout le mécanisme
// de la synchronisation incrémentale : on le repasse en `?since=`, et l'API ne sert que
// ce qui a changé. La table existait depuis le premier jour de ZOT-1, le client savait
// s'en servir — et personne ne l'écrivait jamais. Chaque import relisait donc la
// bibliothèque entière, et l'essai qui prouvait le 304 lui passait la version à la main.
//
// ─── Deux compteurs qui ne se mélangent pas ──────────────────────────────────
//
// L'API locale et l'API web servent les mêmes endpoints, et leurs compteurs n'ont AUCUN
// rapport depuis Zotero 10. Une version locale repassée à l'API web, ou l'inverse, fait
// sauter des items sans que rien ne le dise. D'où la source dans la clé, et d'où le fait
// que cette fonction la DEMANDE plutôt que de la deviner.
//
// ─── Ce que le compteur coûte ────────────────────────────────────────────────
//
// Une lecture incrémentale ne rapporte que ce qui a changé : elle ne peut rien conclure
// sur ce qui a disparu. Gagner la vitesse, c'est donc perdre la détection des
// disparitions — d'où `integral_at`, qui date la dernière lecture complète pour que la
// perte se dise au lieu de s'installer.

import type { DatabaseSync } from "node:sqlite";

/** `interne` : lue dans le processus même de Zotero, par le greffon. Ni l'API locale ni
 *  l'API web — son compteur n'a de rapport avec aucun des deux, et il ne se repasse à
 *  personne : le greffon relit toujours tout. Il est noté pour dater la lecture, et
 *  dans sa propre partition pour qu'aucune lecture incrémentale ne le prenne jamais. */
export type Source = "local" | "web" | "interne";
export type Etat = { version: number; le: string; integralLe: string | null };

export function etat(db: DatabaseSync, bibliotheque: string, source: Source): Etat | null {
  const l = db.prepare(
    `SELECT zotero_library_version AS v, last_sync_at AS le, integral_at AS i
       FROM zotero_sync_state WHERE zotero_library_id = ? AND source = ?`)
    .get(bibliotheque, source) as
      { v: number; le: string; i: string | null } | undefined;
  return l
    ? { version: Number(l.v), le: String(l.le), integralLe: l.i === null ? null : String(l.i) }
    : null;
}

/** Note où en est la lecture. À n'appeler QU'APRÈS que ce qui a été lu est écrit.
 *
 *  L'ordre est la seule chose qui compte ici. Noter la version avant d'avoir écrit les
 *  items enregistre une lecture qu'on n'a pas faite : l'exécution suivante repart de ce
 *  point et ne redemande jamais ce qui n'a jamais été importé. Une sous-correspondance
 *  sans date de péremption, que rien ne signale et que seule une relecture intégrale
 *  rattrape.
 *
 *  Dans l'autre sens, l'échec est bénin : une version non notée fait relire ce qui était
 *  déjà là, et l'import est idempotent. On paie du temps, jamais des citations. */
export function noter(
  db: DatabaseSync, bibliotheque: string, source: Source, version: number,
  options: { integral: boolean },
): void {
  const maintenant = new Date().toISOString();
  db.prepare(`INSERT INTO zotero_sync_state
                (zotero_library_id, source, zotero_library_version, last_sync_at, integral_at)
              VALUES (?, ?, ?, ?, ?)
              ON CONFLICT (zotero_library_id, source) DO UPDATE SET
                zotero_library_version = excluded.zotero_library_version,
                last_sync_at = excluded.last_sync_at,
                -- Une lecture incrémentale ne DÉDATE pas la dernière intégrale : elle
                -- n'apprend rien sur ce qui a disparu, mais elle n'efface pas non plus
                -- ce qu'une lecture complète avait établi.
                integral_at = COALESCE(excluded.integral_at, zotero_sync_state.integral_at)`)
    .run(bibliotheque, source, version, maintenant, options.integral ? maintenant : null);
}

/** Depuis combien de jours la dernière lecture complète ? `null` s'il n'y en a jamais eu
 *  — ce qui n'est pas « zéro jour », et ne doit pas se dire comme tel. */
export function joursDepuisIntegral(e: Etat | null): number | null {
  if (!e?.integralLe) return null;
  const quand = Date.parse(e.integralLe);
  if (Number.isNaN(quand)) return null;
  return Math.max(0, Math.floor((Date.now() - quand) / 86_400_000));
}

export function oublierEtat(db: DatabaseSync, bibliotheque: string): void {
  db.prepare("DELETE FROM zotero_sync_state WHERE zotero_library_id = ?").run(bibliotheque);
}
