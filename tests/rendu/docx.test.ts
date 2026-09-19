import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { docx, documentXml, footnotesXml, fragments, decoder } from "../../noyau/rendu/docx.ts";
import { zipper, crc32 } from "../../noyau/rendu/zip.ts";

// `unzip` peut manquer sur une machine de passage : on le dit plutôt que de faire
// croire que le contrôle est passé.
const aUnzip = (() => {
  try { execFileSync("unzip", ["-v"], { stdio: "pipe" }); return true; } catch { return false; }
})();

describe("l'archive", () => {
  test("elle se relit avec un outil qui n'est pas le nôtre", { skip: !aUnzip && "unzip absent" }, () => {
    // Le seul contrôle qui vaille pour un format : qu'un autre programme le lise. Une
    // archive que seul son auteur sait ouvrir n'est pas une archive.
    const d = dossierTemporaire("sitacion-zip-");
    const f = join(d, "a.zip");
    writeFileSync(f, zipper([
      { chemin: "accents.txt", contenu: "é à ù — insécable\u00A0: oui" },
      { chemin: "dossier/gros.txt", contenu: "x".repeat(5000) },
    ]));
    execFileSync("unzip", ["-t", f], { stdio: "pipe" });
    assert.equal(execFileSync("unzip", ["-p", f, "accents.txt"], { encoding: "utf8" }),
                 "é à ù — insécable\u00A0: oui");
  });

  test("les mêmes entrées donnent les mêmes octets", () => {
    // La date est fixe à dessein : un document dont les octets changent à chaque
    // exécution ne se compare pas, ne se met pas en cache, et ne dit pas si une
    // modification du code a changé la sortie.
    const a = zipper([{ chemin: "a.txt", contenu: "bonjour" }]);
    const b = zipper([{ chemin: "a.txt", contenu: "bonjour" }]);
    assert.deepEqual([...a], [...b]);
  });

  test("le CRC est celui du ZIP, pas un autre", () => {
    // Valeur de référence bien connue : « The quick brown fox… » sans le point.
    assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
    assert.equal(crc32(new Uint8Array(0)), 0);
  });
});

describe("le HTML restreint devient des runs", () => {
  test("l'italique et le gras traversent, les entités sont décodées", () => {
    assert.deepEqual(fragments("Riboulet, <i>Revue &amp; co</i>, p.&#160;76"), [
      { texte: "Riboulet, ", italique: false, gras: false },
      { texte: "Revue & co", italique: true, gras: false },
      { texte: ", p.\u00A076", italique: false, gras: false },
    ]);
  });

  test("une balise inconnue est retirée, son contenu gardé", () => {
    // `citeproc` produit des `<span>` pour des petites capitales qu'on ne sait pas
    // encore rendre. Perdre la casse d'un nom vaut mieux que perdre le nom.
    assert.equal(fragments('<span style="x">Bréan</span>').map((f) => f.texte).join(""), "Bréan");
    assert.equal(fragments("a<br/>b").map((f) => f.texte).join(""), "ab");
  });

  test("une balise jamais fermée n'emporte pas tout le reste", () => {
    const f = fragments("a<i>b");
    assert.equal(f.map((x) => x.texte).join(""), "ab");
    assert.equal(f[1]!.italique, true);
  });

  test("le décodage couvre le numérique, le nommé, et laisse le reste", () => {
    assert.equal(decoder("&#171;&#160;a&#160;&#187;"), "\u00AB\u00A0a\u00A0\u00BB");
    assert.equal(decoder("&#xE9;&amp;&nbsp;"), "é&\u00A0");
    assert.equal(decoder("&inconnue; & seul"), "&inconnue; & seul");
  });
});

describe("le document", () => {
  const CITATION = { html: "&#171;&#160;une citation&#160;&#187;", langue: "fr" };

  test("un bloc porte son retrait, et une version RTL sa direction", () => {
    const xml = documentXml([
      { ...CITATION, retrait: true },
      { html: "שלום", langue: "he" },
    ]);
    assert.match(xml, /<w:ind w:left="567"\/>/);
    assert.match(xml, /<w:bidi\/>/);
    assert.match(xml, /<w:rtl\/>/);
    assert.match(xml, /<w:lang w:val="he"\/>/);
  });

  test("les espaces de bordure sont préservés, sans quoi l'insécable saute", () => {
    // Sans `xml:space="preserve"`, Word mange l'insécable qui précède un guillemet
    // fermant — celui-là même que le profil vient de poser.
    assert.ok(!documentXml([CITATION]).includes("<w:t>"));
    assert.match(documentXml([CITATION]), /<w:t xml:space="preserve">/);
  });

  test("la note descend en bas de page, et son appel est dans le corps", () => {
    // C'est ce que le docx peut et que le presse-papier ne peut pas.
    const paras = [
      { ...CITATION, note: "Bréan, <i>Revue</i>, p.&#160;76." },
      { html: "sans référence", langue: "fr" },
      { ...CITATION, note: "<i>Ibid.</i>, p.&#160;77." },
    ];
    const corps = documentXml(paras);
    const notes = footnotesXml(paras);
    assert.match(corps, /<w:footnoteReference w:id="1"\/>/);
    assert.match(corps, /<w:footnoteReference w:id="2"\/>/);
    assert.ok(!corps.includes('w:id="3"'), "la citation sans référence n'a pas de note");
    // Les séparateurs, que Word exige même si personne ne les voit.
    assert.match(notes, /w:type="separator" w:id="-1"/);
    assert.match(notes, /w:type="continuationSeparator" w:id="0"/);
    assert.match(notes, /<w:i\/>/, "l'italique du titre survit jusque dans la note");
  });

  test("sans note, le document ne déclare pas de partie qu'il ne porte pas", () => {
    // Word refuse un document qui annonce une partie absente.
    const sans = docx([CITATION]);
    const avec = docx([{ ...CITATION, note: "une référence" }]);
    const lire = (o: Uint8Array) => new TextDecoder().decode(o);
    assert.ok(!lire(sans).includes("footnotes.xml"));
    assert.ok(lire(avec).includes("footnotes.xml"));
  });

  test("le document entier se relit avec unzip", { skip: !aUnzip && "unzip absent" }, () => {
    const d = dossierTemporaire("sitacion-docx-");
    const f = join(d, "a.docx");
    writeFileSync(f, docx([{ ...CITATION, note: "Bréan, <i>Revue</i>, p.&#160;76." }]));
    execFileSync("unzip", ["-t", f], { stdio: "pipe" });
    const liste = execFileSync("unzip", ["-l", f], { encoding: "utf8" });
    for (const part of ["[Content_Types].xml", "_rels/.rels",
                        "word/_rels/document.xml.rels", "word/document.xml",
                        "word/footnotes.xml"])
      assert.ok(liste.includes(part), `${part} manque`);
  });
});
