// REN-1 — le rendu confronté à un document produit par Zotero.
//
// Jusqu'ici les essais de style écrivaient leur propre CSL : neuf lignes, seize lignes,
// pas une macro, pas une condition, pas un `position`. Un style de spécialistes fait six
// cents lignes et se sert de tout. Celui-ci vient du dossier de l'utilisateur, et les
// chaînes attendues ne sont pas de notre main : elles sont recopiées du `plainCitation`
// que Zotero 10.0.3 a écrit dans les champs `ADDIN ZOTERO_ITEM` d'un document Word.
//
// Ce que ça éprouve, et qui ne l'était par rien : les macros, les `choose`, les petites
// capitales, l'exposant, la locale française — et surtout la CHAÎNE, `Ibid.` puis
// `Ibid., p. 12`, qui est le mot dont le projet porte le nom et qu'aucun rendu unitaire
// ne peut produire.
//
// Le style est versé au dépôt avec sa licence, comme les localisations : il porte son
// `<rights>` CC-BY-SA 3.0 dans son propre XML.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { styleDuFichier, StyleIntrouvable } from "../../noyau/rendu/styles.ts";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { referenceCsl } from "../../noyau/rendu/reference.ts";
import { suiteDeNotes } from "../../noyau/rendu/document.ts";
import { moteurCsl } from "../../noyau/rendu/moteur.ts";
import { locale } from "../../noyau/rendu/locales.ts";
import { plier } from "../../noyau/typo/regles.ts";

const REEL = join(dirname(fileURLToPath(import.meta.url)), "reel");
const STYLE = readFileSync(join(REEL, "le-lyonnais-ecrituresfr.csl"), "utf8");
const ARTICLE = JSON.parse(readFileSync(join(REEL, "brean-2021.json"), "utf8")) as
  Record<string, unknown>;

/** Les trois notes du document, telles que Zotero les a écrites dans ses champs.
 *
 *  Le `plainCitation` de Zotero aplatit l'exposant du `n°` : son RTF porte
 *  `n\super o\nosupersub{}`, sa forme texte porte un `o` ordinaire. Le nôtre porte
 *  U+1D52, qui garde le sens là où Zotero le perd — d'où la seule divergence ci-dessous,
 *  qui est une décision et pas un écart. */
const ZOTERO = [
  "Bréan Simon, «\u00A0Héroïsme contrarié et glorieux échecs\u202F: quels personnages " +
    "pour la littérature blanche contemporaine\u202F?\u00A0», in Revue critique de " +
    "fixxion française contemporaine, no\u00A023, 2021, p.\u00A075\u201185",
  "Ibid., p.\u00A012",
  "Ibid.",
];

/** La même, telle que NOUS la rendons : l'exposant gardé. */
const NOTRE = ZOTERO[0]!.replace("no\u00A023", "n\u1D52\u00A023");

