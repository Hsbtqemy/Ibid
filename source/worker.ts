// Le noyau d'Ibid, inchangé, dans un worker : SQLite WebAssembly, fichier OPFS.
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import { traiter } from "IBID/coques/web/api.ts";
import { migrer } from "IBID/noyau/modele/migrer.ts";
import { GRAINES } from "./graines.ts";

/** L'API de `node:sqlite` dont le noyau se sert, au-dessus de sqlite-wasm. */
function habiller(s, d) {
  return {
    prepare(sql) {
      const pas = (v, max) => {
        const st = d.prepare(sql);
        try {
          if (v.length) st.bind(v.length === 1 && v[0] && typeof v[0] === "object" && !ArrayBuffer.isView(v[0]) ? v[0] : v);
          const r = [];
          while (r.length < max && st.step()) {
            const o = Object.create(null);
            for (let i = 0; i < st.columnCount; i++) o[st.getColumnName(i)] = st.get(i);
            r.push(o);
          }
          return r;
        } finally { st.finalize(); }
      };
      return { get: (...v) => pas(v, 1)[0], all: (...v) => pas(v, Infinity),
               run(...v) { pas(v, Infinity); return { changes: d.changes(), lastInsertRowid: 0 }; } };
    },
    exec(x) { d.exec(x); },
    function(n, a, b) { const f = typeof a === "function" ? a : b; d.createFunction(n, (_p, ...x) => f(...x), { arity: f.length, deterministic: true }); },
    close() { d.close(); },
    get isOpen() { return true; },
    get isTransaction() { return !s.capi.sqlite3_get_autocommit(d.pointer); },
  };
}

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let db;
const pret = (async () => {
  const t = performance.now();
  const s = await sqlite3InitModule();
  // La page qu'on vient de quitter peut tenir encore le fichier un instant : un seul
  // worker l'ouvre à la fois. On insiste une dizaine de secondes, puis on le dit.
  let pool, essais = 0;
  for (;;) {
    try { pool = await s.installOpfsSAHPoolVfs({ name: "ibid-essai", forceReinitIfPreviouslyFailed: true }); break; }
    catch (e) {
      if (++essais > 40) throw new Error("La base est tenue ailleurs, ou ce navigateur refuse le stockage : fermer les autres fenêtres de l'essai, puis rouvrir. (" + (e?.message ?? e) + ")");
      await attendre(250);
    }
  }
  const neuve = !pool.getFileNames().includes("/ibid.db");
  db = habiller(s, new pool.OpfsSAHPoolDb("/ibid.db"));
  db.exec("PRAGMA foreign_keys = ON");
  const migrations = migrer(db).length;
  const refus = [];
  if (neuve) for (const g of GRAINES) {
    const r = await traiter(db, { methode: "POST", chemin: "/api/citer", parametres: new URLSearchParams(), corps: g }, contexte);
    if (r.statut !== 200) refus.push(r.corps);
  }
  return { ms: Math.round(performance.now() - t), migrations, neuve, essais, refus, sqlite: s.version.libVersion };
})();

const seule = { chemin: "/ibid.db", nom: "essai iPad" };
const contexte = { bases: { ouverte: () => seule, recentes: () => [],
  changer() { throw new Error("l'essai n'a qu'une base"); }, oublier() {} } };

let file = pret.catch(() => {});
onmessage = (e) => {
  const { id, methode, url, corps } = e.data;
  file = file.then(async () => {
    try {
      const p = await pret;
      if (url === "/__pret") return postMessage({ id, statut: 200, corps: { ...p, citations: Number(db.prepare("SELECT count(*) AS n FROM passage").get().n) } });
      const u = new URL(url, "http://x");
      const r = await traiter(db, { methode, chemin: u.pathname, parametres: u.searchParams, ...(corps === undefined ? {} : { corps }) }, contexte);
      postMessage({ id, statut: r.statut, corps: r.corps });
    } catch (x) { postMessage({ id, statut: 500, corps: { erreur: String(x?.message ?? x) } }); }
  });
};
