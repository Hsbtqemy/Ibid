// REN-1 — relire un document et y retrouver ses citations.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  relire, codesDeChamp, modeDeChamp, ouvrages, rapprocher, lireUri,
} from "../../noyau/rendu/relire.ts";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { docx } from "../../noyau/rendu/docx.ts";
import { codeDeChamp } from "../../noyau/rendu/champ.ts";
import { zipper, lireZip, ArchiveIllisible, crc32 } from "../../noyau/rendu/zip.ts";

const ARTICLE = {
  id: 1766, type: "article-journal", title: "Héroïsme contrarié",
  author: [{ family: "Bréan", given: "Simon" }], issued: { "date-parts": [["2021"]] },
};

const citation = (noteIndex: number, locator: string) => codeDeChamp({
  item: ARTICLE, locator, label: "page", noteIndex,
  rtf: "{\\scaps Br\\uc0\\u233{}an}", texte: `Bréan Simon, p. ${locator}`,
}, `essai-${noteIndex}`);

/** Un `.docx` minimal, écrit à la main, où le champ a la forme que WORD lui donne. */
const commeWord = (code: string) => zipper([
  { chemin: "[Content_Types].xml", contenu: "<Types/>" },
  { chemin: "word/document.xml", contenu:
      '<?xml version="1.0"?><w:document xmlns:w="w"><w:body><w:p>' +
      '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
      `<w:r><w:instrText xml:space="preserve">${code}</w:instrText></w:r>` +
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
      "<w:r><w:t>le résultat</w:t></w:r>" +
      '<w:r><w:fldChar w:fldCharType="end"/></w:r>' +
      "</w:p></w:body></w:document>" },
]);

