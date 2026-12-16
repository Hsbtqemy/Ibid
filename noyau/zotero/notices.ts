// IHM-1 — chercher une notice dans Zotero, au moment de saisir.
//
// Tranché par Hugo le 14 décembre : l'écran de saisie s'ouvre et enregistre sans réseau,
// et SEULE la recherche de notice se sert de Zotero quand il répond. D'où trois règles,
// qui tiennent ici plutôt qu'à l'écran :
//
//   · l'API LOCALE seulement. Le client bascule sur zotero.org quand elle manque, et c'est
//     juste pour un import ; ici, ce serait faire dépendre une liste qu'on tape lettre à
//     lettre du réseau et d'une clé. Sans API locale, la recherche le dit et s'arrête.
//   · aucune écriture. Chercher ne rapatrie rien : la notice choisie l'est à
//     l'enregistrement de la citation, dans la même transaction (voir `rapatrier`).
//   · un échec n'est jamais une erreur. Zotero fermé est l'état normal d'une salle de
//     lecture ; la réponse le dit en une phrase, et les autres choix de l'écran restent.

import type { DatabaseSync } from "node:sqlite";
import { ClientZotero, expliquer, verifierBibliotheque, DEFAUTS } from "./client.ts";
import { libelle, annee } from "./cache.ts";
import { Refusable } from "../refus.ts";

/** Le nom de la variable d'environnement qui désigne la bibliothèque, quand la base n'en
 *  connaît encore aucune. Même raison que `NOM_DE_LA_CLE` : écrit une fois. */
export const NOM_DE_LA_BIBLIOTHEQUE = "IBID_ZOTERO_BIBLIOTHEQUE";

/** Un délai court : on attend une liste en tapant, pas la fin d'un import. */
const DELAI = 2_500;
const LIMITE = 8;

export type Notice = {
  cle: string;
  /** Le libellé que l'édition portera une fois rapatriée — le même calcul, pour que ce
   *  qu'on choisit soit ce qu'on retrouve. */
  libelle: string;
  type: string;
  annee: string;
  auteurs: string;
  /** L'édition qui porte déjà cette notice dans la base, s'il y en a une. L'écran la
   *  range alors avec « déjà dans Ibid », pas avec Zotero : c'est le même livre. */
  edition: string | null;
};

export type RechercheDeNotice =
  | { etat: "repond"; bibliotheque: string; notices: Notice[] }
  | { etat: "muet"; raison: string }
  | { etat: "inconnue"; raison: string };

export type Provenance = "environnement" | "reglage" | "editions" | "synchronisation";

/** La bibliothèque Zotero de cette base, et d'où on la tient : la variable
 *  d'environnement d'abord, puis le réglage posé à l'écran Base, puis celle d'où viennent
 *  le plus d'éditions, puis la dernière synchronisée.
 *
 *  L'API locale refuse `0` comme nom (`verifierBibliotheque` dit pourquoi) : il faut le
 *  vrai numéro, et une base qui n'a jamais rien importé ne le sait que si on le lui dit. */
export function bibliothequeEtProvenance(
  db: DatabaseSync, env: NodeJS.ProcessEnv = process.env,
): { bibliotheque: string; provenance: Provenance } | null {
  const dite = env[NOM_DE_LA_BIBLIOTHEQUE]?.trim();
  if (dite) return { bibliotheque: dite, provenance: "environnement" };
  const reglee = (db.prepare("SELECT zotero_library_id AS b FROM base_setting WHERE id = 'unique'")
    .get() as { b?: string | null } | undefined)?.b;
  if (reglee) return { bibliotheque: reglee, provenance: "reglage" };
  const l = db.prepare(`
    SELECT b, rang FROM (
      SELECT zotero_library_id AS b, count(*) AS n, 1 AS rang FROM edition
       WHERE zotero_library_id IS NOT NULL GROUP BY zotero_library_id
      UNION ALL
      SELECT zotero_library_id, 0, 2 FROM zotero_sync_state
    ) ORDER BY rang, n DESC LIMIT 1`).get() as { b?: string; rang?: number } | undefined;
  if (!l?.b) return null;
  return { bibliotheque: l.b, provenance: l.rang === 1 ? "editions" : "synchronisation" };
}

export function bibliothequeDeLaBase(
  db: DatabaseSync, env: NodeJS.ProcessEnv = process.env,
): string | null {
  return bibliothequeEtProvenance(db, env)?.bibliotheque ?? null;
}

