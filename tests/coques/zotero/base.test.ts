import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { habiller } from "../../../coques/zotero/base.ts";
import { migrer, lireMigrations } from "../../../noyau/modele/migrer.ts";
import { connexionMoz } from "./faux.ts";
import { dossierTemporaire } from "../../temporaire.ts";

const schema = (db: DatabaseSync) =>
  (db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY type, name").all())
    .map((l) => `${l.type} ${l.name} ${l.sql}`);

describe("la base du noyau, ouverte par mozStorage", () => {
  test("toutes les migrations passent, et donnent le même schéma que node:sqlite", () => {
    const d = dossierTemporaire("ibid-moz-");
    const cnx = connexionMoz(join(d, "moz.db"));
    const moz = habiller(cnx);
    moz.exec("PRAGMA foreign_keys = ON");
    const jouees = migrer(moz, lireMigrations());
    assert.equal(jouees.length, lireMigrations().length);
    assert.equal(migrer(moz, lireMigrations()).length, 0, "rejouable sans rien refaire");
    moz.close();

    const natif = new DatabaseSync(":memory:");
    migrer(natif, lireMigrations());
    const relu = new DatabaseSync(join(d, "moz.db"));
    try {
      assert.deepEqual(schema(relu), schema(natif));
    } finally { relu.close(); natif.close(); }
  });

  test("get, all et run rendent ce que node:sqlite rend", () => {
    const moz = habiller(connexionMoz(":memory:"));
    try {
      moz.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, nom TEXT, poids REAL, rien TEXT) STRICT");
      const r = moz.prepare("INSERT INTO t (nom, poids, rien) VALUES (?, ?, ?)").run("ἀπείκασον", 1.5, null);
      assert.equal(r.changes, 1);
      assert.equal(r.lastInsertRowid, 1);
      moz.prepare("INSERT INTO t (nom, poids, rien) VALUES (?, ?, ?)").run("b", 2, null);

      const l = moz.prepare("SELECT * FROM t WHERE id = ?").get(1)!;
      assert.deepEqual({ ...l }, { id: 1, nom: "ἀπείκασον", poids: 1.5, rien: null });
      assert.equal(Object.getPrototypeOf(l), null, "prototype nul, comme node:sqlite");
      assert.equal(moz.prepare("SELECT * FROM t WHERE id = ?").get(99), undefined);
      assert.deepEqual(moz.prepare("SELECT * FROM t WHERE id > ?").all(99), []);
      assert.deepEqual(moz.prepare("SELECT nom FROM t ORDER BY id").all().map((x) => x.nom), ["ἀπείκασον", "b"]);
      assert.equal(moz.prepare("DELETE FROM t").run().changes, 2);
    } finally { moz.close(); }
  });

  test("il refuse ce que node:sqlite refuse, au lieu d'écrire NULL", () => {
    const moz = habiller(connexionMoz(":memory:"));
    try {
      moz.exec("CREATE TABLE t (a TEXT)");
      const st = moz.prepare("INSERT INTO t VALUES (?)");
      assert.throws(() => st.run(undefined as never), /indéfini/);
      assert.throws(() => st.run({ a: 1 } as never), /objet refusé/);
      assert.throws(() => st.run(), /1 paramètre\(s\) attendu\(s\), 0 reçu/);
      assert.throws(() => st.run("a", "b"), /1 paramètre\(s\) attendu\(s\), 2 reçu/);
      assert.equal(moz.prepare("SELECT count(*) AS n FROM t").get()!.n, 0, "rien n'a été écrit");
    } finally { moz.close(); }
  });

  test("une même requête préparée mille fois ne laisse qu'une instruction, finalisée à la fermeture", () => {
    const cnx = connexionMoz(":memory:");
    const moz = habiller(cnx);
    moz.exec("CREATE TABLE t (a INTEGER)");
    for (let i = 0; i < 1000; i++) moz.prepare("INSERT INTO t VALUES (?)").run(i);
    assert.equal(cnx.instructionsCreees, 1);
    // La fausse connexion refuse de fermer avec une instruction vivante, comme mozStorage.
    moz.close();
    assert.equal(cnx.fermee, true);
    assert.throws(() => moz.prepare("SELECT 1"), /fermée/);
  });

  test("une fonction SQL du noyau s'enregistre, avec ses options", () => {
    const moz = habiller(connexionMoz(":memory:"));
    try {
      moz.function("doubler", { deterministic: true }, (x: unknown) => `${x}${x}`);
      assert.equal(moz.prepare("SELECT doubler(?) AS v").get("ab")!.v, "abab");
    } finally { moz.close(); }
  });

  test("la migration 024 garde les compteurs existants et accepte la source interne", () => {
    const db = new DatabaseSync(":memory:");
    try {
      const toutes = lireMigrations();
      migrer(db, toutes.filter((m) => m.id < "024"));
      db.prepare(`INSERT INTO zotero_sync_state (zotero_library_id, source, zotero_library_version, integral_at)
                  VALUES ('1', 'local', 30, '2026-12-01T00:00:00.000Z'), ('1', 'web', 8030, NULL)`).run();
      assert.throws(() => db.prepare(`INSERT INTO zotero_sync_state (zotero_library_id, source, zotero_library_version)
                                      VALUES ('1', 'interne', 1)`).run(), /CHECK/);
      migrer(db, toutes);
      assert.deepEqual(
        db.prepare("SELECT source, zotero_library_version AS v, integral_at AS i FROM zotero_sync_state ORDER BY source").all()
          .map((l) => ({ ...l })),
        [{ source: "local", v: 30, i: "2026-12-01T00:00:00.000Z" }, { source: "web", v: 8030, i: null }]);
      db.prepare(`INSERT INTO zotero_sync_state (zotero_library_id, source, zotero_library_version)
                  VALUES ('1', 'interne', 1)`).run();
      assert.throws(() => db.prepare(`INSERT INTO zotero_sync_state (zotero_library_id, source, zotero_library_version)
                                      VALUES ('1', 'autre', 1)`).run(), /CHECK/);
    } finally { db.close(); }
  });
});
