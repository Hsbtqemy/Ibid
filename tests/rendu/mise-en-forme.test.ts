// REN-1 — ce qui sort d'une mise en forme, et ce qui ne sort jamais.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, parVersion } from "../../noyau/modele/saisie.ts";
import { nommerEdition } from "../../noyau/modele/editions.ts";
import type { Marque } from "../../noyau/modele/mise-en-forme.ts";
import { monter } from "../../noyau/rendu/sortie.ts";
import { baliser, mentionDeSoulignement, surLeRendu } from "../../noyau/rendu/mise-en-forme.ts";
import { couperLaFinale, fragments, docx } from "../../noyau/rendu/docx.ts";
import { latex } from "../../noyau/rendu/latex.ts";
import { referenceCsl } from "../../noyau/rendu/reference.ts";
import { suiteDeNotes } from "../../noyau/rendu/document.ts";
import { codeDeChamp } from "../../noyau/rendu/champ.ts";
import { profil } from "../../noyau/rendu/profils.ts";
import { lireZip } from "../../noyau/rendu/zip.ts";
import { presenter } from "../../noyau/memo/seance.ts";
import { creerCloze, creerSource } from "../../noyau/memo/cartes.ts";

const STYLE = `<?xml version="1.0" encoding="utf-8"?>
<style xmlns="http://purl.org/net/xbiblio/csl" class="note" version="1.0" default-locale="fr-FR">
<info><title>essai</title><id>essai</id><updated>2026-01-01T00:00:00+00:00</updated></info>
<citation><layout suffix="." delimiter=" ; "><group delimiter=", "><text variable="title" font-style="italic"/>
<group delimiter=" "><label variable="locator" form="short"/><text variable="locator"/></group></group></layout></citation></style>`;
const NOTICE = { id: "x", type: "book", title: "Du contrat social" };

const base = (texte: string, marques: Marque[]) => {
  const db = ouvrir(":memory:");
  migrer(db);
  const edition = nommerEdition(db, "Du contrat social");
  const { version } = saisir(db, { texte, langue: "fr", edition, locator: "46", typeLocator: "page", marques });
  return { db, version, t: parVersion(db, version)! };
};
const FR = profil("francais");

describe("la mise en forme sort", () => {
  test("italique et gras au collage ; le surlignage, jamais, d'aucune façon", async () => {
    const { db, t } = base("un deux trois", [
      { kind: "italic", debut: 0, fin: 2 }, { kind: "bold", debut: 3, fin: 7 }, { kind: "highlight", debut: 0, fin: 13 }]);
    const { rendus: [r] } = await monter(db, [t], { profil: FR });
    assert.match(r!.html, /<i>un<\/i> <b>deux<\/b> trois/);
    assert.match(r!.plat, /« ?un deux trois ?»/);
    assert.doesNotMatch(JSON.stringify(r), /mark|highlight|background|souligne/);
    const xml = new TextDecoder().decode(lireZip(docx([r!.paragraphe])).get("word/document.xml")!);
    assert.match(xml, /<w:i\/>/);
    assert.match(xml, /<w:b\/>/);
    assert.doesNotMatch(xml, /highlight|w:shd/);
    assert.match(latex([r!.paragraphe]), /\\textit\{un\} \\textbf\{deux\} trois/);
  });

  test("les insécables du profil ne décalent pas l'italique", async () => {
    const texte = "Quoi ? Le Cratyle !";
    const { db, t } = base(texte, [{ kind: "italic", debut: 10, fin: 17 }]);
    const { rendus: [r] } = await monter(db, [t], { profil: FR });
    assert.match(r!.html, /Le <i>Cratyle<\/i>\u202F!/);
    assert.deepEqual(surLeRendu("a?b", "a ?b", [{ kind: "bold", debut: 1, fin: 3 }]), [{ kind: "bold", debut: 2, fin: 4 }]);
  });

  test("des genres qui se croisent restent bien emboîtés, et le texte échappé", () => {
    assert.equal(baliser("a<b>c", [{ kind: "italic", debut: 0, fin: 3 }, { kind: "bold", debut: 2, fin: 5 }]),
      "<i>a&lt;</i><i><b>b</b></i><b>&gt;c</b>");
  });

  test("l'appel de note passe devant toute la ponctuation finale, même en travers d'une balise", async () => {
    const { avant, finale } = couperLaFinale(fragments("lire <i>le Cratyle.</i>\u00A0»"), /[\s\u00A0».]+$/u);
    assert.equal(avant.map((f) => f.texte).join("|"), "lire |le Cratyle");
    assert.equal(finale.map((f) => f.texte).join(""), ".\u00A0»");
    const p = { html: "«\u00A0<i>le Cratyle.</i>\u00A0»", langue: "fr", retrait: false, note: "Platon", placement: "note" as const, appelAvantPonctuation: true };
    assert.match(latex([p]), /\\textit\{le Cratyle\}\\footnote\{Platon\}\\textit\{\.\}/);
  });
});

describe("« je souligne »", () => {
  const MIEN: Marque[] = [{ kind: "emphasis_added", debut: 0, fin: 2 }];

  test("la référence le dit, sans style", async () => {
    const { db, t } = base("un deux", MIEN);
    const { rendus: [r] } = await monter(db, [t], { profil: FR });
    assert.match(r!.html, /<i>un<\/i>/);
    assert.equal(r!.reference, "Du contrat social, p. 46, je souligne");
    assert.match(r!.plat, /je souligne\)$/);
    const { rendus: [autre] } = await monter(db, [{ ...t, marques: [{ ...MIEN[0]!, kind: "italic" }] }], { profil: FR });
    assert.doesNotMatch(autre!.html, /je souligne/, "l'italique de l'auteur ne se signale pas");
  });

  test("avec un style, c'est le moteur qui le pose, avant le point, et le champ le garde", async () => {
    const suffixe = ", je souligne";
    const seule = await referenceCsl(NOTICE, STYLE, { locator: "46", typeLocator: "page", suffixe });
    assert.match(seule.note, /^Du contrat social, p\.\s46, je souligne\.$/);
    const suite = await suiteDeNotes([{ item: NOTICE, locator: "46", typeLocator: "page", suffixe }], STYLE);
    assert.equal(suite[0]!.note, seule.note);
    assert.match(codeDeChamp({ item: NOTICE, noteIndex: 1, rtf: "", texte: "", suffixe }, "c"), /"suffix":", je souligne"/);
  });

  test("dans la langue du style, et rien quand le mot est de l'auteur", () => {
    assert.equal(mentionDeSoulignement(MIEN, "en-GB"), "emphasis added");
    assert.equal(mentionDeSoulignement(MIEN, "de"), "Hervorhebung von mir");
    assert.equal(mentionDeSoulignement([{ kind: "italic", debut: 0, fin: 2 }], "fr"), null);
  });
});

test("une carte montre la mise en forme, sauf au recto d'un texte à trous", () => {
  const { db, version } = base("un ? deux", [{ kind: "italic", debut: 5, fin: 9 }]);
  const trou = presenter(db, creerCloze(db, version, [{ debut: 5, fin: 9 }]), FR);
  assert.ok(!("marques" in trou.recto[0]!), "l'italique désignerait le mot masqué");
  const verso = trou.verso[0] as { texte: string; marques: Marque[] };
  assert.equal([...verso.texte].slice(verso.marques[0]!.debut, verso.marques[0]!.fin).join(""), "deux");
  const source = presenter(db, creerSource(db, version, "quote_to_source"), FR);
  assert.ok("marques" in source.recto[0]!);
});
