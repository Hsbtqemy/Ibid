// MOD-4 — corriger les métadonnées d'une citation, une à une et en lot. Trois règles : le
// titre et l'auteur sont au livre, donc à toutes ses citations ; Zotero fait foi pour les
// siens (invariant 4) ; un lot refusé n'a rien changé.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { corrigerLeLivre, changerDeLivre, auteursDuLivre, editions, nommerEdition, lireAuteurs, SousZotero } from "../../noyau/modele/editions.ts";
import { corrigerLot, etatDuLot, LotBloque, type Cochee } from "../../noyau/modele/lot.ts";
import { aModifier, modifier } from "../../noyau/modele/modifier.ts";
import { chercher } from "../../noyau/recherche/chercher.ts";
import { traiter } from "../../coques/web/api.ts";

type Base = ReturnType<typeof ouvrir>;
const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};
const dans = (db: Base, texte: string, source?: string): Cochee => {
  const x = saisir(db, { texte, langue: "fr" });
  if (source) changerDeLivre(db, x.version, livre(db, source)?.id ?? nommerEdition(db, source));
  return { passage: x.passage, version: x.version };
};
const livre = (db: Base, libelle: string) => editions(db).find((e) => e.libelle === libelle)!;
const livreDe = (db: Base, v: string) =>
  (db.prepare("SELECT e.label AS l FROM text_version v LEFT JOIN edition e ON e.id = v.edition_id WHERE v.id = ?").get(v) as { l: string | null }).l;
const deZotero = (db: Base) =>
  db.prepare("INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key) VALUES ('Z1','Phèdre, GF','users','0','ABCD2345')").run();

describe("corriger un livre", () => {
  test("un auteur donné à un livre vaut pour toutes ses citations, et se corrige", (ctx) => {
    const db = monter(ctx);
    dans(db, "la caverne", "La Republique"); dans(db, "le soleil", "La Republique");
    const id = livre(db, "La Republique").id;
    assert.equal(corrigerLeLivre(db, id, { titre: "La République", auteurs: "Platon" }), true);
    assert.equal(livre(db, "La République").id, id);
    const p = db.prepare("SELECT id FROM person WHERE name = 'Platon'").get() as { id: string };
    assert.equal(chercher(db, { auteurs: [p.id] }).total, 2);
    corrigerLeLivre(db, id, { auteurs: "Deleuze, Gilles ; Guattari, Félix" });
    assert.equal(auteursDuLivre(db, id), "Deleuze, Gilles ; Guattari, Félix");
    assert.equal(corrigerLeLivre(db, id, { auteurs: "Deleuze, Gilles ; Guattari, Félix" }), false, "rien n'a changé");
    corrigerLeLivre(db, id, { auteurs: "" });
    assert.equal(auteursDuLivre(db, id), "");
  });

  test("les auteurs se lisent d'un trait", () => {
    assert.deepEqual(lireAuteurs("Weil, Simone ; Platon ; ").map((a) => a.nom), ["Simone Weil", "Platon"]);
  });

  test("un livre de Zotero se corrige dans Zotero", (ctx) => {
    const db = monter(ctx);
    deZotero(db);
    assert.throws(() => corrigerLeLivre(db, "Z1", { auteurs: "Platon" }), SousZotero);
    assert.throws(() => corrigerLeLivre(db, "Z1", { titre: "Phèdre" }), SousZotero);
  });

  test("changer de livre suit l'œuvre, et refuse une annotation Zotero", (ctx) => {
    const db = monter(ctx);
    const a = dans(db, "la caverne", "Mauvais livre"), b = dans(db, "le soleil", "La République");
    const bon = livre(db, "La République").id;
    corrigerLeLivre(db, bon, { auteurs: "Platon" });
    assert.equal(changerDeLivre(db, a.version, bon), true);
    assert.equal(changerDeLivre(db, b.version, bon), false);
    const p = db.prepare("SELECT id FROM person WHERE name = 'Platon'").get() as { id: string };
    assert.equal(chercher(db, { auteurs: [p.id] }).total, 2);
    db.prepare("UPDATE text_version SET origin = 'zotero_annotation' WHERE id = ?").run(b.version);
    assert.throws(() => changerDeLivre(db, b.version, livre(db, "Mauvais livre").id), SousZotero);
  });
});

