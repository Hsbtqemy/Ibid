// IHM-1 / MOD — la page d'une œuvre, côté noyau : les groupes par livre, la frise, ce
// que l'œuvre porte.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { oeuvreDeTitre, auteurDeNom } from "../../noyau/modele/oeuvres.ts";
import { nommerEdition } from "../../noyau/modele/editions.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { ficheDOeuvre, decrireOeuvre, diviser, retirerDivision, valeurDeCle, OeuvreInconnue } from "../../noyau/modele/fiche-oeuvre.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** La République : trois citations placées en Stephanus, une sans adresse. */
const republique = (db: ReturnType<typeof ouvrir>) => {
  const rep = oeuvreDeTitre(db, "La République", "République, La");
  auteurDeNom(db, rep, "Platon");
  const ed = nommerEdition(db, "Les Belles Lettres 1932", rep);
  const pose = (texte: string, libelle: string, debut: Array<string | number>) =>
    saisir(db, { texte, langue: "grc", oeuvre: rep, edition: ed, adresse: { systeme: "stephanus", libelle, debut } });
  const a = pose("ἡ σπηλαιώδης οἴκησις", "Rép. 514a", [514, "a"]);
  const b = pose("τὸν ἥλιον", "Rép. 516b", [516, "b"]);
  const c = pose("ἡ μίμησις", "Rép. 598b", [598, "b"]);
  const d = saisir(db, { texte: "une citation sans adresse", langue: "fr", oeuvre: rep });
  return { rep, ed, a, b, c, d };
};

describe("la page d'une œuvre", () => {
  test("sans découpage : un groupe dans l'ordre du texte, et ce qui n'a pas d'adresse à part", (ctx) => {
    const db = monter(ctx);
    const { rep, a, b, c, d } = republique(db);
    const f = ficheDOeuvre(db, rep);
    assert.deepEqual([f.titre, f.auteurs, f.citations, f.placees], ["La République", ["Platon"], 4, 3]);
    assert.equal(f.systeme?.id, "stephanus");
    assert.deepEqual(f.groupes.map((g) => [g.libelle, g.passages]), [[null, [a.passage, b.passage, c.passage]]]);
    assert.deepEqual(f.sansAdresse, [d.passage]);
    assert.deepEqual(f.livres.map((l) => [l.libelle, l.citations]), [["Les Belles Lettres 1932", 3]]);
  });

  test("un roman cité à la page : un groupe par édition, dans l'ordre des pages", (ctx) => {
    const db = monter(ctx);
    const swann = oeuvreDeTitre(db, "Du côté de chez Swann");
    const folio = nommerEdition(db, "Folio", swann), pleiade = nommerEdition(db, "Pléiade", swann);
    const pose = (edition: string, page: string) =>
      saisir(db, { texte: page, langue: "fr", edition, locator: page, typeLocator: "page" }).passage;
    const p = pose(pleiade, "5"), f12 = pose(folio, "12"), f9 = pose(folio, "9");
    const nue = saisir(db, { texte: "sans page", langue: "fr", edition: folio }).passage;
    const f = ficheDOeuvre(db, swann);
    assert.deepEqual(f.groupes.map((g) => [g.libelle, g.passages, g.premiere, g.derniere]),
      [["Folio", [f9, f12], "p. 9", "p. 12"], ["Pléiade", [p], "p. 5", "p. 5"]]);
    assert.deepEqual([f.placees, f.sansAdresse, f.frise], [3, [nue], null]);
  });

  test("avec un découpage : chaque citation tombe dans son livre, et la frise en prend les bornes", (ctx) => {
    const db = monter(ctx);
    const { rep, a, b, c } = republique(db);
    diviser(db, rep, { systeme: "stephanus", libelle: "Livre VII", debut: [514, "a"], fin: [541, "b"] });
    const x = diviser(db, rep, { systeme: "stephanus", libelle: "Livre X", debut: [595, "a"], fin: [621, "d"] });
    const f = ficheDOeuvre(db, rep);
    assert.deepEqual(f.groupes.map((g) => [g.libelle, g.passages.length, g.premiere, g.derniere]),
      [["Livre VII", 2, "Rép. 514a", "Rép. 516b"], ["Livre X", 1, "Rép. 598b", "Rép. 598b"]]);
    assert.equal(f.frise!.marques.find((m) => m.passage === a.passage)!.position, 0);
    assert.equal(f.frise!.divisions.at(-1)!.a, 1);
    assert.ok(f.frise!.marques.find((m) => m.passage === b.passage)!.position <
              f.frise!.marques.find((m) => m.passage === c.passage)!.position);
    retirerDivision(db, x);
    assert.deepEqual(ficheDOeuvre(db, rep).groupes.map((g) => g.libelle), ["Livre VII", "hors du découpage"]);
  });

  test("l'abréviation, les autres noms et le système se décrivent ; les travaux se comptent", (ctx) => {
    const db = monter(ctx);
    const { rep, a, b } = republique(db);
    decrireOeuvre(db, rep, { abreviation: "Rép.", autresNoms: ["Politeia", "Πολιτεία", "Politeia", " "], systeme: "stephanus" });
    const ch = creerCollection(db, "Chapitre II");
    citer(db, { passage: a.passage, collection: ch.id, versions: [a.version] });
    citer(db, { passage: b.passage, collection: ch.id, versions: [b.version] });
    const f = ficheDOeuvre(db, rep);
    assert.deepEqual([f.abreviation, f.autresNoms], ["Rép.", ["Politeia", "Πολιτεία"]]);
    assert.deepEqual(f.travaux.map((t) => [t.libelle, t.citations]), [["Chapitre II", 2]]);
    assert.throws(() => ficheDOeuvre(db, "inconnue"), OeuvreInconnue);
  });

  test("la valeur d'une clé place, elle n'ordonne pas", () => {
    assert.ok(valeurDeCle("00000514.a") < valeurDeCle("00000514.e"));
    assert.ok(valeurDeCle("00000514.e~") < valeurDeCle("00000515.a"));
    assert.equal(valeurDeCle("00000003"), 3);
  });
});

