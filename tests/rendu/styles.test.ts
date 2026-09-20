import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { dossierTemporaire } from "../temporaire.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { recenser, entete, candidats } from "../../noyau/rendu/styles.ts";
import { premier } from "../seul.ts";

const racine = dossierTemporaire("ibid-styles-");

const CSL = (id: string, titre: string, format = "note", locale?: string) =>
  `<?xml version="1.0" encoding="utf-8"?>
<style xmlns="http://purl.org/net/xbiblio/csl" class="note" version="1.0"${locale ? ` default-locale="${locale}"` : ""}>
  <info>
    <title>${titre}</title>
    <id>${id}</id>
    <category field="humanities"/>
    <category citation-format="${format}"/>
  </info>
  <citation><layout/></citation>
</style>`;

describe("recenser les styles installés dans Zotero", () => {
  test("il lit les styles et leurs titres", () => {
    const d = join(racine, "Zotero");
    mkdirSync(join(d, "styles"), { recursive: true });
    writeFileSync(join(d, "styles", "chicago-note-bibliography.csl"),
                  CSL("http://www.zotero.org/styles/chicago-note-bibliography", "Chicago Manual of Style 17th edition (note)"));
    writeFileSync(join(d, "styles", "universite-de-montreal.csl"),
                  CSL("http://www.zotero.org/styles/universite-de-montreal", "Université de Montréal - Bibliothèques"));
    // Un fichier qui n'est pas un style ne compte pas.
    writeFileSync(join(d, "styles", "notes.txt"), "rien");

    const i = recenser(d)!;
    assert.equal(i.styles.length, 2);
    assert.deepEqual(i.styles.map((s) => s.titre),
      ["Chicago Manual of Style 17th edition (note)", "Université de Montréal - Bibliothèques"]);
    assert.equal(premier(i.styles, "style").id,
                 "http://www.zotero.org/styles/chicago-note-bibliography");
    assert.equal(i.locales.length, 0);
  });

  test("un style illisible se signale au lieu de tout faire échouer", () => {
    const d = join(racine, "Cassé");
    mkdirSync(join(d, "styles"), { recursive: true });
    writeFileSync(join(d, "styles", "bon.csl"), CSL("x", "Un style"));
    writeFileSync(join(d, "styles", "vide.csl"), "");

    const i = recenser(d)!;
    assert.equal(i.styles.length, 2);
    assert.equal(i.styles.find((s) => s.fichier === "vide.csl")!.titre, null);
    assert.equal(i.styles.find((s) => s.fichier === "bon.csl")!.titre, "Un style");
  });

  test("les localisations se trouvent où qu'elles soient rangées", () => {
    const d = join(racine, "AvecLocales");
    mkdirSync(join(d, "styles"), { recursive: true });
    mkdirSync(join(d, "locale"), { recursive: true });
    writeFileSync(join(d, "locale", "locales-fr-FR.xml"), "<locale/>");
    writeFileSync(join(d, "locale", "autre.xml"), "<x/>");

    const i = recenser(d)!;
    assert.deepEqual(i.locales.map((l) => l.split(/[\\/]/).pop()), ["locales-fr-FR.xml"]);
  });

  test("un dossier absent est un résultat, pas une panne", () => {
    assert.equal(recenser(join(racine, "nulle-part")), null);
    // Et un dossier de données sans sous-dossier `styles` se recense quand même : il
    // faut pouvoir dire « trouvé, mais vide », qui n'est pas « pas trouvé ».
    const d = join(racine, "Nu");
    mkdirSync(d, { recursive: true });
    assert.deepEqual(recenser(d), { dossier: d, styles: [], locales: [] });
  });

  test("les emplacements cherchés couvrent les trois systèmes", () => {
    const c = candidats("/chez/moi");
    assert.equal(c.length, 3);
    assert.ok(c.some((p) => p.includes("Application Support")), "macOS");
    assert.ok(c.some((p) => p.endsWith("Zerotero") === false && p.includes(".zotero")), "Linux ancien");
  });

  test("le format de citation se lit, et c'est lui qui décide", () => {
    // `note`, `author-date`, `numeric` : ce n'est pas une nuance de présentation, ça
    // change ce que « copier une citation » doit produire.
    assert.equal(entete(CSL("x", "T", "author-date")).format, "author-date");
    assert.equal(entete(CSL("x", "T", "numeric")).format, "numeric");
    // La catégorie qui porte un `field` ne doit pas être prise pour celle du format :
    // elle vient en premier dans le fichier.
    assert.equal(entete(CSL("x", "T", "note")).format, "note");
    // Et la localisation imposée, quand il y en a une.
    assert.equal(entete(CSL("x", "T", "note", "fr-FR")).locale, "fr-FR");
    assert.equal(entete(CSL("x", "T")).locale, null);
  });

  test("un titre court ne se fait pas passer pour le titre", () => {
    // `<title\b` attrapait `<title-short>` : après « title », le tiret est une
    // frontière de mot. Un style dont le titre court précède le titre rendait
    // « Lyonnais</title-short><title>Le Lyonnais… » — affiché tel quel dans la liste,
    // et impossible à désigner par `--style`.
    const piege = `<style><info><title-short>Lyonnais</title-short>` +
                  `<title>Le Lyonnais-ÉcrituresFR</title><id>urn:x</id></info></style>`;
    assert.equal(entete(piege).titre, "Le Lyonnais-ÉcrituresFR");
    // Et dans l'ordre habituel, rien ne change.
    const normal = `<style><info><title>Le Lyonnais-ÉcrituresFR</title>` +
                   `<title-short>Lyonnais</title-short><id>urn:x</id></info></style>`;
    assert.equal(entete(normal).titre, "Le Lyonnais-ÉcrituresFR");
  });

  test("l'en-tête se lit même quand le XML porte des espaces de noms", () => {
    const { id, titre } = entete(CSL("urn:x", "Un titre"));
    assert.equal(titre, "Un titre");
    assert.equal(id, "urn:x");
    // Et un `title` hors de l'`info` ne doit pas être pris pour celui du style.
    const piege = `<style><info><title>Le bon</title><id>a</id></info><macro name="t"><text value="Le mauvais"/></macro></style>`;
    assert.equal(entete(piege).titre, "Le bon");
  });
});

describe("l'en-tête dit où la citation se pose", () => {
  const entre = (attrs: string) =>
    entete(`<?xml version="1.0"?><style xmlns="http://purl.org/net/xbiblio/csl" ${attrs}>` +
           `<info><title>T</title><id>i</id></info></style>`);

  test("« class » est lu, et il est obligatoire là où la catégorie ne l'est pas", () => {
    assert.equal(entre('class="note" version="1.0"').classe, "note");
    assert.equal(entre('class="in-text" version="1.0"').classe, "in-text");
    assert.equal(entre('version="1.0"').classe, null);
  });
});
