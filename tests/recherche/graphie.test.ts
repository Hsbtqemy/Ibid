// RCH — la graphie grecque proposée quand une recherche en lettres latines ne rend rien
// (écran 8). Proposée, jamais appliquée : la liste reste celle des mots tapés.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { indexer } from "../../noyau/modele/indexer.ts";
import { motEnGrec, graphieGrecque, lecturesLongues, suggererGraphie } from "../../noyau/recherche/graphie.ts";
import { traiter } from "../../coques/web/api.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("la graphie grecque", () => {
  test("l'exemple de la maquette, et les digrammes de l'usage savant", () => {
    assert.equal(motEnGrec("apeikason"), "απεικασον");
    assert.equal(motEnGrec("philosophia"), "φιλοσοφια");
    assert.equal(motEnGrec("psychē"), "ψυχη");
    assert.equal(motEnGrec("logos"), "λογος", "le sigma final en fin de mot");
    assert.equal(motEnGrec("angelos"), "αγγελος", "le gamma nasal");
    assert.equal(motEnGrec("hēlios"), "ηλιος", "le h initial est l'esprit, il tombe");
    assert.equal(motEnGrec("Theos"), "θεος");
  });

  test("ce qui n'est pas en lettres latines ne se propose pas", () => {
    assert.equal(motEnGrec("ἀπείκασον"), null);
    assert.equal(motEnGrec("514a"), null);
    assert.equal(graphieGrecque("eidos idea"), "ειδος ιδεα");
    assert.equal(graphieGrecque("eidos 3"), null);
    assert.equal(graphieGrecque("  "), null);
  });

  test("la suggestion ne se fait que si la base a du grec, et si elle rend quelque chose", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "une citation française", langue: "fr" });
    indexer(db);
    assert.equal(suggererGraphie(db, { texte: "apeikason" }), null, "pas de grec dans la base");
    saisir(db, { texte: "Μετὰ ταῦτα δή, εἶπον, ἀπείκασον", langue: "grc" });
    indexer(db);
    assert.deepEqual(suggererGraphie(db, { texte: "apeikason" }), { texte: "απεικασον", total: 1 });
    assert.equal(suggererGraphie(db, { texte: "eidos" }), null, "la graphie ne rend rien : rien n'est proposé");
    assert.equal(suggererGraphie(db, { texte: "apeikason", accentsExacts: true }), null);
  });

  test("sans macron, les lectures longues s'essaient : « psyche » mène à ψυχή", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "ἡ ψυχὴ ἀθάνατός ἐστι", langue: "grc" });
    saisir(db, { texte: "ὁ λόγος", langue: "grc" });
    indexer(db);
    assert.deepEqual(suggererGraphie(db, { texte: "psyche" }), { texte: "ψυχη", total: 1 });
    assert.deepEqual(suggererGraphie(db, { texte: "logos" }), { texte: "λογος", total: 1 }, "la lecture brève d'abord");
    assert.equal(suggererGraphie(db, { texte: "eidos" }), null, "aucune lecture ne rend rien");
    assert.deepEqual(lecturesLongues("eros").sort(), ["ερως", "ηρος", "ηρως"]);
    assert.deepEqual(lecturesLongues("psychē"), [], "le macron a déjà tranché");
    assert.deepEqual(lecturesLongues("oeoeoe"), [], "trop de voyelles : on s'en tient à la première lecture");
  });

  test("la couture la rend à part, et la liste reste vide", async (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "Μετὰ ταῦτα δή, εἶπον, ἀπείκασον", langue: "grc" });
    indexer(db);
    const r = (await traiter(db, { methode: "GET", chemin: "/api/chercher", parametres: new URLSearchParams("texte=apeikason") })).corps as
      { total: number; trouvailles: unknown[]; suggestion: { texte: string; total: number } | null };
    assert.equal(r.total, 0);
    assert.equal(r.trouvailles.length, 0, "rien d'approchant ne se mêle à la liste");
    assert.deepEqual(r.suggestion, { texte: "απεικασον", total: 1 });
    const trouve = (await traiter(db, { methode: "GET", chemin: "/api/chercher", parametres: new URLSearchParams("texte=απεικασον") })).corps as
      { total: number; suggestion: unknown };
    assert.equal(trouve.total, 1);
    assert.equal(trouve.suggestion, null);
  });
});