describe("l'abréviation de l'œuvre, devant le lieu", () => {
  test("elle s'écrit devant un lieu qui ne la porte pas, et jamais deux fois", async (ctx) => {
    const { abreger } = await import("../../noyau/modele/oeuvres.ts");
    assert.equal(abreger("514 a", "Rép."), "Rép. 514 a");
    assert.equal(abreger("Rép. 514a", "Rép."), "Rép. 514a", "déjà là : rien ne s'ajoute");
    assert.equal(abreger("Rep. 514a", "Rép."), "Rep. 514a", "comparés pliés, casse et accents à part");
    assert.equal(abreger("514 a", null), "514 a");
    assert.equal(abreger("514 a", "  "), "514 a");
    assert.equal(abreger(null, "Rép."), null);
    void ctx;
  });

  test("le lieu de la liste, la référence copiée et le reçu la portent ; l'index des passages cités non", async (ctx) => {
    const db = monter(ctx);
    const rep = oeuvreDeTitre(db, "La République", "République, La");
    const ed = nommerEdition(db, "Les Belles Lettres 1932", rep);
    const s = saisir(db, { texte: "ἡ σπηλαιώδης οἴκησις", langue: "grc", oeuvre: rep, edition: ed,
                           locator: "273", typeLocator: "page",
                           adresse: { systeme: "stephanus", libelle: "514 a", debut: [514, "a"] } });
    const { parVersion, recu } = await import("../../noyau/modele/saisie.ts");
    const { reference } = await import("../../noyau/rendu/formes.ts");
    const { chercher } = await import("../../noyau/recherche/chercher.ts");
    const { indexer } = await import("../../noyau/modele/indexer.ts");
    assert.equal(parVersion(db, s.version)!.adresse, "514 a", "sans abréviation, le libellé tel quel");

    decrireOeuvre(db, rep, { abreviation: "Rép." });
    const t = parVersion(db, s.version)!;
    assert.equal(t.adresse, "Rép. 514 a");
    assert.equal(t.adresseNue, "514 a");
    assert.equal(reference(t), "Les Belles Lettres 1932, Rép. 514 a, p. 273");
    assert.equal(recu(db, s).adresse, "Rép. 514 a");
    indexer(db);
    const r = chercher(db, { oeuvres: [rep] });
    assert.equal(r.trouvailles[0]!.adresse, "Rép. 514 a");
    // Le libellé enregistré n'a pas bougé : c'est une forme d'affichage.
    assert.equal((db.prepare("SELECT label FROM locus WHERE passage_id = ?").get(s.passage) as { label: string }).label, "514 a");
  });
});
