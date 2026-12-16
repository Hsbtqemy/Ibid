// Un faux Zotero, pour éprouver le greffon sans Zotero.
//
// Pas un `.test.ts` : une aide. Deux pièces.
//
// La première est une fausse connexion mozStorage, bâtie sur `node:sqlite`. Elle imite ce
// que mozStorage a de plus STRICT, et c'est voulu : elle refuse de se fermer tant qu'une
// instruction n'est pas finalisée, elle exige le nombre exact de paramètres, et elle
// rend les types de colonne comme mozStorage les rend. Un faux plus complaisant que le
// vrai laisserait passer ce que le vrai refuse.
//
// La seconde est un faux objet `Zotero`, qui rend des items sous la forme de
// `Zotero.Item` : `toJSON()`, `parentItem`, `isRegularItem()`. Les données sont celles de
// l'API — le même objet que l'essai de l'import par HTTP sert —, parce que c'est
// exactement ce que `toJSON()` rend dans le vrai Zotero.
//
// Ce que ce faux ne prouve pas, et que seule la passe `pilotage/qa/greffon.md` prouve :
// que le vrai mozStorage et le vrai Zotero se comportent comme lui.

import { DatabaseSync, type StatementSync } from "node:sqlite";
import type { ConnexionMoz, InstructionMoz, ValeursMoz } from "../../../coques/zotero/base.ts";
import type { ItemZotero } from "../../../coques/zotero/lecteur-interne.ts";

/** Le nombre de `?` d'une requête, hors chaînes, identifiants et commentaires. */
function compterParametres(sql: string): number {
  let n = 0;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (c === "'" || c === '"') {
      const fin = sql.indexOf(c, i + 1);
      i = fin < 0 ? sql.length : fin;
    } else if (c === "-" && sql[i + 1] === "-") {
      const fin = sql.indexOf("\n", i);
      i = fin < 0 ? sql.length : fin;
    } else if (c === "/" && sql[i + 1] === "*") {
      const fin = sql.indexOf("*/", i + 2);
      i = fin < 0 ? sql.length : fin + 1;
    } else if (c === "?") n++;
  }
  return n;
}

function typeDe(v: unknown): number {
  if (v === null) return 0;
  if (typeof v === "bigint") return 1;
  if (typeof v === "number") return Number.isInteger(v) ? 1 : 2;
  if (typeof v === "string") return 3;
  return 4;
}

function valeurs(xs: unknown[]): ValeursMoz {
  return {
    numEntries: xs.length,
    getTypeOfIndex: (i) => typeDe(xs[i]),
    getInt64: (i) => Number(xs[i]),
    getDouble: (i) => Number(xs[i]),
    getUTF8String: (i) => String(xs[i]),
  };
}

export type FausseConnexion = Omit<ConnexionMoz, "affectedRows" | "lastInsertRowID"> & {
  affectedRows: number;
  lastInsertRowID: number;
  instructionsCreees: number;
  fermee: boolean;
};

export function connexionMoz(chemin: string): FausseConnexion {
  const db = new DatabaseSync(chemin);
  // Comme mozStorage : `Services.storage.openDatabase` ouvre par un VFS exclusif, et la
  // connexion garde le fichier tant qu'elle vit. Le faux ne le faisait pas, et le greffon
  // a tenu la base de l'auteur pour lui seul tant que Zotero restait ouvert.
  db.exec("PRAGMA locking_mode = EXCLUSIVE");
  const vivantes = new Set<object>();
  const cnx: FausseConnexion = {
    instructionsCreees: 0,
    fermee: false,
    lastInsertRowID: 0,
    affectedRows: 0,
    // Le VFS exclusif de mozStorage ne se règle pas par un PRAGMA : le faux l'ignore.
    executeSimpleSQL(sql) { if (!/^\s*PRAGMA\s+locking_mode/i.test(sql)) db.exec(sql); },
    createFunction(nom, _arite, f) {
      db.function(nom, { varargs: true }, (...args: unknown[]) =>
        f.onFunctionCall(valeurs(args)) as string | number | null);
    },
    close() {
      if (vivantes.size)
        throw new Error(`mozStorage : ${vivantes.size} instruction(s) non finalisée(s) à la fermeture`);
      db.close();
      cnx.fermee = true;
    },
    createStatement(sql) {
      cnx.instructionsCreees++;
      const st: StatementSync = db.prepare(sql);
      const colonnes = st.columns().map((c) => c.name);
      const attendus = compterParametres(sql);
      const lies: unknown[] = [];
      let lignes: unknown[][] | null = null;
      let courante: unknown[] = [];
      let finalisee = false;
      const vivre = () => { if (finalisee) throw new Error("mozStorage : instruction finalisée"); };
      const ins: InstructionMoz = {
        get columnCount() { return colonnes.length; },
        get parameterCount() { return attendus; },
        get numEntries() { return colonnes.length; },
        getColumnName: (i) => colonnes[i]!,
        getTypeOfIndex: (i) => typeDe(courante[i]),
        getInt64: (i) => Number(courante[i]),
        getDouble: (i) => Number(courante[i]),
        getUTF8String: (i) => String(courante[i]),
        bindByIndex(i, v) { vivre(); lies[i] = v; },
        executeStep() {
          vivre();
          if (!lignes) {
            const params = Array.from({ length: attendus }, (_, i) => lies[i] ?? null) as never[];
            lignes = colonnes.length
              ? (st.all(...params) as Array<Record<string, unknown>>).map((l) => colonnes.map((c) => l[c]))
              : (st.run(...params), []);
            const r = db.prepare("SELECT changes() AS c, last_insert_rowid() AS r").get() as { c: number; r: number };
            cnx.affectedRows = Number(r.c);
            cnx.lastInsertRowID = Number(r.r);
          }
          const l = lignes.shift();
          if (!l) return false;
          courante = l;
          return true;
        },
        reset() { lignes = null; courante = []; lies.length = 0; },
        finalize() { finalisee = true; vivantes.delete(ins); },
      };
      vivantes.add(ins);
      return ins;
    },
  };
  return cnx;
}

