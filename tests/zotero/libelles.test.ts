import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { rapatrier } from "../../noyau/zotero/cache.ts";
import { relibeller } from "../../noyau/zotero/libelles.ts";
import { seul } from "../seul.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const notice = (cle: string, data: Record<string, unknown>) =>
  ({ key: cle, version: 1, data: { key: cle, itemType: "journalArticle", ...data } });

describe("recalculer les libellés depuis le cache", () => {
  test("un libellé posé par une règle ancienne se corrige sans rouvrir Zotero", (ctx) => {
    const db = monter(ctx);
    const { edition } = rapatrier(db, "2979700", "local",
      notice("ABCD", { title: "Héroïsme contrarié", date: "2021-11-22" }));
    // L'état d'avant : la règle mettait la date entière.
    db.prepare("UPDATE edition SET label = ? WHERE id = ?")
      .run("Héroïsme contrarié (2021-11-22)", edition);

    const annonce = relibeller(db);
    assert.equal(annonce.length, 1);
    assert.equal(seul(annonce, "relibellé").avant, "Héroïsme contrarié (2021-11-22)");
    assert.equal(seul(annonce, "relibellé").apres, "Héroïsme contrarié (2021)");
    assert.equal(db.prepare("SELECT label l FROM edition").get()!.l,
                 "Héroïsme contrarié (2021-11-22)", "sans --ecrire, rien n'est touché");

    relibeller(db, { ecrire: true });
    assert.equal(db.prepare("SELECT label l FROM edition").get()!.l, "Héroïsme contrarié (2021)");
    // Et c'est idempotent : une seconde passe ne trouve plus rien.
    assert.deepEqual(relibeller(db, { ecrire: true }), []);
  });

  test("une édition sans cache n'est pas touchée", (ctx) => {
    const db = monter(ctx);
    // Une édition saisie à la main, qui ne vient d'aucune notice : rien à recalculer,
    // et surtout rien à écraser — son libellé n'appartient pas à Zotero.
    db.prepare(`INSERT INTO work (id, title, sort_title) VALUES ('W','Fragments','Fragments')`).run();
    db.prepare(`INSERT INTO edition (id, work_id, label) VALUES ('E','W','Diels-Kranz, 6e éd.')`).run();
    assert.deepEqual(relibeller(db, { ecrire: true }), []);
    assert.equal(db.prepare("SELECT label l FROM edition WHERE id = 'E'").get()!.l, "Diels-Kranz, 6e éd.");
  });

  test("un cache illisible fait passer son édition, pas échouer les autres", (ctx) => {
    const db = monter(ctx);
    rapatrier(db, "2979700", "local", notice("ABCD", { title: "Héroïsme contrarié", date: "2021-11-22" }));
    db.prepare("UPDATE edition SET label = 'ancien'").run();
    db.prepare(`INSERT INTO zotero_item_cache (zotero_library_id, zotero_item_key,
                  zotero_item_version, fields_json, fetched_at)
                VALUES ('2979700','CASSE',1,'{ceci n''est pas du JSON','now')`).run();
    db.prepare(`INSERT INTO work (id, title, sort_title) VALUES ('W2','x','x')`).run();
    db.prepare(`INSERT INTO edition (id, work_id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES ('E2','W2','intact','users','2979700','CASSE')`).run();

    const c = relibeller(db, { ecrire: true });
    assert.equal(c.length, 1, "seule celle dont le cache se lit a changé");
    assert.equal(db.prepare("SELECT label l FROM edition WHERE id = 'E2'").get()!.l, "intact");
  });
});