describe("relire un document", () => {
  test("ce qu'on écrit se retrouve, dans l'ordre et avec sa notice", () => {
    const octets = docx([
      { html: "première", langue: "fr", note: "Bréan Simon", champ: citation(1, "80") },
      { html: "seconde", langue: "fr", note: "Ibid.", champ: citation(2, "81") },
    ]);
    const r = relire(octets);
    assert.equal(r.citations.length, 2);
    assert.equal(r.illisibles, 0);
    assert.deepEqual(r.citations.map((c) => c.noteIndex), [1, 2]);
    assert.deepEqual(r.citations.map((c) => c.items[0]!.locator), ["80", "81"]);
    // La notice ENTIÈRE voyage : le document se relit sans la bibliothèque qui l'a fait.
    assert.deepEqual(r.citations[0]!.items[0]!.itemData, ARTICLE);
    assert.equal(r.citations[0]!.partie, "word/footnotes.xml");
  });

  test("le code entouré d'espaces, comme Word l'écrit, se lit", () => {
    // Le défaut mesuré contre un document de Zotero 10.0.3 : ses trois champs étaient
    // trouvés et tous les trois déclarés illisibles, parce que la lecture s'ancrait sur
    // le premier caractère et que Word entoure le code d'espaces.
    const r = relire(commeWord(` ADDIN ZOTERO_ITEM CSL_CITATION {"citationID":"a",` +
      `"properties":{"noteIndex":7},"citationItems":[{"id":1}]} `));
    assert.equal(r.illisibles, 0, "aucun champ perdu");
    assert.equal(r.citations.length, 1);
    assert.equal(r.citations[0]!.noteIndex, 7);
  });

  test("un champ qui n'est pas une citation, et un qu'on ne sait pas lire", () => {
    // Les deux se comptent à part, et c'est la distinction qui compte : une table des
    // matières n'est pas une anomalie, une citation perdue en est une.
    const autre = relire(commeWord('TOC \\o "1-3" \\h'));
    assert.deepEqual([autre.citations.length, autre.autresChamps, autre.illisibles], [0, 1, 0]);

    const casse = relire(commeWord(" ADDIN ZOTERO_ITEM CSL_CITATION {ceci n'est pas du JSON"));
    assert.deepEqual([casse.citations.length, casse.autresChamps, casse.illisibles], [0, 0, 1]);
  });

  test("un code réparti sur plusieurs runs est recollé", () => {
    // Word coupe `instrText` où il veut : un code lu morceau par morceau ne serait
    // jamais du JSON, et toutes les citations d'un document réel seraient perdues.
    const xml = '<w:fldChar w:fldCharType="begin"/>' +
      "<w:instrText> ADDIN ZOTERO_ITEM </w:instrText>" +
      "<w:instrText>CSL_CITATION {&quot;a&quot;:</w:instrText>" +
      "<w:instrText>1} </w:instrText>" +
      '<w:fldChar w:fldCharType="separate"/><w:fldChar w:fldCharType="end"/>';
    assert.deepEqual(codesDeChamp(xml),
                     [' ADDIN ZOTERO_ITEM CSL_CITATION {"a":1} ']);
  });

  test("un champ dans le résultat d'un autre ne lui vole pas son code", () => {
    // Word imbrique les champs. Sans pile, le code de l'intérieur s'ajouterait à celui
    // de l'extérieur, et les deux seraient illisibles.
    const xml = '<w:fldChar w:fldCharType="begin"/><w:instrText>DEHORS</w:instrText>' +
      '<w:fldChar w:fldCharType="separate"/>' +
      '<w:fldChar w:fldCharType="begin"/><w:instrText>DEDANS</w:instrText>' +
      '<w:fldChar w:fldCharType="separate"/><w:fldChar w:fldCharType="end"/>' +
      '<w:fldChar w:fldCharType="end"/>';
    assert.deepEqual(codesDeChamp(xml), ["DEHORS", "DEDANS"]);
  });

  test("deux champs identiques font deux champs", () => {
    // La version d'avant écartait un code déjà vu dans la SORTIE : deux « PAGE »
    // n'en faisaient qu'un, et le compte des champs d'un document en perdait. Chaque
    // étage de la pile porte son propre drapeau désormais.
    const champ = (c: string) => '<w:fldChar w:fldCharType="begin"/>' +
      `<w:instrText>${c}</w:instrText><w:fldChar w:fldCharType="end"/>`;
    assert.deepEqual(codesDeChamp(champ("PAGE") + champ("PAGE")), ["PAGE", "PAGE"]);
  });

  test("un champ SIMPLE, dont le code est un attribut, est lu aussi", () => {
    // Zotero écrit des champs complexes, mais un convertisseur peut produire celui-ci —
    // et un champ qu'on ne regarde pas est une citation perdue sans un mot.
    const xml = '<w:fldSimple w:instr=" ADDIN ZOTERO_ITEM CSL_CITATION ' +
      '{&quot;citationID&quot;:&quot;a&quot;,&quot;properties&quot;:{&quot;noteIndex&quot;:4}} ">' +
      "<w:r><w:t>résultat</w:t></w:r></w:fldSimple>";
    assert.deepEqual(codesDeChamp(xml),
      [' ADDIN ZOTERO_ITEM CSL_CITATION {"citationID":"a","properties":{"noteIndex":4}} ']);
  });

  test("un champ jamais calculé, donc sans « separate », garde son code", () => {
    const xml = '<w:fldChar w:fldCharType="begin"/><w:instrText>PAGE</w:instrText>' +
      '<w:fldChar w:fldCharType="end"/>';
    assert.deepEqual(codesDeChamp(xml), ["PAGE"]);
  });
});

