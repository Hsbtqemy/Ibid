// REN-2 — l'index des passages cités.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import {
  passagesCites, rendreIndex, entreeXe, champIndex,
} from "../../noyau/rendu/passages-cites.ts";

/** Une base avec une œuvre, et de quoi lui accrocher des passages. */
const base = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const oeuvreDe = (db: ReturnType<typeof ouvrir>, titre: string, tri: string) => {
  const id = titre.replace(/\W/g, "");
  db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)").run(id, titre, tri);
  return id;
};

/** Un passage avec son locus, par le chemin de saisie normal. */
const passage = (db: ReturnType<typeof ouvrir>, o: {
  texte: string; oeuvre?: string; systeme?: string; libelle?: string; debut?: number[];
}) => saisir(db, {
  texte: o.texte, langue: "grc",
  ...(o.oeuvre ? { oeuvre: o.oeuvre } : {}),
  ...(o.libelle
    ? { adresse: { systeme: o.systeme ?? "book-line", libelle: o.libelle, debut: o.debut ?? [1, 1] } }
    : {}),
}).passage;

describe("l'index des passages cités", () => {
  test("il est dans l'ordre du TEXTE, et groupé par œuvre", (ctx) => {
    const db = base(ctx);
    const iliade = oeuvreDe(db, "Iliade", "Iliade");
    const odyssee = oeuvreDe(db, "Odyssée", "Odyssee");
    // Saisis dans le DÉSORDRE : c'est la clé de tri du locus qui doit décider, pas
    // l'ordre de saisie ni celui des usages. C'est l'invariant 6, dont la justification
    // écrite est « mes citations du livre VII dans l'ordre ».
    const p3 = passage(db, { texte: "ἄνδρα μοι ἔννεπε", oeuvre: odyssee, libelle: "Od. I, 1", debut: [1, 1] });
    const p2 = passage(db, { texte: "μῆνιν ἄειδε", oeuvre: iliade, libelle: "Il. XXIV, 1", debut: [24, 1] });
    const p1 = passage(db, { texte: "οὐλομένην", oeuvre: iliade, libelle: "Il. I, 2", debut: [1, 2] });

    const ch = creerCollection(db, "Chapitre I");
    for (const p of [p3, p1, p2, p1]) citer(db, { collection: ch.id, passage: p });

    const index = passagesCites(db, ch.id);
    assert.deepEqual(index.map((e) => e.libelle),
                     ["Il. I, 2", "Il. XXIV, 1", "Od. I, 1"]);
    assert.deepEqual(index.map((e) => e.ouvrage), ["Iliade", "Iliade", "Odyssée"]);
    // Le passage cité deux fois porte ses deux occurrences, et leurs rangs.
    assert.deepEqual(index[0]!.occurrences.map((o) => o.rang), [2, 4]);
    assert.equal(index[1]!.occurrences.length, 1);
  });

  test("ce qui n'a pas de clé de tri ne se glisse pas dans la liste ordonnée", (ctx) => {
    // L'invariant 7 appliqué à un index : ce qui n'est pas ordonnable ne se mêle pas à
    // ce qui l'est. Un papyrus coté « P.Oxy. 1234 » ne se place pas dans l'ordre d'un
    // texte, et un passage sans locus non plus.
    const db = base(ctx);
    const oeuvre = oeuvreDe(db, "Fragments", "Fragments");
    const ordonne = passage(db, { texte: "avec locus", oeuvre, libelle: "fr. 12", debut: [12] });
    const sans = passage(db, { texte: "sans locus du tout", oeuvre });

    const ch = creerCollection(db, "Chapitre II");
    citer(db, { collection: ch.id, passage: sans });
    citer(db, { collection: ch.id, passage: ordonne });

    const index = passagesCites(db, ch.id);
    // Le sans-clé vient APRÈS, quoi qu'il en soit de l'ordre des usages.
    assert.deepEqual(index.map((e) => e.tri === null), [false, true]);
    assert.equal(index[1]!.libelle, null);
    assert.match(index[1]!.apercu, /^sans locus/);

    const rendu = rendreIndex(index, "« Chapitre II »");
    assert.match(rendu, /Hors de l'ordre du texte/);
    // Et il se reconnaît à son texte, puisqu'aucun locus ne le nomme.
    assert.match(rendu, /\(sans locus\) sans locus du tout/);
  });

  test("une collection qui ne cite rien le dit", (ctx) => {
    const db = base(ctx);
    const ch = creerCollection(db, "Vide");
    assert.deepEqual(passagesCites(db, ch.id), []);
    assert.match(rendreIndex([], "« Vide »"), /ne cite aucun passage/);
  });

  test("le rendu dit que ses nombres ne sont pas des pages", (ctx) => {
    // Un renvoi de page faux est pire qu'un renvoi absent : personne ne le vérifie.
    const db = base(ctx);
    const ch = creerCollection(db, "Chapitre III");
    const p = passage(db, { texte: "un texte", libelle: "X, 1", debut: [10, 1] });
    citer(db, { collection: ch.id, passage: p });
    assert.match(rendreIndex(passagesCites(db, ch.id), "« Chapitre III »"),
                 /NON des pages/);
  });
});

describe("les champs d'index que Word sait assembler", () => {
  test("l'entrée porte l'œuvre et le locus, et échappe le deux-points", () => {
    // Le deux-points sépare l'entrée de sa sous-entrée : un titre qui en contient un
    // couperait l'entrée au mauvais endroit.
    assert.equal(entreeXe("La République", "Rép. 514a"),
                 '"La République:Rép. 514a" \\f "loci"');
    assert.equal(entreeXe("Platon : œuvres", "Rép. 514a"),
                 '"Platon \\: œuvres:Rép. 514a" \\f "loci"');
    assert.equal(entreeXe(null, "Rép. 514a"), '"Rép. 514a" \\f "loci"');
  });

  test("un passage sans locus n'est pas indexé", () => {
    // Une entrée d'index est un LIEU. L'indexer par son texte ferait un index qui
    // prétend être dans l'ordre du texte sans l'être.
    assert.equal(entreeXe("La République", null), null);
    assert.equal(entreeXe(null, null), null);
  });

  test("le champ d'assemblage nomme l'index séparé", () => {
    // `\f` : les passages cités ne se mêlent pas à un index des matières.
    assert.match(champIndex, /^INDEX \\f "loci"/);
  });
});
