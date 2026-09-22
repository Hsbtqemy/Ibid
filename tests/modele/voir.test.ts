// MOD-1 — tout ce qui pend d'une citation, lu en un seul endroit.
//
// Le pendant de `supprimer` : ce que l'un annonce avant d'effacer, l'autre le montre sans
// menacer. Les deux lisent les mêmes tables ; cet essai garde qu'ils disent la même chose.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import { creer, affecter } from "../../noyau/modele/concepts.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { creerCloze, creerConfrontation, suspendre } from "../../noyau/memo/cartes.ts";
import { supprimer } from "../../noyau/modele/supprimer.ts";
import { voir, Introuvable } from "../../noyau/modele/voir.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("voir une citation", () => {
  test("elle montre tout ce qui pend d'elle, et ce que supprimer annoncerait", (ctx) => {
    const db = monter(ctx);
    const quand = new Date("2026-09-22T09:00:00.000Z");
    const { passage, version } = saisir(db, {
      texte: "τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι", langue: "grc",
      adresse: { systeme: "diels-kranz", libelle: "DK 28 B 3", debut: [28, "B", 3] },
      ocr: { moteur: "tesseract", versionMoteur: "5.3.4", langue: "grc", confiance: 0.7 },
    });
    const trad = versionner(db, {
      passage, texte: "car c'est le même, penser et être", langue: "fr",
      derivedeDe: version, traducteur: "Beaufret, Jean",
    });
    affecter(db, passage, creer(db, "être").id);
    const col = creerCollection(db, "chapitre II");
    const u = citer(db, { passage, collection: col.id, claim: "l'identité du penser et de l'être" });
    const trous = creerCloze(db, version, [{ debut: 0, fin: 2 }], quand);
    creerConfrontation(db, version, trad, quand);
    suspendre(db, trous);

    const v = voir(db, version);
    assert.equal(v.citation.texte, "τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι");
    assert.equal(v.role, "original");
    assert.equal(v.origine.de, "manual");
    assert.deepEqual(v.passage.adresses.map((a) => [a.libelle, a.preferee]), [["DK 28 B 3", true]]);
    assert.deepEqual(v.passage.versions.map((x) => [x.langue, x.base, x.traducteurs]),
                     [["grc", true, []], ["fr", false, ["Beaufret, Jean"]]]);
    assert.deepEqual(v.derivees.map((d) => d.id), [trad]);
    assert.deepEqual(v.tags, ["être"]);
    assert.deepEqual(v.usages, [{ id: u.id, collection: "chapitre II",
                                  claim: "l'identité du penser et de l'être", contexte: null }]);
    assert.deepEqual(v.cartes.map((c) => [c.libelle, c.suspendue]),
                     [["texte à trous", "manual"], ["version contre version", null]]);
    assert.equal(v.lecture?.moteur, "tesseract");
    assert.equal(v.lecture?.relueLe, null, "à vérifier");

    // Ce que `supprimer` annoncerait se lit ici sans menacer : mêmes comptes.
    const c = supprimer(db, version);
    assert.equal(c.cartes, v.cartes.length);
    assert.equal(c.lecture, v.lecture !== null);
    assert.equal(c.derivees, v.derivees.length);
    assert.equal(c.usages, v.usages.length);

    // Vue depuis la traduction : le passage est le même, la citation non.
    const w = voir(db, trad);
    assert.equal(w.passage.id, passage);
    assert.equal(w.tireeDe, version);
    assert.deepEqual(w.citation.traducteurs, ["Beaufret, Jean"]);
    assert.deepEqual(w.derivees, []);
    assert.equal(w.cartes.length, 1, "la confrontation la nomme, les trous non");
  });

  test("une citation qui n'existe pas se dit", (ctx) => {
    const db = monter(ctx);
    assert.throws(() => voir(db, "PAS_UNE_VERSION"), Introuvable);
  });
});
