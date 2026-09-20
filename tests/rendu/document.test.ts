// REN-1 — la suite de notes, et « Ibid. ».
//
// Le style et la notice sont les vrais : ceux du document Word que Zotero 10.0.3 a
// produit. Les chaînes attendues des trois premières notes sont recopiées de ses champs
// `ADDIN ZOTERO_ITEM` — `tests/rendu/style-reel.test.ts` les tient octet pour octet.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { suiteDeNotes, bibliographieDe } from "../../noyau/rendu/document.ts";
import { referenceCsl } from "../../noyau/rendu/reference.ts";

const REEL = join(dirname(fileURLToPath(import.meta.url)), "reel");
const STYLE = readFileSync(join(REEL, "le-lyonnais-ecrituresfr.csl"), "utf8");
const ARTICLE = JSON.parse(readFileSync(join(REEL, "brean-2021.json"), "utf8")) as
  Record<string, unknown>;

/** Un second ouvrage, d'un autre type et d'un autre auteur : c'est ce qui sépare
 *  « Ibid. » de « op. cit. » dans le style. */
const LIVRE = {
  id: 999,
  type: "book",
  title: "La Fin de l’éternité",
  "title-short": "La Fin de l’éternité",
  author: [{ family: "Asimov", given: "Isaac" }],
  issued: { "date-parts": [["1955"]] },
  publisher: "Denoël",
  "publisher-place": "Paris",
};

const page = (item: Record<string, unknown>, p: string) =>
  ({ item, locator: p, typeLocator: "page" });

describe("une suite de notes", () => {
  test("la seconde note du même ouvrage est « Ibid. », et la page suit le locator",
    async () => {
      const notes = await suiteDeNotes([
        { item: ARTICLE },
        page(ARTICLE, "12"),
        page(ARTICLE, "12"),
        page(ARTICLE, "80"),
      ], STYLE);

      assert.match(notes[0]!.note, /^Bréan Simon, «/, "la première porte tout");
      // Locator NOUVEAU : `ibid-with-locator`, la page se répète.
      assert.equal(notes[1]!.note, "Ibid., p. 12");
      // Locator IDENTIQUE : `ibid` tout court, et la page ne se répète pas. C'est la
      // règle de CSL, et c'est ce que le document de Zotero montre.
      assert.equal(notes[2]!.note, "Ibid.");
      assert.equal(notes[3]!.note, "Ibid., p. 80");
      // Le style veut l'italique, et le HTML doit le porter.
      assert.equal(notes[2]!.noteHtml, "<i>Ibid.</i>");
    });

  test("un autre ouvrage entre les deux coupe « Ibid. » et donne « op. cit. »",
    async () => {
      const notes = await suiteDeNotes([
        { item: ARTICLE }, { item: LIVRE }, page(ARTICLE, "80"), { item: LIVRE },
      ], STYLE);

      assert.match(notes[1]!.note, /^Asimov Isaac, La Fin/);
      // Ni l'un ni l'autre n'est « Ibid. » : la note d'avant parle d'autre chose.
      assert.match(notes[2]!.note, /art\. cit\./, "un article reprend en « art. cit. »");
      assert.match(notes[2]!.note, /Héroïsme contrarié et glorieux échecs/,
                   "le titre court, et non le titre entier");
      // L'insécable n'est pas une coquetterie d'essai : le terme `cited` passe par la
      // typographie française du moteur, là où « art. cit. », écrit en toutes lettres
      // dans le style, n'y passe pas. Les deux formes coexistent dans la même note.
      assert.match(notes[3]!.note, /op\.\u00A0cit\./, "un livre reprend en « op. cit. »");
      for (const n of notes) assert.doesNotMatch(n.note, /Ibid/);
    });

  test("deux notices sans identifiant ne deviennent pas le même ouvrage", async () => {
    // Le défaut que ce module doit rendre impossible. `reference.ts` peut se permettre
    // un identifiant de repli COMMUN — un rendu, un moteur, aucune suite. Ici, le même
    // repli ferait sortir « Ibid. » entre deux livres d'auteurs différents : une
    // citation fausse dans une thèse, que rien ne signale et que personne ne relit.
    const sans = (titre: string, nom: string) => ({
      item: { type: "book", title: titre, author: [{ family: nom }],
              issued: { "date-parts": [["2001"]] } },
    });
    const notes = await suiteDeNotes([sans("Premier", "Un"), sans("Second", "Deux")], STYLE);

    assert.match(notes[0]!.note, /Premier/);
    assert.match(notes[1]!.note, /Second/);
    assert.doesNotMatch(notes[1]!.note, /Ibid/);
  });

  test("une note seule dit exactement ce que la référence unitaire dit", async () => {
    // Les deux chemins doivent se rejoindre sur le cas où ils se recouvrent, sinon le
    // mot « --suite » changerait la référence elle-même et pas seulement sa reprise.
    const [seule] = await suiteDeNotes([page(ARTICLE, "80")], STYLE);
    const unitaire = await referenceCsl(ARTICLE, STYLE, { locator: "80", typeLocator: "page" });
    assert.equal(seule!.note, unitaire.note);
    assert.equal(seule!.noteHtml, unitaire.noteHtml);
    assert.doesNotMatch(seule!.note, /Ibid/, "une note seule n'a rien à répéter");
  });

  test("une suite vide ne monte aucun moteur", async () => {
    assert.deepEqual(await suiteDeNotes([], STYLE), []);
  });
});

