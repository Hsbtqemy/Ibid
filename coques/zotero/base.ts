// IHM-2 — la base du noyau, ouverte par Zotero.
//
// Le noyau parle à SQLite par `node:sqlite`, et Zotero n'a pas Node. Il a mozStorage, le
// SQLite de Firefox, avec une API synchrone qui fait la même chose sous d'autres noms. Ce
// module habille l'une avec l'autre : le noyau reçoit un objet qui a la forme de
// `DatabaseSync`, et ne sait pas qu'il tourne dans Zotero.
//
// C'est la décision du 16 septembre qui paie ici : un noyau en TypeScript ne se réécrit
// pas pour le greffon, il se rebranche. Tout ce qui se décide — les invariants, le repli
// des accents, l'idempotence de l'import — reste en un seul exemplaire.
//
// ─── Ce que l'habillage couvre, et pas plus ──────────────────────────────────
//
// Exactement ce que le noyau emploie, mesuré sur le dépôt : `prepare` puis `get`, `all`,
// `run` ; `exec` ; `function` ; `close`. Des paramètres positionnels seulement — aucune
// requête du noyau ne nomme les siens. Ce qui n'est pas couvert LÈVE au lieu de faire
// semblant : un paramètre nommé, un BLOB. Le jour où le noyau s'en sert, l'essai qui
// charge le greffon le dira avant qu'un utilisateur ne le découvre.
//
// ─── Synchrone, sur le fil principal ─────────────────────────────────────────
//
// mozStorage préfère l'asynchrone, et Zotero aussi pour sa propre base. Le noyau est
// synchrone de bout en bout, et le rendre asynchrone toucherait chacune de ses fonctions
// pour un gain que nos volumes ne justifient pas : une requête d'Ibid se compte en
// millisecondes. Le prix est connu — une très grosse écriture fige l'interface le temps
// qu'elle dure — et la passe de QA le mesure sur une vraie bibliothèque.

import type { DatabaseSync } from "node:sqlite";

/** Les types de valeur de mozIStorageValueArray. */
const NUL = 0, ENTIER = 1, REEL = 2, TEXTE = 3, BLOB = 4;

/** Ce que mozStorage rend en lecture : une ligne d'instruction, ou les arguments d'une
 *  fonction SQL. Les deux partagent cette interface. */
export type ValeursMoz = {
  readonly numEntries: number;
  getTypeOfIndex(i: number): number;
  getInt64(i: number): number;
  getDouble(i: number): number;
  getUTF8String(i: number): string;
};

export type InstructionMoz = ValeursMoz & {
  readonly columnCount: number;
  readonly parameterCount: number;
  getColumnName(i: number): string;
  bindByIndex(i: number, valeur: unknown): void;
  executeStep(): boolean;
  reset(): void;
  finalize(): void;
};

export type ConnexionMoz = {
  createStatement(sql: string): InstructionMoz;
  executeSimpleSQL(sql: string): void;
  readonly lastInsertRowID: number;
  readonly affectedRows: number;
  createFunction(nom: string, arite: number, f: { onFunctionCall(args: ValeursMoz): unknown }): void;
  close(): void;
};

type Valeur = null | number | bigint | string;

function lire(v: ValeursMoz, i: number): Valeur {
  switch (v.getTypeOfIndex(i)) {
    case NUL: return null;
    case ENTIER: return v.getInt64(i);
    case REEL: return v.getDouble(i);
    case TEXTE: return v.getUTF8String(i);
    case BLOB: throw new Error("ibid : une colonne BLOB est arrivée, et le greffon ne les lit pas");
    default: throw new Error(`ibid : type de valeur SQLite inconnu (${v.getTypeOfIndex(i)})`);
  }
}

/** Ce que `node:sqlite` accepte en paramètre, et que le noyau lui passe. `undefined` est
 *  refusé, comme `node:sqlite` le refuse : un paramètre oublié ne doit pas devenir NULL. */
