// IHM-1 — agir sur plusieurs citations, éprouvé. La règle que chaque essai tient : un
// geste en lot est UNE transaction. Ce qui échoue à la dernière citation n'a rien
// changé aux premières.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import { creer as creerTag, affecter, conceptsDe } from "../../noyau/modele/concepts.ts";
import { creer as creerDossier, dossiersDe } from "../../noyau/modele/dossiers.ts";
import { creerCollection, citer, usagesDe } from "../../noyau/modele/collections.ts";
import { aVerifier } from "../../noyau/modele/ocr.ts";
import {
  etatDuLot, classerLot, declasserLot, rangerLot, sortirLot, travailLot, aVerifierLot,
  supprimerLot, LotVide, LotBloque, type Cochee,
} from "../../noyau/modele/lot.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const trois = (db: ReturnType<typeof ouvrir>): Cochee[] =>
  ["la caverne", "le soleil", "la ligne"].map((texte) => {
    const s = saisir(db, { texte, langue: "fr" });
    return { passage: s.passage, version: s.version };
  });

const nPassages = (db: ReturnType<typeof ouvrir>) =>
  Number((db.prepare("SELECT count(*) AS n FROM passage").get() as { n: number }).n);

describe("agir sur plusieurs citations", () => {
  test("une sélection vide est refusée, pas ignorée", (ctx) => {
    const db = monter(ctx);
    assert.throws(() => classerLot(db, [], "x"), LotVide);
    assert.throws(() => etatDuLot(db, []), LotVide);
  });

  test("l'état dit la part de chaque tag et de chaque dossier", (ctx) => {
    const db = monter(ctx);
    const [a, b, c] = trois(db);
    const mythe = creerTag(db, "mythe");
    affecter(db, a!.passage, mythe.id);
    affecter(db, b!.passage, mythe.id);
    affecter(db, c!.passage, creerTag(db, "lumière").id);
    const d = creerDossier(db, "Platon");
    rangerLot(db, [a!], d.id);
    // Une ligne cochée deux fois compte une fois.
    const e = etatDuLot(db, [a!, b!, c!, a!]);
    assert.equal(e.citations, 3);
    assert.deepEqual(e.tags.map((t) => [t.label, t.n]), [["mythe", 2], ["lumière", 1]]);
    assert.deepEqual(e.dossiers.map((x) => [x.chemin.join(" › "), x.n]), [["Platon", 1]]);
    assert.equal(e.aVerifier, 0);
  });

  test("classer et déclasser rendent combien de citations ont changé", (ctx) => {
    const db = monter(ctx);
    const lot = trois(db);
    affecter(db, lot[0]!.passage, creerTag(db, "mythe").id);
    assert.equal(classerLot(db, lot, "mythe"), 2, "la première l'avait déjà");
    for (const x of lot) assert.ok(conceptsDe(db, x.passage).some((t) => t.label === "mythe"));
    const id = conceptsDe(db, lot[0]!.passage)[0]!.id;
    assert.equal(declasserLot(db, lot.slice(0, 2), id), 2);
    assert.equal(conceptsDe(db, lot[2]!.passage).length, 1);
  });

  test("ranger et sortir, en lot", (ctx) => {
    const db = monter(ctx);
    const lot = trois(db);
    const d = creerDossier(db, "Platon");
    assert.equal(rangerLot(db, lot, d.id), 3);
    assert.equal(rangerLot(db, lot, d.id), 0, "déjà rangées");
    assert.equal(sortirLot(db, lot.slice(1), d.id), 2);
    assert.equal(dossiersDe(db, lot[0]!.passage).length, 1);
  });

  test("tout ou rien : un dossier inconnu ne range aucune des citations", (ctx) => {
    const db = monter(ctx);
    const lot = trois(db);
    assert.throws(() => rangerLot(db, lot, "pas-un-dossier"));
    for (const x of lot) assert.equal(dossiersDe(db, x.passage).length, 0);
  });

  test("tout ou rien : une citation inconnue en fin de lot n'en classe aucune", (ctx) => {
    const db = monter(ctx);
    const lot = trois(db);
    assert.throws(() => classerLot(db, [...lot, { passage: "inconnu", version: "inconnue" }], "mythe"));
    for (const x of lot) assert.equal(conceptsDe(db, x.passage).length, 0);
  });

  test("ranger dans un travail pose un usage par citation", (ctx) => {
    const db = monter(ctx);
    const lot = trois(db);
    const r = travailLot(db, lot, "Mémoire", "la caverne comme méthode");
    assert.deepEqual(r, { collection: "Mémoire", usages: 3 });
    for (const x of lot) assert.equal(usagesDe(db, x.passage).length, 1);
  });

  test("« à vérifier » se pose et se lève sur la version de la ligne", (ctx) => {
    const db = monter(ctx);
    const lot = trois(db);
    assert.equal(aVerifierLot(db, lot, true), 3);
    assert.equal(etatDuLot(db, lot).aVerifier, 3);
    assert.equal(aVerifierLot(db, lot.slice(0, 1), false), 1);
    assert.equal(aVerifier(db, lot[0]!.version), false);
    assert.equal(etatDuLot(db, lot).aVerifier, 2);
  });

  test("supprimer annonce d'abord, et l'annonce ne touche à rien", (ctx) => {
    const db = monter(ctx);
    const lot = trois(db);
    versionner(db, { passage: lot[0]!.passage, texte: "the cave", langue: "en", role: "translation" });
    const a = supprimerLot(db, lot);
    assert.deepEqual(a, { citations: 3, versions: 4, usages: 0, cartes: 0, bloquees: 0, ecrit: false });
    assert.equal(nPassages(db), 3);
    assert.equal(supprimerLot(db, lot, { ecrire: true }).ecrit, true);
    assert.equal(nPassages(db), 0);
  });

  test("une version tirée d'une autre part avant sa source", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "μῦθος", langue: "grc" });
    versionner(db, { passage: s.passage, texte: "mythos", langue: "grc-Latn",
                     role: "transliteration", derivedeDe: s.version });
    assert.equal(supprimerLot(db, [{ passage: s.passage, version: s.version }], { ecrire: true }).versions, 2);
    assert.equal(nPassages(db), 0);
  });

  test("une seule citation employée dans un travail bloque tout le lot", (ctx) => {
    const db = monter(ctx);
    const lot = trois(db);
    const col = creerCollection(db, "Mémoire");
    citer(db, { passage: lot[2]!.passage, collection: col.id, versions: [lot[2]!.version] });
    const a = supprimerLot(db, lot);
    assert.equal(a.bloquees, 1);
    assert.equal(a.usages, 1);
    assert.throws(() => supprimerLot(db, lot, { ecrire: true }), LotBloque);
    assert.equal(nPassages(db), 3, "rien n'est parti");
  });
});
