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
import { libelle, annee, type TypeDeBibliotheque } from "./cache.ts";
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
  /** D'où vient la notice : la bibliothèque personnelle, ou un groupe. C'est ce trio —
   *  type, numéro, clé — qui la désigne, et c'est lui que la saisie renvoie. */
  typeBibliotheque: TypeDeBibliotheque;
  bibliotheque: string;
  /** Le nom du groupe, pour que l'écran le dise ; `null` pour la bibliothèque personnelle. */
  groupe: string | null;
};

export type RechercheDeNotice =
  | { etat: "repond"; bibliotheque: string; notices: Notice[];
      /** Les groupes qui n'ont pas répondu, nommés : leurs notices manquent à la liste,
       *  et une liste à qui il manque une partie doit le dire (invariant 7). */
      groupesMuets?: string[] }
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
       WHERE zotero_library_type = 'users' GROUP BY zotero_library_id
      UNION ALL
      -- Une lecture de groupe se range sous « groups/<id> » : ce n'est pas le compte.
      SELECT zotero_library_id, 0, 2 FROM zotero_sync_state
       WHERE zotero_library_id NOT LIKE 'groups/%'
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

  const limite = o.limite ?? LIMITE;
  const delai = o.delai ?? DELAI;
  const recherche = { q, qmode: "titleCreatorYear", limit: String(limite), itemType: "-attachment", sort: "title" };

  // La bibliothèque personnelle et la liste des groupes, ensemble : la seconde ne coûte
  // qu'une requête, et les groupes se cherchent ensuite en parallèle.
  const [perso, groupes] = await Promise.all([
    client.brut("items/top", recherche).then((x) => ({ ok: true as const, x }),
      (e: Error) => ({ ok: false as const, e })),
    groupesDe(client, baseLocale, bibliotheque),
  ]);
  if (!perso.ok)
    return { etat: "muet", raison: `Zotero a répondu, mais pas à la recherche — ${perso.e.message}.` };

  const deja = db.prepare(`SELECT id FROM edition
    WHERE zotero_library_type = ? AND zotero_library_id = ? AND zotero_item_key = ?`);
  const lire = (items: unknown, type: TypeDeBibliotheque, id: string, groupe: string | null): Notice[] => {
    const notices: Notice[] = [];
    for (const brut of Array.isArray(items) ? items as Array<Record<string, unknown>> : []) {
      const d = (brut.data ?? {}) as Record<string, unknown>;
      const cle = String(brut.key ?? d.key ?? "");
      const typeItem = String(d.itemType ?? "");
      // Une note ou une annotation n'est pas un livre : `-attachment` ne les écarte pas.
      if (!cle || typeItem === "note" || typeItem === "annotation" || typeItem === "attachment") continue;
      const ligne = deja.get(type, id, cle) as { id?: string } | undefined;
      notices.push({
        cle, libelle: libelle(d), type: typeItem, annee: annee(String(d.date ?? "")), auteurs: QUI(d),
        edition: ligne?.id ?? null, typeBibliotheque: type, bibliotheque: id, groupe,
      });
    }
    return notices;
  };

  const notices = lire(perso.x, "users", bibliotheque, null);
  const groupesMuets: string[] = [];
  const parGroupe = await Promise.all(groupes.map(async (g) => {
    try {
      const c = new ClientZotero({ bibliotheque: g.id, type: "groups", baseLocale, delai, attentes: [] });
      if (await c.source() !== "local") throw new Error("muet");
      return lire(await c.brut("items/top", recherche), "groups", g.id, g.nom);
    } catch {
      groupesMuets.push(g.nom);
      return [];
    }
  }));
  for (const n of parGroupe) notices.push(...n);
  return { etat: "repond", bibliotheque, notices, ...(groupesMuets.length ? { groupesMuets } : {}) };
}

export type Groupe = { id: string; nom: string };

/** Les groupes du compte, gardés une minute : la liste se demande à chaque lettre tapée,
 *  et elle ne change pas pendant qu'on tape. */
const GROUPES_GARDES = 60_000;
const groupesConnus = new Map<string, { quand: number; groupes: Groupe[] }>();

/** Les bibliothèques de groupe que ce Zotero connaît pour ce compte. Une liste qui ne
 *  vient pas laisse la recherche à la seule bibliothèque personnelle : ce n'est pas une
 *  panne, c'est ce qu'elle faisait jusqu'ici. */
async function groupesDe(client: ClientZotero, baseLocale: string, bibliotheque: string): Promise<Groupe[]> {
  const cle = `${baseLocale} ${bibliotheque}`;
  const garde = groupesConnus.get(cle);
  if (garde && Date.now() - garde.quand < GROUPES_GARDES) return garde.groupes;
  let groupes: Groupe[] = [];
  try {
    const brut = await client.brut("groups");
    groupes = (Array.isArray(brut) ? brut as Array<Record<string, unknown>> : [])
      .map((g) => {
        const d = (g.data ?? {}) as Record<string, unknown>;
        return { id: String(g.id ?? d.id ?? ""), nom: String(d.name ?? `groupe ${g.id ?? d.id ?? ""}`) };
      })
      .filter((g) => /^[0-9]+$/.test(g.id));
  } catch { /* aucun groupe lu : la bibliothèque personnelle seule */ }
  groupesConnus.set(cle, { quand: Date.now(), groupes });
  return groupes;
}

/** Pour les essais : oublier la liste des groupes gardée. */
export function oublierLesGroupes(): void { groupesConnus.clear(); }

/** Va chercher la notice choisie, par la même voie que la recherche — l'API locale, et
 *  elle seule. Rend l'item tel que `rapatrier` le prend, ou refuse en phrase. */
export async function noticeChoisie(
  bibliotheque: string, cle: string,
  o: { baseLocale?: string; delai?: number; type?: TypeDeBibliotheque } = {},
): Promise<unknown> {
  const type = o.type ?? "users";
  const plainte = verifierBibliotheque(bibliotheque, type);
  if (plainte) throw new NoticeInjoignable(plainte);
  const baseLocale = o.baseLocale ?? DEFAUTS.baseLocale;
  const client = new ClientZotero({ bibliotheque, type, baseLocale, delai: o.delai ?? DELAI * 2, attentes: [] });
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