describe("l'archive, relue", () => {
  test("ce que l'on zippe se dézippe, comprimé ou non", () => {
    // Un contenu que la compression fait grossir est rangé tel quel : les deux chemins
    // doivent se relire.
    const gros = "une phrase répétée pour que la compression serve. ".repeat(40);
    const parts = lireZip(zipper([
      { chemin: "a.txt", contenu: "x" },
      { chemin: "dossier/b.txt", contenu: gros },
    ]));
    const lire = (n: string) => new TextDecoder().decode(parts.get(n)!);
    assert.equal(parts.size, 2);
    assert.equal(lire("a.txt"), "x");
    assert.equal(lire("dossier/b.txt"), gros);
  });

  test("un fichier qui n'est pas une archive se dit, et ne rend pas d'octets faux", () => {
    const e = new TextEncoder().encode("ceci n'est pas un zip");
    assert.throws(() => lireZip(e), ArchiveIllisible);
  });

  test("une archive abîmée ne passe pas pour intacte", () => {
    // Le CRC est la seule chose qui distingue une archive intacte d'une archive abîmée
    // dont le contenu s'inflate quand même.
    const octets = zipper([{ chemin: "a.txt", contenu: "x" }]);
    // La charge suit l'en-tête locale de 30 octets et le nom : la chercher par sa valeur
    // trouverait le « x » du NOM du fichier, et l'essai ne prouverait rien de la charge.
    const i = 30 + "a.txt".length;
    assert.equal(octets[i], 0x78, "la charge est bien là où le format la met");
    const abime = Uint8Array.from(octets);
    abime[i] = 0x79;
    assert.throws(() => lireZip(abime), /somme de contrôle/);
  });

  test("la somme de contrôle est bien celle du ZIP", () => {
    // Le repère qui rend l'essai d'à côté crédible : une valeur connue.
    assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  });
});

describe("ce qu'un document range ailleurs que dans des champs", () => {
  test("les signets « ZOTERO_… » sont comptés, faute de savoir les lire", () => {
    // Zotero peut ranger ses citations dans des SIGNETS plutôt que dans des champs.
    // « 0 citation » sur un document qui en porte serait le pire des silences : le
    // relevé serait exact et tromperait complètement.
    const octets = zipper([
      { chemin: "word/document.xml", contenu:
          '<w:document xmlns:w="w"><w:body><w:p>' +
          '<w:bookmarkStart w:id="1" w:name="ZOTERO_ITEM_CSL_CITATION_1"/>' +
          "<w:r><w:t>Bréan Simon, p. 80</w:t></w:r>" +
          '<w:bookmarkEnd w:id="1"/></w:p></w:body></w:document>' },
    ]);
    const r = relire(octets);
    assert.equal(r.citations.length, 0);
    assert.equal(r.signetsZotero, 1, "le document en porte une, et le relevé le dit");
  });

  test("les préférences du document sont RECOLLÉES avant d'être lues", () => {
    // Elles sont coupées en tranches de 255 caractères, Word ne permettant pas plus par
    // propriété : une tranche lue seule peut couper un attribut en deux, et c'est le cas
    // ici — « field » d'un côté, « Type\" value=\"Bookmark\" » de l'autre.
    const tranche = (n: number, texte: string) =>
      `<property name="ZOTERO_PREF_${n}"><vt:lpwstr>${texte}</vt:lpwstr></property>`;
    const un = tranche(1, '&lt;data&gt;&lt;prefs&gt;&lt;pref name="field');
    const deux = tranche(2, 'Type" value="Bookmark"/&gt;&lt;/prefs&gt;&lt;/data&gt;');
    assert.equal(modeDeChamp(`<Properties>${un}${deux}</Properties>`), "Bookmark");
    // Les MÊMES tranches, déclarées dans l'autre ordre dans le fichier : c'est le
    // suffixe qui ordonne, pas la place. Et si on lit dans l'ordre du fichier, le
    // `fieldType` ne se reforme pas du tout — c'est ce que l'essai éprouve.
    assert.equal(modeDeChamp(`<Properties>${deux}${un}</Properties>`), "Bookmark");
    // Sans préférences, on ne prétend rien : c'est le cas de nos propres documents.
    assert.equal(modeDeChamp("<Properties/>"), null);
  });
});

describe("une archive abîmée ne se prend pas pour une panne", () => {
  const bon = () => zipper([{ chemin: "word/document.xml", contenu: "<w:document/>" }]);

  test("un décalage qui renvoie hors du fichier se dit", () => {
    // Ce qui sortait était un `RangeError` avec sa pile : une archive abîmée qui
    // ressemblait à une panne de l'outil.
    for (const [champ, valeur] of [[16, 0x7ffffff0], [12, 0x7ffffff0]] as const) {
      const a = bon();
      new DataView(a.buffer, a.byteOffset, a.byteLength)
        .setUint32(a.length - 22 + champ, valeur, true);
      assert.throws(() => lireZip(a), ArchiveIllisible);
    }
  });

  test("un nombre de parties gonflé se dit", () => {
    const a = bon();
    new DataView(a.buffer, a.byteOffset, a.byteLength).setUint16(a.length - 22 + 10, 900, true);
    assert.throws(() => lireZip(a), ArchiveIllisible);
  });
});

