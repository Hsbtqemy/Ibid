import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { referenceCsl, StyleIllisible } from "../../noyau/rendu/reference.ts";
import { recenser, lireStyle, StyleIntrouvable } from "../../noyau/rendu/styles.ts";

/** La notice mesurée sur l'API locale, dans la forme que Zotero produit. */
const ARTICLE = {
  id: "http://zotero.org/users/2979700/items/ZHZ33PLC",
  type: "article-journal",
  "container-title": "Revue critique de fixxion française contemporaine",
  title: "Le sexe, le désir, le texte",
  author: [{ family: "Riboulet", given: "Mathieu" }],
  issued: { "date-parts": [["2016", 6]] },
};

/** Un style à notes, comme celui de l'utilisateur : `[note, fr-FR]`. */
const STYLE = `<?xml version="1.0" encoding="utf-8"?>
<style xmlns="http://purl.org/net/xbiblio/csl" class="note" version="1.0" default-locale="fr-FR">
  <info><title>Essai note</title><id>urn:essai</id><category citation-format="note"/></info>
  <citation>
    <layout suffix=".">
      <names variable="author"><name and="text" name-as-sort-order="first"/></names>
      <text variable="title" prefix=", « " suffix=" »"/>
      <text variable="container-title" prefix=", " font-style="italic"/>
      <date variable="issued" prefix=", "><date-part name="year"/></date>
      <group prefix=", "><label variable="locator" form="short"/><text variable="locator" prefix=" "/></group>
    </layout>
  </citation>
  <bibliography>
    <layout suffix="."><names variable="author"><name name-as-sort-order="first"/></names>
      <text variable="title" prefix=", « " suffix=" »"/></layout>
  </bibliography>
</style>`;

describe("la référence dans le style de l'utilisateur", () => {
  test("elle sort en note, avec la page, et en français", async () => {
    const r = await referenceCsl(ARTICLE, STYLE, { locator: "76", typeLocator: "page" });
    assert.match(r.note, /^Riboulet, Mathieu, « Le sexe, le désir, le texte »/);
    // « p. » et non « p ». : c'est la localisation française qui le décide, et sans
    // elle la référence sortirait en anglais tout en ayant l'air juste.
    assert.match(r.note, /p\. 76\.$/);
    // Le texte ne porte aucune balise ; le HTML porte l'italique du titre de revue.
    assert.ok(!r.note.includes("<i>"));
    assert.match(r.noteHtml, /<i>Revue critique de fixxion française contemporaine<\/i>/);
  });

  test("la note et l'entrée de bibliographie ne sont pas la même chose", async () => {
    const r = await referenceCsl(ARTICLE, STYLE, { locator: "76", typeLocator: "page" });
    assert.notEqual(r.note, r.bibliographie);
    // L'entrée de bibliographie ne porte pas la page : elle désigne l'ouvrage, pas le
    // passage.
    assert.ok(!r.bibliographie.includes("76"));
    // Et l'enveloppe de citeproc ne traverse pas.
    assert.ok(!r.bibliographieHtml.includes("csl-entry"));
  });

  test("un locator qui n'est pas une page ne devient pas une page", async () => {
    // CSL ne connaît que des lieux de texte imprimé. Lui donner un emplacement Kindle
    // ferait écrire « p. 4521 » pour une position qui n'est pas une page.
    const r = await referenceCsl(ARTICLE, STYLE, { locator: "4521", typeLocator: "kindle_location" });
    assert.ok(!r.note.includes("4521"), r.note);
    assert.ok(!r.note.includes("p."), r.note);
  });

  test("rendre deux fois ne produit pas un « ibid. » sans document", async () => {
    // Un style à notes a de la mémoire. Un moteur partagé entre deux appels sans
    // rapport porterait l'état d'un document qui n'existe pas.
    const a = await referenceCsl(ARTICLE, STYLE, { locator: "76", typeLocator: "page" });
    const b = await referenceCsl(ARTICLE, STYLE, { locator: "76", typeLocator: "page" });
    assert.equal(a.note, b.note);
  });

  test("un style illisible se dit, sans pile d'appels", async () => {
    await assert.rejects(() => referenceCsl(ARTICLE, "<style>ceci n'en est pas un", {}),
                         StyleIllisible);
  });
});

describe("charger un style depuis le dossier Zotero", () => {
  const monter = () => {
    const d = dossierTemporaire("sitacion-style-");
    mkdirSync(join(d, "styles"), { recursive: true });
    writeFileSync(join(d, "styles", "le-lyonnais-ecrituresfr.csl"), STYLE);
    writeFileSync(join(d, "styles", "autre.csl"), STYLE.replace("Essai note", "Autre"));
    return recenser(d)!;
  };

  test("par nom de fichier comme par titre, parce que les deux servent", () => {
    const i = monter();
    assert.ok(lireStyle("le-lyonnais-ecrituresfr", i).includes("Essai note"));
    assert.ok(lireStyle("le-lyonnais-ecrituresfr.csl", i).includes("Essai note"));
    assert.ok(lireStyle("Essai note", i).includes("urn:essai"));
    // La casse n'a pas à être devinée.
    assert.ok(lireStyle("ESSAI NOTE", i).includes("urn:essai"));
  });

  test("une désignation qui ne désigne rien se dit, et renvoie à la liste", () => {
    const i = monter();
    assert.throws(() => lireStyle("chicago", i), (e: unknown) => {
      assert.ok(e instanceof StyleIntrouvable);
      assert.match((e as Error).message, /npm run styles/);
      return true;
    });
  });

  test("une désignation ambiguë est refusée, jamais arbitrée", () => {
    // Choisir à la place de l'utilisateur produirait une bibliographie dans un style
    // qu'il n'a pas demandé — ce qui ne se voit qu'à la relecture du mémoire.
    const d = dossierTemporaire("sitacion-ambigu-");
    mkdirSync(join(d, "styles"), { recursive: true });
    writeFileSync(join(d, "styles", "a.csl"), STYLE);
    writeFileSync(join(d, "styles", "b.csl"), STYLE);
    assert.throws(() => lireStyle("Essai note", recenser(d)!), StyleIntrouvable);
  });
});
