// IHM-1 — modifier une citation, éprouvé. Deux règles : l'écran sait d'avance ce qu'une
// correction toucherait, et l'enregistrement est tout ou rien.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import { creer as creerTag, affecter, conceptsDe } from "../../noyau/modele/concepts.ts";
import { creer as creerDossier, dossiersDe } from "../../noyau/modele/dossiers.ts";
import { creerCloze, lire } from "../../noyau/memo/cartes.ts";
import { aModifier, modifier, VersionEtrangere } from "../../noyau/modele/modifier.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const texteDe = (db: ReturnType<typeof ouvrir>, v: string) =>
  String((db.prepare("SELECT text_raw AS t FROM text_version WHERE id = ?").get(v) as { t: string }).t);

describe("ce que l'écran « Modifier » charge", () => {
  test("chaque version avec sa page, ses marques et ses cartes", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "Ἰδὲ γὰρ ἀνθρώπους", langue: "grc", locator: "273", typeLocator: "page" });
    const tr = versionner(db, { passage: s.passage, texte: "Représente-toi des hommes", langue: "fr", role: "translation" });
    creerCloze(db, s.version, [{ debut: 0, fin: 3 }]);
    const c = aModifier(db, tr);
    assert.equal(c.passage, s.passage);
    assert.equal(c.version, tr);
    assert.deepEqual(c.versions.map((v) => [v.langue, v.base, v.page, v.cartes]), [["grc", true, "273", 1], ["fr", false, null, 0]]);
    assert.equal(c.versions[0]!.importe, null);
  });

  test("ce que Zotero avait donné ne s'affiche que s'il diffère", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "nisi in caritate", langue: "la" });
    db.prepare(`INSERT INTO zotero_annotation (version_id, forme, provenance, texte_importe)
                VALUES (?, 'highlight', 'auteur', ?)`).run(s.version, "nisi in caritate");
    assert.equal(aModifier(db, s.version).versions[0]!.importe, null);
    modifier(db, s.version, { versions: [{ version: s.version, texte: "non intratur in veritatem nisi per caritatem" }] });
    assert.deepEqual(aModifier(db, s.version).versions[0]!.importe, { de: "zotero", texte: "nisi in caritate", marques: [] });
  });
});

describe("enregistrer une modification", () => {
  test("le texte, la langue, la page, les marques, les tags, les dossiers et la note, ensemble", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "le soleil", langue: "fr", locator: "12", typeLocator: "page" });
    const vieux = creerTag(db, "lumière");
    affecter(db, s.passage, vieux.id);
    const d = creerDossier(db, "Platon");
    const r = modifier(db, s.version, {
      versions: [{ version: s.version, texte: "  le Soleil  ", page: "13", aVerifier: true, fige: true, langue: "fr" }],
      tagsAjoutes: ["Bien"], tagsRetires: [vieux.id], dossiersAjoutes: [d.id], note: "à relire",
    });
    assert.deepEqual(r.changements.map((c) => c.genre), ["texte", "page", "a-verifier", "fige", "tag", "dossier", "note"]);
    assert.equal(texteDe(db, s.version), "le Soleil");
    assert.deepEqual(conceptsDe(db, s.passage).map((c) => c.label), ["Bien"]);
    assert.equal(dossiersDe(db, s.passage).length, 1);
    const c = aModifier(db, s.version);
    assert.deepEqual([c.note, c.versions[0]!.page, c.versions[0]!.aVerifier, c.versions[0]!.fige], ["à relire", "13", true, true]);
  });

  test("ce qui est reposé à l'identique ne compte pas", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "le soleil", langue: "fr" });
    assert.deepEqual(modifier(db, s.version, { versions: [{ version: s.version, texte: "le soleil", langue: "fr", page: "" }], note: "" }).changements, []);
  });

  test("tout ou rien : une langue malformée n'enregistre ni le texte ni la note", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "le soleil", langue: "fr" });
    assert.throws(() => modifier(db, s.version, {
      versions: [{ version: s.version, texte: "la lune" }, { version: s.version, langue: "français" }], note: "x" }));
    assert.equal(texteDe(db, s.version), "le soleil");
    assert.equal(aModifier(db, s.version).note, null);
  });

  test("une version d'une autre citation est refusée", (ctx) => {
    const db = monter(ctx);
    const a = saisir(db, { texte: "le soleil", langue: "fr" });
    const b = saisir(db, { texte: "la lune", langue: "fr" });
    assert.throws(() => modifier(db, a.version, { versions: [{ version: b.version, texte: "x" }] }), VersionEtrangere);
  });

  test("corriger un texte sous une carte à trous la met à refaire, et l'écran l'avait dit", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "le soleil se lève", langue: "fr" });
    const carte = creerCloze(db, s.version, [{ debut: 3, fin: 9 }]);
    assert.equal(aModifier(db, s.version).versions[0]!.cartes, 1);
    modifier(db, s.version, { versions: [{ version: s.version, texte: "le soleil se couche" }] });
    assert.equal(lire(db, carte).suspendue?.raison, "mask_stale");
    assert.equal(aModifier(db, s.version).versions[0]!.cartes, 0);
  });
});
