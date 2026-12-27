// RCH-1 — la table de la Bibliothèque : une colonne par champ, et le tri par colonne.
import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import { oeuvreDeTitre, auteurDeNom } from "../../noyau/modele/oeuvres.ts";
import { nommerEdition } from "../../noyau/modele/editions.ts";
import { decrireLeLivre } from "../../noyau/modele/publication.ts";
import { creer, affecter } from "../../noyau/modele/concepts.ts";
import { rapatrier } from "../../noyau/zotero/cache.ts";
import { chercher, OrdreInconnu, type Sens } from "../../noyau/recherche/chercher.ts";
import { champsDe, cleDeDate, COLONNES_TRIABLES } from "../../noyau/recherche/colonnes.ts";

/** Deux livres à nous, un de Zotero, et une citation sans livre. */
const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  const swann = oeuvreDeTitre(db, "Du côté de chez Swann"), roi = oeuvreDeTitre(db, "Un roi sans divertissement");
  auteurDeNom(db, swann, "Marcel Proust", "Proust, Marcel");
  auteurDeNom(db, roi, "Jean Giono", "Giono, Jean");
  const folio = nommerEdition(db, "Swann, Folio", swann), nrf = nommerEdition(db, "Un roi sans divertissement", roi);
  decrireLeLivre(db, folio, { editeur: "Gallimard", lieu: "Paris", date: "1988" });
  decrireLeLivre(db, nrf, { editeur: "La Table ronde", lieu: "Paris", date: "vers 1947" });
  const z = rapatrier(db, "1", "local", { key: "ABCD2345", version: 1, data: {
    key: "ABCD2345", itemType: "book", title: "Mimésis", publisher: "Francke", place: "Bern", date: "1946-05-01",
    creators: [{ creatorType: "translator", firstName: "Cornélius", lastName: "Heim" },
               { creatorType: "author", firstName: "Erich", lastName: "Auerbach" }] } });
  const pose = (texte: string, edition?: string, page?: string, oeuvre?: string) =>
    saisir(db, { texte, langue: "fr", ...(edition ? { edition } : {}), ...(oeuvre ? { oeuvre } : {}),
                 ...(page ? { locator: page, typeLocator: "page" as const } : {}) });
  const s12 = pose("Zut", folio, "12", swann), s9 = pose("« Longtemps »", folio, "9", swann),
        g = pose("Élégie", nrf, "3", roi), m = pose("Ulysse", z.edition, "5"), nu = pose("Bref");
  const nom = new Map([[s12.passage, "s12"], [s9.passage, "s9"], [g.passage, "g"], [m.passage, "m"], [nu.passage, "nu"]]);
  const par = (ordre: string, sens?: Sens) =>
    chercher(db, { tout: true }, { ordre, ...(sens ? { sens } : {}) }).trouvailles.map((t) => nom.get(t.passage));
  return { db, s12, s9, g, m, nu, par };
};

describe("les champs d'une ligne", () => {
  test("un livre à nous donne ses champs, celui de Zotero ceux de sa notice", (ctx) => {
    const d = monter(ctx);
    const c = champsDe(d.db, [d.s12.version, d.m.version, d.nu.version]);
    const nous = c.get(d.s12.version)!, zotero = c.get(d.m.version)!, nu = c.get(d.nu.version)!;
    assert.deepEqual([nous.auteur, nous.titre, nous.editeur, nous.lieu, nous.date, nous.livre],
      ["Proust, Marcel", "Du côté de chez Swann", "Gallimard", "Paris", "1988", "Swann, Folio"]);
    assert.deepEqual([zotero.auteur, zotero.titre, zotero.editeur, zotero.lieu, zotero.date, zotero.traducteur],
      ["Auerbach, Erich", "Mimésis", "Francke", "Bern", "1946", "Heim, Cornélius"]);
    assert.deepEqual([nu.auteur, nu.titre, nu.editeur, nu.lieu, nu.date], [null, null, null, null, null]);
    assert.ok(nu.ajout);
    // Deux auteurs, et un nom sans prénom.
    const deux = oeuvreDeTitre(d.db, "Mille plateaux"), seul = oeuvreDeTitre(d.db, "La République");
    auteurDeNom(d.db, deux, "Gilles Deleuze", "Deleuze, Gilles");
    auteurDeNom(d.db, deux, "Félix Guattari", "Guattari, Félix");
    auteurDeNom(d.db, seul, "Platon");
    const v = [deux, seul].map((oeuvre) => saisir(d.db, { texte: "x", langue: "fr", oeuvre }).version);
    const n = champsDe(d.db, v);
    assert.deepEqual(v.map((x) => n.get(x)!.auteur), ["Deleuze, Gilles ; Guattari, Félix", "Platon"]);
    assert.equal(champsDe(d.db, []).size, 0);
  });

  test("la date range par l'année qu'elle contient", () => {
    assert.deepEqual(["vers 1932", "1932-1935", "s. d."].map(cleDeDate), ["1932", "1932", null]);
  });
});

describe("le tri par colonne", () => {
  test("la valeur d'abord, l'ordre du livre ensuite, les cases vides à la fin dans les deux sens", (ctx) => {
    const { par } = monter(ctx);
    assert.deepEqual(par("auteur"), ["m", "g", "s9", "s12", "nu"]);
    assert.deepEqual(par("auteur", "desc"), ["s9", "s12", "g", "m", "nu"]);
    assert.deepEqual(par("date"), ["m", "g", "s9", "s12", "nu"]);
    assert.deepEqual(par("lieu"), ["m", "s9", "s12", "g", "nu"]);
    // Ni l'accent ni le guillemet ne déplacent un texte.
    assert.deepEqual(par("citation"), ["nu", "g", "s9", "m", "s12"]);
  });

  test("la page suit le livre, reste numérique, et se renverse", (ctx) => {
    const { par } = monter(ctx);
    assert.deepEqual(par("texte"), ["s9", "s12", "m", "g", "nu"]);
    assert.deepEqual(par("texte", "desc"), ["g", "m", "s12", "s9", "nu"]);
  });

  test("les tags et chaque colonne annoncée rangent sans rien perdre", (ctx) => {
    const { db, par, g, s12 } = monter(ctx);
    affecter(db, g.passage, creer(db, "ennui").id);
    affecter(db, s12.passage, creer(db, "amour").id);
    assert.deepEqual(par("tags").slice(0, 2), ["s12", "g"]);
    for (const c of COLONNES_TRIABLES) assert.equal(new Set(par(c, "desc")).size, 5, c);
  });

  test("la ligne se range sur la version qu'elle montre", (ctx) => {
    const { db, s12, g } = monter(ctx);
    // Une traduction anglaise chez un autre éditeur : la chercher par sa langue range par ELLE.
    const autre = (p: string, nom: string) => {
      const e = nommerEdition(db, nom);
      decrireLeLivre(db, e, { editeur: nom });
      versionner(db, { passage: p, texte: nom, langue: "en", edition: e });
    };
    autre(s12.passage, "Viking");
    autre(g.passage, "Penguin");
    const r = chercher(db, { langues: ["en"] }, { ordre: "editeur" }).trouvailles;
    assert.deepEqual(r.map((t) => t.source), ["Penguin", "Viking"]);
  });

  test("un sens inconnu ou sans colonne se refuse", (ctx) => {
    const { par } = monter(ctx);
    assert.throws(() => par("date", "haut" as never), OrdreInconnu);
    assert.throws(() => par("recent", "asc"), OrdreInconnu);
    assert.throws(() => par("constructor"), OrdreInconnu);
  });
});