// ─── le faux Zotero ──────────────────────────────────────────────────────────

export type ItemApi = { key: string; version: number; data: Record<string, unknown> };

export type FauxItem = ItemZotero & {
  isRegularItem(): boolean; isAttachment(): boolean; isAnnotation(): boolean; isNote(): boolean;
  parentItem: FauxItem | false;
};

/** Un groupe, tel que Zotero le tient : son numéro LOCAL de bibliothèque, son numéro sur
 *  zotero.org, son nom, et ses items — qui peuvent porter les mêmes clés que ceux de la
 *  bibliothèque personnelle. */
export type FauxGroupe = { libraryID: number; id: number; nom: string; items: ItemApi[] };

export function fauxZotero(items: ItemApi[], compte: number | false = 2979700, groupe?: FauxGroupe) {
  const parCle = new Map<string, FauxItem>();
  const duGroupe = new Map<string, FauxItem>();
  const faire = (i: ItemApi, libraryID = 1, voisins = parCle): FauxItem => {
    const t = String(i.data.itemType);
    const it: FauxItem = {
      key: i.key, version: i.version, libraryID,
      toJSON: () => ({ ...i.data, key: i.key, version: i.version }),
      isRegularItem: () => !["attachment", "note", "annotation"].includes(t),
      isAttachment: () => t === "attachment",
      isAnnotation: () => t === "annotation",
      isNote: () => t === "note",
      get parentItem() {
        const p = i.data.parentItem;
        return typeof p === "string" ? voisins.get(p) ?? false : false;
      },
    };
    return it;
  };
  for (const i of items) parCle.set(i.key, faire(i));
  for (const i of groupe?.items ?? []) duGroupe.set(i.key, faire(i, groupe!.libraryID, duGroupe));
  const de = (bib: number) => bib === 1 ? parCle : groupe && bib === groupe.libraryID ? duGroupe : null;
  return {
    parCle, duGroupe,
    Libraries: {
      userLibraryID: 1,
      get: (id: number) => id === 1 ? { libraryVersion: 42, libraryType: "user", name: "Ma bibliothèque" }
        : groupe && id === groupe.libraryID ? { libraryVersion: 7, libraryType: "group", name: groupe.nom }
        : false as const,
    },
    Groups: {
      getGroupIDFromLibraryID: (id: number) => groupe && id === groupe.libraryID ? groupe.id : false as const,
    },
    Items: {
      getAll: async (bib: number) => [...(de(bib)?.values() ?? [])],
      getByLibraryAndKeyAsync: async (b: number, cle: string) => de(b)?.get(cle) ?? false as const,
    },
    Users: { getCurrentUserID: () => compte },
    Utilities: {
      Item: {
        itemToCSLJSON: (it: ItemZotero) => {
          const d = it.toJSON();
          return { id: 99, type: d.itemType === "book" ? "book" : "article", title: d.title };
        },
      },
    },
  };
}

const item = (data: Record<string, unknown>): ItemApi =>
  ({ key: String(data.key), version: 1, data });

/** La bibliothèque de l'essai de l'import par HTTP, à l'identique : une notice, son PDF,
 *  trois annotations dont un commentaire seul, et un PDF sans notice. */
export const BIBLIOTHEQUE: ItemApi[] = [
  item({ key: "LIVRE", itemType: "book", title: "La République", publisher: "Les Belles Lettres", date: "1932", language: "grc" }),
  item({ key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" }),
  item({ key: "A1", itemType: "annotation", parentItem: "PDF", annotationType: "highlight",
         annotationText: "Μετὰ ταῦτα δή, εἶπον", annotationColor: "#ffd400",
         annotationPageLabel: "273", annotationPosition: '{"pageIndex":272}', annotationSortIndex: "00272|000000" }),
  item({ key: "A2", itemType: "annotation", parentItem: "PDF", annotationType: "underline",
         annotationText: "ἀπείκασον", annotationColor: "#f19837", annotationPageLabel: "274",
         annotationSortIndex: "00273|000000", annotationComment: "à rapprocher du livre VI" }),
  item({ key: "A3", itemType: "annotation", parentItem: "PDF", annotationType: "note",
         annotationComment: "une remarque de moi", annotationColor: "#2ea8e5" }),
  item({ key: "ORPHELIN", itemType: "attachment", contentType: "application/pdf" }),
  item({ key: "A4", itemType: "annotation", parentItem: "ORPHELIN", annotationType: "highlight",
         annotationText: "un passage sans notice", annotationPageLabel: "3" }),
];