describe("un vrai style, contre un vrai document", () => {
  test("la note dit ce que Zotero dit du même article, à l'exposant près", async () => {
    const r = await referenceCsl(ARTICLE, STYLE);
    assert.equal(r.note, NOTRE);

    // La divergence est UNE et se situe là où on l'attend : sans cette mesure, « à
    // l'exposant près » serait une façon de ne pas regarder le reste.
    const a = [...ZOTERO[0]!], b = [...r.note];
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    assert.equal(i, 175);
    assert.equal(a[i], "o");
    assert.equal(b[i], "\u1D52");
    assert.equal(a.slice(i + 1).join(""), b.slice(i + 1).join(""));

    // L'exposant est rendu comme tel en HTML : c'est la forme qui rejoint le RTF de
    // Zotero, et les petites capitales avec elle.
    assert.match(r.noteHtml, /n<sup>o<\/sup>/);
    assert.match(r.noteHtml, /font-variant:small-caps;">Bréan<\/span>/);
  });

  test("la typographie française vient du moteur, et pas de la notice", () => {
    // La notice porte des espaces ORDINAIRES et un trait d'union ORDINAIRE ; ce que
    // Zotero affiche porte la fine insécable et le trait d'union insécable. C'est donc
    // la locale française de CSL qui les pose, et non la donnée qui les portait.
    assert.match(String(ARTICLE.title), /échecs : quels/);
    assert.equal(ARTICLE.page, "75-85");
    assert.ok(ZOTERO[0]!.includes("contemporaine\u202F?"));
    assert.ok(ZOTERO[0]!.includes("«\u00A0Héroïsme"));
    assert.ok(ZOTERO[0]!.includes("75\u201185"));
  });

  test("la chaîne « Ibid. » du document se reproduit note pour note", async () => {
    const CSL = await moteurCsl();
    const id = String(ARTICLE.id);
    const sys = {
      retrieveLocale: (e: string) => locale(e),
      retrieveItem: (d: string) => (d === id ? ARTICLE : undefined),
    };
    // UN moteur pour tout le document : c'est la condition de `position`, et c'est
    // pourquoi `referenceCsl` — un moteur par appel — ne peut pas produire d'`Ibid.`
    // Le jour où l'on rendra un document entier, c'est ce montage-là qu'il faudra.
    const m = new (CSL.Engine as unknown as new (s: unknown, x: string) => {
      setOutputFormat: (f: string) => void;
      processCitationCluster: (g: unknown, av: unknown[], ap: unknown[]) =>
        [unknown, [number, string, string][]];
    })(sys, STYLE);
    m.setOutputFormat("text");

    // La suite exacte du document : note 1 sans locator, notes 2 et 3 sur la page 12.
    const suite = [
      { id },
      { id, locator: "12", label: "page" },
      { id, locator: "12", label: "page" },
    ];
    const avant: [string, number][] = [];
    const sorties = suite.map((n, i) => {
      const r = m.processCitationCluster(
        { citationID: `c${i}`, citationItems: [n], properties: { noteIndex: i + 1 } },
        avant.slice(), []);
      avant.push([`c${i}`, i + 1]);
      return r[1].at(-1)![1];
    });

    assert.equal(sorties[0], NOTRE);
    // Octet pour octet, l'insécable de « p. 12 » compris.
    assert.equal(sorties[1], ZOTERO[1]);
    assert.equal(sorties[2], ZOTERO[2]);

    // Le locator IDENTIQUE fait `ibid` et non `ibid-with-locator` : la troisième note
    // ne répète pas la page. C'est la règle CSL, et c'est ce que le document montre.
    assert.ok(!sorties[2]!.includes("12"));
  });

  test("le RTF d'un champ est celui que Zotero écrit, caractère pour caractère",
    async () => {
      // Le format le plus utile de tous, et celui qu'on a failli écrire à la main :
      // `citeproc` sait produire le RTF, et c'est exactement celui que Zotero met dans
      // `properties.formattedCitation`. Les trois chaînes attendues sont recopiées des
      // champs du document, comme les notes en texte plus haut.
      const zot = JSON.parse(readFileSync(join(REEL, "champs-zotero.json"), "utf8")) as
        { rtf: string[]; plain: string[] };
      const notes = await suiteDeNotes([
        { item: ARTICLE },
        { item: ARTICLE, locator: "12", typeLocator: "page" },
        { item: ARTICLE, locator: "12", typeLocator: "page" },
      ], STYLE, { rtf: true });

      assert.equal(notes[0]!.noteRtf, zot.rtf[0]);
      assert.equal(notes[1]!.noteRtf, zot.rtf[1]);
      assert.equal(notes[2]!.noteRtf, zot.rtf[2]);
      // 393 caractères pour la première : ce n'est pas une ressemblance.
      assert.equal(zot.rtf[0]!.length, 393);
      // Et le RTF porte bien la mise en forme que le texte plat perd — les petites
      // capitales, l'italique, l'exposant du « no ».
      assert.match(notes[0]!.noteRtf!, /^\{\\scaps Br/);
      assert.match(notes[0]!.noteRtf!, /\{\\i\{\}Revue critique/);
      assert.match(notes[0]!.noteRtf!, /n\\super o\\nosupersub\{\}/);
      assert.equal(notes[2]!.noteRtf, "{\\i{}Ibid.}");
    });

  test("le RTF ne sort que s'il est demandé", async () => {
    // Un moteur de plus par format : c'est une analyse de style de plus, et elle ne
    // sert qu'à un champ de citation.
    const [sans] = await suiteDeNotes([{ item: ARTICLE }], STYLE);
    assert.equal(sans!.noteRtf, undefined);
  });

  test("une citation recopiée du rendu de Zotero se retrouve dans notre base", () => {
    // Les quatre caractères que Zotero pose et qu'un clavier ne tape pas. Si l'un d'eux
    // ne se repliait pas, une citation collée depuis un document existant deviendrait
    // introuvable par ses propres mots — sans que rien le dise.
    for (const [pose, tape] of [
      ["75\u201185", "75-85"],
      ["contemporaine\u202F?", "contemporaine ?"],
      ["«\u00A0Héroïsme", "« Héroïsme"],
      ["n\u1D52\u00A023", "no 23"],
    ]) assert.equal(plier(pose!), plier(tape!), `${JSON.stringify(pose)} ne se replie pas sur ${JSON.stringify(tape)}`);
  });
});

describe("un style désigné par le chemin de son fichier", () => {
  test("il se lit sans Zotero, et un nom de style installé n'est pas un chemin", () => {
    const chemin = join(REEL, "le-lyonnais-ecrituresfr.csl");
    const xml = styleDuFichier(chemin);
    assert.ok(xml, "le fichier doit se lire");
    assert.match(xml!, /<style[\s>]/, "et rendre le XML du style, tel quel");

    // `null` et non une exception : ce n'est pas une faute, c'est une désignation d'un
    // AUTRE genre — le titre ou le nom d'un style installé dans Zotero. L'appelant
    // enchaîne alors sur l'installation.
    assert.equal(styleDuFichier("chicago-note-bibliography"), null);
    assert.equal(styleDuFichier("Le Lyonnais (écritures)"), null);

    // Mais un chemin qui FINIT par .csl et qu'on ne peut pas lire est une faute nommée :
    // aller chercher un style installé qui porterait ce nom serait rendre dans un style
    // que personne n'a demandé, et ça ne se voit qu'à la relecture du mémoire.
    assert.throws(() => styleDuFichier(join(REEL, "pas-un-style.csl")),
                  (e: unknown) => {
                    assert.ok(e instanceof StyleIntrouvable, String(e));
                    assert.match((e as Error).message, /ne se lit pas/);
                    return true;
                  });
  });
});
