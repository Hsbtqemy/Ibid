// RCH / MOD-2 — la page des tags, éprouvée côté noyau : fusionner sans rien perdre,
// proposer les paires qui se ressemblent, et garder un refus.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import {
  creer, affecter, promouvoir, conceptsDe, fusionner, declarerDistincts, liberer, origineDe, parLibelle,
  FusionRefusee, NoeudPorteur,
} from "../../noyau/modele/concepts.ts";
import { tagsQuiSeRessemblent } from "../../noyau/recherche/approchant.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};
const passage = (db: ReturnType<typeof ouvrir>, t: string) => saisir(db, { texte: t, langue: "fr" }).passage;

describe("fusionner deux tags", () => {
  test("les citations passent sur celui qu'on garde, et l'autre disparaît", (ctx) => {
    const db = monter(ctx);
    const [p1, p2, p3] = ["un", "deux", "trois"].map((t) => passage(db, `citation ${t}`));
    const edu = creer(db, "éducation"), sans = creer(db, "education");
    affecter(db, p1!, edu.id);
    affecter(db, p2!, sans.id);
    affecter(db, p3!, edu.id);
    affecter(db, p3!, sans.id, { origine: "zotero" });
    assert.deepEqual(fusionner(db, edu.id, sans.id), { citations: 1, label: "éducation" });
    assert.equal(parLibelle(db, "education"), null);
    for (const p of [p1!, p2!, p3!]) assert.deepEqual(conceptsDe(db, p).map((c) => c.label), ["éducation"]);
    assert.equal(origineDe(db, p3!, edu.id), "manual", "la main l'emporte");
  });

  test("les nœuds qui pendaient de l'absorbé pendent du gardé, qui entre au thésaurus", (ctx) => {
    const db = monter(ctx);
    const paideia = promouvoir(db, creer(db, "paideia").id);
    const enfant = promouvoir(db, creer(db, "musique").id, paideia.id);
    const libre = creer(db, "éducation");
    fusionner(db, libre.id, paideia.id);
    const g = parLibelle(db, "éducation")!;
    assert.equal(g.nature, "thesaurus");
    assert.equal(parLibelle(db, "musique")!.parent, g.id);
    assert.equal(enfant.id, parLibelle(db, "musique")!.id);
  });

  test("une recherche sauvegardée qui nommait l'absorbé nomme le gardé", (ctx) => {
    const db = monter(ctx);
    const a = creer(db, "Muses"), b = creer(db, "muses");
    db.prepare("INSERT INTO saved_search (id, label, sort_label, predicate) VALUES ('r', 'r', 'r', ?)")
      .run(JSON.stringify({ concepts: [b.id, a.id] }));
    fusionner(db, a.id, b.id);
    const p = JSON.parse((db.prepare("SELECT predicate FROM saved_search").get() as { predicate: string }).predicate);
    assert.deepEqual(p.concepts, [a.id]);
  });

  test("ce qui fermerait une boucle est refusé, et rien ne bouge", (ctx) => {
    const db = monter(ctx);
    const haut = promouvoir(db, creer(db, "rhétorique").id);
    const bas = promouvoir(db, creer(db, "métaphore").id, haut.id);
    assert.throws(() => fusionner(db, bas.id, haut.id), FusionRefusee);
    assert.throws(() => fusionner(db, bas.id, bas.id), FusionRefusee);
    assert.ok(parLibelle(db, "rhétorique"));
  });
});

describe("rendre libre", () => {
  test("un nœud quitte l'arbre ; un nœud porteur est refusé", (ctx) => {
    const db = monter(ctx);
    const haut = promouvoir(db, creer(db, "rhétorique").id);
    const bas = promouvoir(db, creer(db, "métaphore").id, haut.id);
    assert.throws(() => liberer(db, haut.id), NoeudPorteur);
    assert.deepEqual([liberer(db, bas.id).nature, liberer(db, bas.id).parent], ["free", null]);
  });
});

describe("les tags qui se ressemblent", () => {
  test("à l'accent ou à la casse près, ou contenus mot pour mot ; le plus porté d'abord", (ctx) => {
    const db = monter(ctx);
    const p = passage(db, "une citation");
    const edu = creer(db, "éducation");
    affecter(db, p, edu.id);
    creer(db, "education");
    creer(db, "caverne");
    creer(db, "allégorie de la caverne");
    creer(db, "art");
    creer(db, "partage");
    const paires = tagsQuiSeRessemblent(db).map((x) => [x.a.label, x.b.label, x.raison]);
    assert.deepEqual(paires.length, 2);
    assert.deepEqual(paires[0], ["éducation", "education", "à l'accent ou à la casse près"]);
    assert.equal(paires[1]![2], "l'un contient l'autre");
  });

  test("« ce sont deux tags » se garde", (ctx) => {
    const db = monter(ctx);
    const a = creer(db, "Muses"), b = creer(db, "muses");
    assert.equal(tagsQuiSeRessemblent(db).length, 1);
    declarerDistincts(db, b.id, a.id);
    declarerDistincts(db, a.id, b.id);
    assert.equal(tagsQuiSeRessemblent(db).length, 0);
  });
});