const QUI = (d: Record<string, unknown>): string => {
  const createurs = Array.isArray(d.creators) ? d.creators as Array<Record<string, unknown>> : [];
  const noms = createurs
    .filter((c) => c.creatorType === "author" || c.creatorType === "editor" || !c.creatorType)
    .map((c) => String(c.lastName ?? c.name ?? "").trim())
    .filter(Boolean);
  return noms.length > 2 ? `${noms[0]} et al.` : noms.join(", ");
};

/** Les notices de Zotero qui répondent à `requete`, par titre, auteur et année — la
 *  recherche rapide de Zotero lui-même (`qmode=titleCreatorYear`). */
export async function chercherNotices(
  db: DatabaseSync, requete: string,
  o: { bibliotheque?: string | null; baseLocale?: string; delai?: number; limite?: number } = {},
): Promise<RechercheDeNotice> {
  const q = requete.trim();
  const bibliotheque = o.bibliotheque === undefined ? bibliothequeDeLaBase(db) : o.bibliotheque;
  if (!bibliotheque)
    return { etat: "inconnue", raison:
      "Ibid ne sait pas encore quelle est ta bibliothèque Zotero : la donner à l'écran " +
      "Base et sauvegarde (le numéro se lit sur zotero.org/settings/keys), ou faire un " +
      "premier import." };
  const plainte = verifierBibliotheque(bibliotheque);
  if (plainte) return { etat: "inconnue", raison: plainte };
  if (!q) return { etat: "repond", bibliotheque, notices: [] };

  const baseLocale = o.baseLocale ?? DEFAUTS.baseLocale;
  // Aucune clé et aucune reprise : sans API locale, on ne va pas sur le web, et un 429
  // n'a rien à faire attendre une liste qu'on tape.
  const client = new ClientZotero({ bibliotheque, baseLocale, delai: o.delai ?? DELAI, attentes: [] });
  if (await client.source() !== "local")
    return { etat: "muet", raison: `Zotero ne répond pas — ${expliquer(client.raison, baseLocale, client.cible)}.` };

  let items: unknown;
  try {
    items = await client.brut("items/top", {
      q, qmode: "titleCreatorYear", limit: String(o.limite ?? LIMITE),
      itemType: "-attachment", sort: "title",
    });
  } catch (e) {
    return { etat: "muet", raison: `Zotero a répondu, mais pas à la recherche — ${(e as Error).message}.` };
  }

  const deja = db.prepare(
    "SELECT id FROM edition WHERE zotero_library_id = ? AND zotero_item_key = ?");
  const notices: Notice[] = [];
  for (const brut of Array.isArray(items) ? items as Array<Record<string, unknown>> : []) {
    const d = (brut.data ?? {}) as Record<string, unknown>;
    const cle = String(brut.key ?? d.key ?? "");
    const type = String(d.itemType ?? "");
    // Une note ou une annotation n'est pas un livre : `-attachment` ne les écarte pas.
    if (!cle || type === "note" || type === "annotation" || type === "attachment") continue;
    const ligne = deja.get(bibliotheque, cle) as { id?: string } | undefined;
    notices.push({
      cle, libelle: libelle(d), type, annee: annee(String(d.date ?? "")), auteurs: QUI(d),
      edition: ligne?.id ?? null,
    });
  }
  return { etat: "repond", bibliotheque, notices };
}

/** Va chercher la notice choisie, par la même voie que la recherche — l'API locale, et
 *  elle seule. Rend l'item tel que `rapatrier` le prend, ou refuse en phrase. */
export async function noticeChoisie(
  bibliotheque: string, cle: string, o: { baseLocale?: string; delai?: number } = {},
): Promise<unknown> {
  const plainte = verifierBibliotheque(bibliotheque);
  if (plainte) throw new NoticeInjoignable(plainte);
  const baseLocale = o.baseLocale ?? DEFAUTS.baseLocale;
  const client = new ClientZotero({ bibliotheque, baseLocale, delai: o.delai ?? DELAI * 2, attentes: [] });
  if (await client.source() !== "local")
    throw new NoticeInjoignable(
      `la notice choisie n'a pas pu être rapatriée : Zotero ne répond plus — ` +
      `${expliquer(client.raison, baseLocale, client.cible)}. Rouvrir Zotero, ou choisir ` +
      "un livre déjà dans Ibid, ou le nommer à la main.");
  try {
    return await client.item(cle);
  } catch (e) {
    throw new NoticeInjoignable(`la notice choisie n'a pas pu être rapatriée — ${(e as Error).message}.`);
  }
}

/** Le livre choisi dans Zotero ne s'est pas laissé rapatrier : la citation n'est pas
 *  écrite, et la phrase dit quoi faire. */
export class NoticeInjoignable extends Refusable {}
