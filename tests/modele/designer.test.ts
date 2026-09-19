import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { designer, expliquer, Aucune, Ambigue } from "../../noyau/modele/designer.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("désigner une citation", () => {
  test("une désignation sans ambiguïté rend le passage autant que la version", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    // Le passage vient avec, parce que c'est lui que visent les tags et les usages :
    // une commande qui ne rendrait que la version obligerait chaque appelant à faire
    // la traduction, donc à la faire parfois mal.
    assert.deepEqual(designer(db, { trouve: "le style" }),
                     { version, passage, texte: "le style est l'homme même" });
    assert.deepEqual(designer(db, { version }).passage, passage);
  });

  test("l'ambiguïté se refuse au lieu de se trancher toute seule", (ctx) => {
    const db = monter(ctx);
    const a = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    const b = saisir(db, { texte: "le style de Buffon", langue: "fr" });

    // Agir sur « la première qui répond » ferait le geste sur la mauvaise sans le dire,
    // et c'est irrattrapable pour une suppression.
    let e: unknown;
    try { designer(db, { trouve: "le style" }); } catch (x) { e = x; }
    assert.ok(e instanceof Ambigue, "le refus porte les candidates avec lui");
    assert.equal(e.candidates.length, 2);
    // Le refus se lit : il nomme les candidates, avec de quoi les départager.
    const dit = expliquer(e);
    assert.match(dit, /Préciser --version/);
    for (const v of [a.version, b.version]) assert.ok(dit.includes(v), `${v} est nommée`);
  });

  test("ce qui n'existe pas se refuse en le disant", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    assert.throws(() => designer(db, { trouve: "rien de tel ici" }), Aucune);
    assert.throws(() => designer(db, { version: "01INEXISTANT" }), Aucune);
    assert.throws(() => designer(db, {}), Aucune);
    assert.match(expliquer(new Aucune("Rien pour « x ».")), /Rien pour/);
    // Ce qui n'est ni l'un ni l'autre ressort tel quel : avaler une erreur inconnue
    // en ferait un « rien trouvé » trompeur.
    assert.throws(() => expliquer(new TypeError("autre chose")), TypeError);
  });

  test("un index périmé s'annonce avant la liste des candidates", (ctx) => {
    const db = monter(ctx);
    const { version } = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    // Une clé de repli d'une autre règle : la citation cesse d'être retrouvable, et
    // une liste donnée pour entière ne l'est plus. L'invariant 7 veut que ça se dise.
    db.prepare("UPDATE text_version_fold SET rule_version = 0 WHERE version_id = ?").run(version);

    const dits: string[] = [];
    assert.throws(() => designer(db, { trouve: "le style" }, (m) => dits.push(m)), Aucune);
    assert.equal(dits.length, 1, "l'alerte est passée à l'appelant");
    assert.match(dits[0]!, /indexer/);
    // Sans l'avertisseur, rien ne s'affiche : c'est l'appelant qui sait où il écrit.
    assert.throws(() => designer(db, { trouve: "le style" }), Aucune);
  });
});