describe("la bibliographie des ouvrages cités", () => {
  test("elle dédoublonne et trie selon le style", async () => {
    // Trois ouvrages donnés, dont un deux fois : deux entrées, et Asimov avant Bréan
    // parce que le style trie par nom d'auteur.
    const b = await bibliographieDe([ARTICLE, LIVRE, ARTICLE], STYLE);
    assert.equal(b.entrees.length, 2);
    assert.match(b.entrees[0]!, /^Asimov/);
    assert.match(b.entrees[1]!, /^Bréan/);
    // L'enveloppe `<div class="csl-entry">` de `citeproc` est retirée, comme pour une
    // référence unitaire : une entrée rendue à deux endroits ne se nettoie pas de deux
    // façons.
    assert.ok(!b.entreesHtml[0]!.includes("csl-entry"));
    assert.match(b.entreesHtml[0]!, /font-variant:small-caps;">Asimov/);
  });

  test("deux façons de ne rien rendre, et elles ne se disent pas pareil", async () => {
    // Le défaut de la passe adverse : les confondre faisait dire à la commande « ce
    // style ne prévoit pas de bibliographie » quand la vraie raison était qu'aucune
    // notice n'était au cache — et qu'elle venait de le dire deux lignes plus haut.
    const SANS = STYLE.replace(/<bibliography>[\s\S]*<\/bibliography>/, "");
    assert.deepEqual(await bibliographieDe([ARTICLE], SANS),
                     { entrees: [], entreesHtml: [], prevue: false });
    // Le style en prévoit une ; il n'y a simplement aucun ouvrage à y mettre.
    assert.deepEqual(await bibliographieDe([], STYLE),
                     { entrees: [], entreesHtml: [], prevue: true });
  });

  test("un style à numéros ne colle pas de blocs dans le presse-papier", async () => {
    // `second-field-align` — la plupart des styles numériques — fait envelopper chaque
    // partie de l'entrée dans un `<div>` : `csl-left-margin` pour le numéro,
    // `csl-right-inline` pour le reste. Le format ne sait pas faire deux colonnes, et ce
    // n'est pas le problème : un `<div>` collé dans Word fait un BLOC, donc « [1] »
    // tomberait sur sa propre ligne.
    const ALIGNE = STYLE.replace("<bibliography>", '<bibliography second-field-align="flush">');
    const b = await bibliographieDe([ARTICLE], ALIGNE);
    assert.ok(!b.entreesHtml[0]!.includes("<div"), "aucun bloc dans l'entrée");
    // Et le contenu est intact, l'italique du titre de revue comprise.
    assert.match(b.entreesHtml[0]!, /<i>Revue critique/);
    assert.match(b.entrees[0]!, /^Bréan Simon/);
  });

  test("un style sans bibliographie ne fait pas tomber une référence", async () => {
    // Beaucoup de styles à notes n'ont pas de `<bibliography>`. `makeBibliography` rend
    // alors `false`, et une déclaration écrite à la main qui l'ignorait faisait mourir
    // TOUTE commande `rendre --style` employant un tel style, sur une pile d'appels —
    // pas seulement quand on demandait une bibliographie.
    const SANS = STYLE.replace(/<bibliography>[\s\S]*<\/bibliography>/, "");
    const r = await referenceCsl(ARTICLE, SANS);
    assert.match(r.note, /^Bréan Simon/, "la note sort normalement");
    assert.equal(r.bibliographie, "", "et l'entrée de bibliographie est vide, pas absente");
  });

  test("deux ouvrages sans identifiant ne se confondent pas", async () => {
    // Le même piège que pour la suite, et la même réponse : un identifiant de repli
    // COMMUN fondrait deux ouvrages en un, et la bibliographie en perdrait un.
    const sans = (titre: string, nom: string) =>
      ({ type: "book", title: titre, author: [{ family: nom }],
         issued: { "date-parts": [["2001"]] } });
    const b = await bibliographieDe([sans("Premier", "Un"), sans("Second", "Deux")], STYLE);
    assert.equal(b.entrees.length, 2);
  });
});