describe("corriger en lot", () => {
  test("l'état dit les livres, leurs citations non cochées, et les langues", (ctx) => {
    const db = monter(ctx);
    const a = dans(db, "un", "A"); dans(db, "deux", "A");
    const c = dans(db, "trois");
    const e = etatDuLot(db, [a, c]);
    assert.deepEqual(e.livres.map((l) => [l.libelle, l.cochees, l.citations]), [["A", 1, 2]]);
    assert.equal(e.sansLivre, 1);
    assert.deepEqual(e.langues, [{ langue: "fr", n: 2 }]);
  });

  test("auteur, éditeur, langue et livre, en une fois", (ctx) => {
    const db = monter(ctx);
    const l = [dans(db, "un", "A"), dans(db, "deux", "B"), dans(db, "trois")];
    assert.deepEqual(corrigerLot(db, l, { auteurs: "Platon", publication: { editeur: "GF" }, langue: "grc" }),
                     { deplacees: 0, livres: 2, langue: 3, sansLivre: 1 });
    assert.deepEqual(["A", "B"].map((x) => auteursDuLivre(db, livre(db, x).id)), ["Platon", "Platon"]);
    const r = corrigerLot(db, l, { livre: "Œuvres", titre: "Œuvres complètes", auteurs: "Platon" });
    assert.equal(r.deplacees, 3);
    assert.deepEqual(l.map((x) => livreDe(db, x.version)), Array(3).fill("Œuvres complètes"));
  });

  test("ce qui est refusé n'a rien changé", (ctx) => {
    const db = monter(ctx);
    const a = dans(db, "un", "A"), b = dans(db, "deux", "B"), c = dans(db, "trois");
    assert.throws(() => corrigerLot(db, [a, b], { titre: "X" }), LotBloque);
    assert.throws(() => corrigerLot(db, [c], { auteurs: "Platon" }), LotBloque);
    assert.throws(() => corrigerLot(db, [a, b], { auteurs: "Platon", langue: "fr_FR" }));
    assert.equal(auteursDuLivre(db, livre(db, "A").id), "");
    deZotero(db);
    changerDeLivre(db, b.version, "Z1");
    assert.throws(() => corrigerLot(db, [a, b], { auteurs: "Platon" }), /Zotero fait foi/);
    assert.equal(auteursDuLivre(db, livre(db, "A").id), "");
  });

  test("par la couture, un champ inconnu ou mal typé est refusé", async (ctx) => {
    const db = monter(ctx);
    const a = dans(db, "un", "A");
    const poster = (corps: unknown) => traiter(db, { methode: "POST", chemin: "/api/lot/corriger", parametres: new URLSearchParams(), corps });
    assert.equal((await poster({ versions: [a.version], auteurs: "Platon", publication: { date: "2002" } })).statut, 200);
    assert.equal(auteursDuLivre(db, livre(db, "A").id), "Platon");
    assert.equal((await poster({ versions: [a.version], auteurs: 3 })).statut, 400);
    assert.equal((await poster({ versions: [a.version], publication: { couleur: "x" } })).statut, 400);
  });
});

describe("corriger une à une", () => {
  test("« Modifier » corrige le livre, ou en change", (ctx) => {
    const db = monter(ctx);
    const a = dans(db, "un", "A"); dans(db, "deux", "A");
    const vu = aModifier(db, a.version);
    assert.deepEqual(vu.livres.map((l) => [l.libelle, l.auteurs, l.citations]), [["A", "", 2]]);
    assert.equal(vu.versions[0]!.livreModifiable, true);
    modifier(db, a.version, { livres: [{ edition: vu.livres[0]!.edition, titre: "Alpha", auteurs: "Platon" }] });
    assert.deepEqual(aModifier(db, a.version).livres.map((l) => [l.libelle, l.auteurs]), [["Alpha", "Platon"]]);
    modifier(db, a.version, { versions: [{ version: a.version, livre: "Un livre neuf" }] });
    assert.equal(livreDe(db, a.version), "Un livre neuf");
    assert.equal(livre(db, "Alpha").versions, 1, "l'autre citation n'a pas bougé");
  });
});