function lier(st: InstructionMoz, valeurs: unknown[]): void {
  if (valeurs.length !== st.parameterCount)
    throw new Error(`ibid : ${st.parameterCount} paramètre(s) attendu(s), ${valeurs.length} reçu(s)`);
  valeurs.forEach((v, i) => {
    if (v === undefined) throw new Error(`ibid : paramètre ${i + 1} indéfini`);
    if (v !== null && typeof v === "object")
      throw new Error(`ibid : paramètre ${i + 1} — objet refusé (paramètres nommés ou BLOB)`);
    if (typeof v === "boolean") throw new Error(`ibid : paramètre ${i + 1} — booléen refusé`);
    // Un bigint passe en nombre : mozStorage ne connaît pas le type, et le noyau n'en
    // envoie que de petits.
    st.bindByIndex(i, typeof v === "bigint" ? Number(v) : v);
  });
}

class Instruction {
  #cnx: ConnexionMoz;
  #st: InstructionMoz;
  constructor(cnx: ConnexionMoz, st: InstructionMoz) { this.#cnx = cnx; this.#st = st; }

  /** Une passe complète : lier, parcourir, toujours remettre à zéro — une instruction
   *  laissée au milieu d'un parcours garde un verrou de lecture sur la base. */
  #parcourir(valeurs: unknown[], max: number): Array<Record<string, Valeur>> {
    const st = this.#st;
    const lignes: Array<Record<string, Valeur>> = [];
    try {
      lier(st, valeurs);
      while (lignes.length < max && st.executeStep()) {
        // Prototype nul, comme `node:sqlite` : une colonne nommée `constructor` ne
        // tombe pas sur autre chose qu'elle-même.
        const l: Record<string, Valeur> = Object.create(null);
        for (let i = 0; i < st.columnCount; i++) l[st.getColumnName(i)] = lire(st, i);
        lignes.push(l);
      }
    } finally {
      st.reset();
    }
    return lignes;
  }

  get(...valeurs: unknown[]) { return this.#parcourir(valeurs, 1)[0]; }
  all(...valeurs: unknown[]) { return this.#parcourir(valeurs, Infinity); }
  run(...valeurs: unknown[]) {
    // Jusqu'au bout, et pas seulement un pas : un `INSERT … RETURNING` ou un déclencheur
    // n'est complet qu'une fois l'instruction épuisée.
    this.#parcourir(valeurs, Infinity);
    return { changes: this.#cnx.affectedRows, lastInsertRowid: this.#cnx.lastInsertRowID };
  }
  finaliser() { this.#st.finalize(); }
}

/** Une connexion mozStorage habillée en `DatabaseSync`.
 *
 *  Les instructions préparées sont gardées, une par texte SQL, et finalisées à la
 *  fermeture. Deux raisons. mozStorage refuse de fermer une connexion qui en a encore
 *  d'ouvertes, et le noyau ne finalise jamais rien, `node:sqlite` le faisant pour lui.
 *  Et l'import prépare la même requête pour chaque annotation : sans le partage, une
 *  bibliothèque de dix mille annotations laissait dix mille instructions vivantes.
 *
 *  Le partage est sûr parce que chaque appel parcourt son instruction jusqu'au bout et
 *  la remet à zéro : il n'existe pas de parcours en cours qu'un second appel couperait. */
export function habiller(cnx: ConnexionMoz): DatabaseSync {
  const ouvertes = new Map<string, Instruction>();
  let fermee = false;
  const verifier = () => { if (fermee) throw new Error("ibid : la base est fermée"); };
  const base = {
    prepare(sql: string) {
      verifier();
      let i = ouvertes.get(sql);
      if (!i) ouvertes.set(sql, (i = new Instruction(cnx, cnx.createStatement(sql))));
      return i;
    },
    exec(sql: string) { verifier(); cnx.executeSimpleSQL(sql); },
    function(nom: string, a: unknown, b?: unknown) {
      verifier();
      const f = (typeof a === "function" ? a : b) as (...args: Valeur[]) => Valeur;
      // L'arité est celle de la fonction JavaScript, comme `node:sqlite` la déduit.
      cnx.createFunction(nom, f.length, {
        onFunctionCall(args: ValeursMoz) {
          const vals: Valeur[] = [];
          for (let i = 0; i < args.numEntries; i++) vals.push(lire(args, i));
          return f(...vals);
        },
      });
    },
    close() {
      if (fermee) return;
      for (const i of ouvertes.values()) i.finaliser();
      ouvertes.clear();
      cnx.close();
      fermee = true;
    },
    get isOpen() { return !fermee; },
  };
  return base as unknown as DatabaseSync;
}