describe("les ouvrages d'un document, et ce que la base en sait", () => {
  const avecUri = (uri: string | null, titre: string, n = 1) => zipper([
    { chemin: "word/document.xml", contenu:
        '<w:document xmlns:w="w"><w:body>' +
        Array.from({ length: n }, (_, k) =>
          '<w:p><w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve">' +
          escapeXml(` ADDIN ZOTERO_ITEM CSL_CITATION ${JSON.stringify({
            citationID: `c${k}`,
            properties: { noteIndex: k + 1 },
            citationItems: [{ id: 1, itemData: { id: 1, title: titre },
                              ...(uri ? { uris: [uri] } : {}) }],
          })} `) +
          "</w:instrText><w:fldChar w:fldCharType=\"end\"/></w:p>").join("") +
        "</w:body></w:document>" },
  ]);
  const escapeXml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  test("l'URI donne le TYPE de bibliothèque, que notre schéma ne stocke pas", () => {
    assert.deepEqual(lireUri("http://zotero.org/users/2979700/items/JV96PR7W"),
                     { type: "users", bibliotheque: "2979700", cle: "JV96PR7W" });
    assert.deepEqual(lireUri("https://zotero.org/groups/12345/items/ABCD1234"),
                     { type: "groups", bibliotheque: "12345", cle: "ABCD1234" });
    // Ce qui n'en est pas une ne se devine pas.
    assert.equal(lireUri("http://example.org/x"), null);
    assert.equal(lireUri(""), null);
  });

  test("les ouvrages se dédoublonnent sur l'URI, et se comptent", () => {
    const r = relire(avecUri("http://zotero.org/users/1/items/AAA", "Le Cratyle", 3));
    const o = ouvrages(r);
    assert.equal(o.length, 1);
    assert.equal(o[0]!.citations, 3);
    assert.equal(o[0]!.uri!.cle, "AAA");
    // Rien n'a été demandé à la base : on ne prétend rien.
    assert.equal(o[0]!.connue, undefined);
  });

  test("un ouvrage sans URI n'est pas rapproché, et son absence de réponse se distingue",
    (ctx) => {
      // Le rapprocher par son titre créerait des correspondances fausses que personne ne
      // viendrait vérifier.
      const db = ouvrir(":memory:");
      migrer(db);
      ctx.after(() => db.close());
      const o = rapprocher(ouvrages(relire(avecUri(null, "Le Cratyle"))), db);
      assert.equal(o[0]!.uri, undefined);
      assert.equal(o[0]!.connue, undefined, "ni connu, ni inconnu : pas cherché");
    });

  test("connu, inconnu, et combien de citations à nous", async (ctx) => {
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    const { ulid } = await import("../../noyau/modele/id.ts");
    const { saisir } = await import("../../noyau/modele/saisie.ts");
    const edition = ulid();
    db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES (?,?,'users',?,?)`).run(edition, "Platon", "1", "AAA");
    saisir(db, { texte: "une citation à nous", langue: "fr", edition });

    const connu = rapprocher(
      ouvrages(relire(avecUri("http://zotero.org/users/1/items/AAA", "Le Cratyle"))), db);
    assert.equal(connu[0]!.connue, true);
    assert.equal(connu[0]!.edition, edition);
    assert.equal(connu[0]!.enBase, 1);

    // Et le cas pour lequel la commande existe : un ouvrage que la base ne connaît pas.
    // Sans le distinguer de « pas cherché », il ne se disait pas du tout.
    const inconnu = rapprocher(
      ouvrages(relire(avecUri("http://zotero.org/users/1/items/ZZZ", "Inconnu"))), db);
    assert.equal(inconnu[0]!.connue, false);
    assert.equal(inconnu[0]!.edition, undefined);
  });
});
