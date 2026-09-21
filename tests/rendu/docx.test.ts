import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { lisible, lecteur, listerArchive, lireEntree } from "../archive.ts";
import {
  docx, documentXml, footnotesXml, fragments, decoder, echapper, type Fragment,
} from "../../noyau/rendu/docx.ts";
import { zipper, crc32, lireZip } from "../../noyau/rendu/zip.ts";
import { signetDeCitation } from "../../noyau/rendu/passages-cites.ts";

describe("l'archive", () => {
  test("elle se relit avec un outil qui n'est pas le nôtre",
       { skip: !lisible && `aucun lecteur ZIP ne s’est prouvé ici (${lecteur})` }, () => {
    // Le seul contrôle qui vaille pour un format : qu'un autre programme le lise. Une
    // archive que seul son auteur sait ouvrir n'est pas une archive.
    const d = dossierTemporaire("ibid-zip-");
    const f = join(d, "a.zip");
    writeFileSync(f, zipper([
      { chemin: "accents.txt", contenu: "é à ù — insécable\u00A0: oui" },
      { chemin: "dossier/gros.txt", contenu: "x".repeat(5000) },
    ]));
    assert.deepEqual(listerArchive(f).sort(), ["accents.txt", "dossier/gros.txt"]);
    assert.equal(lireEntree(f, "accents.txt"), "é à ù — insécable\u00A0: oui");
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
  /** Un fragment sans mise en forme : ce qui n'est pas dit est faux. */
  const nu = (texte: string, mis: Partial<Fragment> = {}): Fragment => ({
    texte, italique: false, gras: false, petitesCapitales: false,
    exposant: false, indice: false, ...mis,
  });

  test("l'italique et le gras traversent, les entités sont décodées", () => {
    assert.deepEqual(fragments("Riboulet, <i>Revue &amp; co</i>, p.&#160;76"), [
      nu("Riboulet, "), nu("Revue & co", { italique: true }), nu(", p.\u00A076"),
    ]);
  });

  test("les petites capitales et l'exposant ne se perdent plus", () => {
    // Le défaut vu dans un document ouvert pour de bon : « no 23 » en romain, là où le
    // style demande un « o » en exposant et un nom en petites capitales — et là où le
    // CHAMP de la même note annonce `{\scaps …}` et `n\super o\nosupersub{}`. Le
    // document disait le contraire de ce qu'il déclarait de lui-même.
    assert.deepEqual(
      fragments('<span style="font-variant:small-caps;">Bréan</span>, n<sup>o</sup> 23'),
      [nu("Bréan", { petitesCapitales: true }), nu(", n"),
       nu("o", { exposant: true }), nu(" 23")]);
    assert.deepEqual(fragments("H<sub>2</sub>O"),
                     [nu("H"), nu("2", { indice: true }), nu("O")]);
  });

  test("un span qui ÉTEINT l'italique l'éteint", () => {
    // `citeproc` écrit `font-style:normal` pour composer en romain un titre cité dans
    // un titre en italique. Un compteur ne sait qu'allumer ; il laissait le titre
    // intérieur en italique, c'est-à-dire l'inverse de la règle typographique.
    const f = fragments('<i>Le <span style="font-style:normal;">Cratyle</span> relu</i>');
    assert.deepEqual(f.map((x) => [x.texte, x.italique]),
                     [["Le ", true], ["Cratyle", false], [" relu", true]]);
  });

  test("une balise inconnue est retirée, son contenu gardé", () => {
    assert.equal(fragments('<span style="x">Bréan</span>').map((f) => f.texte).join(""), "Bréan");
    assert.equal(fragments("a<br/>b").map((f) => f.texte).join(""), "ab");
    // Une fermante sans ouvrante ne doit rien rendre qu'elle n'ait pris.
    const f = fragments("<i>a</span>b</i>c");
    assert.deepEqual(f.map((x) => [x.texte, x.italique]),
                     [["a", true], ["b", true], ["c", false]]);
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

/** Les codes de champ de PREMIER NIVEAU, reconstitués comme Word les lira — les champs
 *  imbriqués rendus entre accolades, à la façon dont Word les affiche.
 *
 *  Un instrument, et il en faut un juste : le même jour, un `<w:t[^>]*>` qui attrapait
 *  aussi `<w:tab/>` a fait chercher un défaut dans un code qui n'en avait pas. */
const codesDeChamp = (xml: string): string[] => {
  const jetons = [...xml.matchAll(
    /<w:fldChar w:fldCharType="(begin|separate|end)"\/>|<w:instrText[^>]*>(.*?)<\/w:instrText>/g)];
  const codes: string[] = [];
  let profondeur = 0, code = "";
  for (const [, borne, texte] of jetons) {
    if (borne === "begin") { profondeur++; if (profondeur > 1) code += "{"; }
    else if (borne === "end") {
      if (profondeur > 1) code += "}";
      if (--profondeur === 0 && code.trim()) { codes.push(code.trim()); code = ""; }
    } else if (borne !== "separate") code += texte;
  }
  return codes;
};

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

  test("les propriétés du paragraphe sortent dans l'ordre du schéma", () => {
    // `CT_PPrBase` fixe la suite de ses enfants, et Word refuse d'ouvrir un document
    // qui la donne autrement. L'ordre du schéma n'est pas celui du sens : `w:bidi`
    // vient AVANT `w:ind`, alors qu'on pense au retrait avant la direction.
    //
    // Aucun essai ne croisait les deux : les blocs en retrait étaient en français, les
    // versions RTL n'étaient pas en bloc. Le document sortait donc hors schéma pour une
    // citation en hébreu rendue en bloc — le cas exact pour lequel `estRtl` existe.
    const xml = documentXml([{
      html: "שלום", langue: "he", retrait: true,
      style: "Index2", sautDePage: true,
    }]);
    const pPr = /<w:pPr>(.*?)<\/w:pPr>/s.exec(xml)?.[1] ?? "";
    const rang = ["w:pStyle", "w:pageBreakBefore", "w:bidi", "w:ind"]
      .map((balise) => pPr.indexOf(`<${balise}`));
    assert.ok(rang.every((i) => i >= 0), `une propriété manque : ${pPr}`);
    assert.deepEqual(rang, [...rang].sort((a, b) => a - b),
                     `hors de l'ordre du schéma : ${pPr}`);
  });

  test("un style nommé est un style défini, sinon Word l'ignore sans un mot", () => {
    // Le défaut serait muet : un `w:pStyle` qui désigne un style absent est ignoré, le
    // paragraphe sort en Normal, et rien ne le signale. Le contrôle est donc structurel
    // — tout style que le document NOMME, l'archive doit le DÉFINIR.
    const parties = lireZip(docx([
      { html: "Index des passages cités", langue: "und", style: "IndexHeading" },
      { html: "<i>La République</i>", langue: "und", style: "Index1" },
      { html: "Rép. 514a", langue: "und", style: "Index2", renvois: ["ibid_cit_0001"] },
    ]));
    const texte = (nom: string) =>
      new TextDecoder().decode(parties.get(nom) ?? new Uint8Array());

    const nommes = [...texte("word/document.xml")
      .matchAll(/<w:pStyle w:val="([^"]+)"\/>/g)].map((m) => m[1]);
    assert.deepEqual(nommes, ["IndexHeading", "Index1", "Index2"]);

    const styles = texte("word/styles.xml");
    for (const nom of nommes)
      assert.match(styles, new RegExp(`w:styleId="${nom}"`), `« ${nom} » n'est pas défini`);

    // Et déclarée des deux côtés : une partie non déclarée fait refuser le document.
    assert.match(texte("[Content_Types].xml"), /PartName="\/word\/styles\.xml"/);
    assert.match(texte("word/_rels/document.xml.rels"), /Target="styles\.xml"/);
  });

  test("sans style nommé, aucune styles.xml : on n'impose rien à qui n'a rien demandé", () => {
    // Le refus posé en tête du module. Une `styles.xml` embarquée dans un document qui
    // ne nomme aucun style serait une mise en forme offerte à un document d'accueil qui
    // ne la demandait pas.
    const parties = lireZip(docx([CITATION]));
    const texte = (nom: string) =>
      new TextDecoder().decode(parties.get(nom) ?? new Uint8Array());
    assert.ok(!parties.has("word/styles.xml"));
    assert.ok(!texte("[Content_Types].xml").includes("styles"));
    assert.equal(texte("word/_rels/document.xml.rels").includes("styles.xml"), false);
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

  test("l'appel de note précède la ponctuation finale, comme le veut l'usage français", () => {
    // « …qu'une simple ne¹ » et non « … »¹. C'est la règle française, et c'est une
    // propriété du document qu'on écrit — pas de la langue citée.
    const cit = { html: "&#171;&#160;qu’une simple ne&#160;&#187;", langue: "fr",
                  note: "Bréan, p.&#160;76." };
    const avant = documentXml([{ ...cit, appelAvantPonctuation: true }]);
    // Le texte est coupé en deux runs, et l'appel se glisse entre eux.
    assert.match(avant, /qu’une simple ne<\/w:t><\/w:r><w:r><w:rPr><w:vertAlign[^>]*\/><\/w:rPr><w:footnoteReference w:id="1"\/><\/w:r>/);
    assert.match(avant, /<w:footnoteReference w:id="1"\/><\/w:r><w:r>[\s\S]*?<w:t xml:space="preserve">\u00A0»<\/w:t>/);

    // Le défaut reste l'autre usage, et c'est le comportement d'avant ce réglage : un
    // profil qui ne dit rien ne doit pas se mettre à déplacer des appels de note.
    const apres = documentXml([cit]);
    assert.match(apres, /\u00A0»<\/w:t><\/w:r><w:r><w:rPr><w:vertAlign[^>]*\/><\/w:rPr><w:footnoteReference/);
  });

  test("en bloc, l'appel précède le point final", () => {
    const x = documentXml([{ html: "un long passage qui se termine par un point.",
                             langue: "fr", retrait: true, note: "Ibid.",
                             appelAvantPonctuation: true }]);
    assert.match(x, /par un point<\/w:t><\/w:r><w:r><w:rPr><w:vertAlign/);
    assert.match(x, /<w:footnoteReference w:id="1"\/><\/w:r><w:r>[\s\S]*?<w:t xml:space="preserve">\.<\/w:t>/);
  });

  test("sans ponctuation finale, l'appel reste au bout", () => {
    // Un texte qui finit sur un mot — ou sur une balise fermante — n'a rien devant quoi
    // se glisser, et l'appel ne doit pas pour autant disparaître.
    const x = documentXml([{ html: "voir <i>la Revue</i>", langue: "fr", note: "n. 1",
                             appelAvantPonctuation: true }]);
    assert.match(x, /la Revue<\/w:t><\/w:r><w:r><w:rPr><w:vertAlign/);
  });

  test("une apostrophe finale n'est pas de la ponctuation", () => {
    // « aujourd'hui » existe ; un mot ne doit pas perdre sa fin parce qu'il s'achève
    // sur une apostrophe.
    const x = documentXml([{ html: "il vient d’aujourd’hui", langue: "fr", note: "n.",
                             appelAvantPonctuation: true }]);
    assert.match(x, /d’aujourd’hui<\/w:t><\/w:r><w:r><w:rPr><w:vertAlign/);
  });

  test("sans note, le document ne déclare pas de partie qu'il ne porte pas", () => {
    // Word refuse un document qui annonce une partie absente.
    const sans = docx([CITATION]);
    const avec = docx([{ ...CITATION, note: "une référence" }]);
    const lire = (o: Uint8Array) => new TextDecoder().decode(o);
    assert.ok(!lire(sans).includes("footnotes.xml"));
    assert.ok(lire(avec).includes("footnotes.xml"));
  });

  test("un caractère de contrôle ne rend pas le document illisible", () => {
    // Le défaut le plus coûteux qu'on pouvait laisser là : UNE citation ponctuée d'un
    // caractère invisible, et Word refuse le document ENTIER en annonçant un fichier
    // corrompu, sans dire où ni pourquoi. L'export d'une thèse perdu pour un octet.
    //
    // Et il arrive pour de bon : U+000C est ce qu'un extracteur de PDF laisse à la place
    // d'un changement de page, et l'océrisation en sème d'autres. XML 1.0 n'en accepte
    // aucun sous l'espace, sauf tabulation, saut de ligne et retour chariot — et ils ne
    // s'échappent PAS : « &#1; » est tout aussi interdit que l'octet lui-même, ce qui
    // est la raison pour laquelle on les retire au lieu de les coder.
    for (const vilain of ["\u0000", "\u0001", "\u000C", "\u001F", "\uFFFE"])
      assert.equal(echapper(`un texte${vilain}ponctué`), "un texteponctué",
                   JSON.stringify(vilain));
    // Ce que XML PORTE reste intact : tabulation, saut de ligne, retour chariot.
    assert.equal(echapper("a\tb\nc\rd"), "a\tb\nc\rd");
    // Et l'échappement ordinaire n'a pas bougé.
    assert.equal(echapper('Marx & Engels <disent> "ceci"'),
                 "Marx &amp; Engels &lt;disent&gt; &quot;ceci&quot;");
  });

  test("une entité qui décode vers un caractère interdit tombe aussi", () => {
    // L'ordre compte : les entités sont décodées par `fragments`, et c'est le texte
    // DÉCODÉ qui passe par l'échappement. Une garde posée avant le décodage ne servirait
    // qu'aux caractères déjà littéraux, et « &#12; » traverserait quand même.
    const f = fragments("un texte&#12;coupé");
    assert.equal(f[0]!.texte, "un texte\u000Ccoupé", "le fragment porte encore le caractère");
    assert.equal(echapper(f[0]!.texte), "un textecoupé");
  });

  test("le document entier se relit avec un lecteur indépendant",
       { skip: !lisible && `aucun lecteur ZIP ne s’est prouvé ici (${lecteur})` }, () => {
    const d = dossierTemporaire("ibid-docx-");
    const f = join(d, "a.docx");
    writeFileSync(f, docx([{ ...CITATION, note: "Bréan, <i>Revue</i>, p.&#160;76." }]));
    const liste = listerArchive(f);
    for (const part of ["[Content_Types].xml", "_rels/.rels",
                        "word/_rels/document.xml.rels", "word/document.xml",
                        "word/footnotes.xml"])
      assert.ok(liste.includes(part), `${part} manque parmi ${liste.join(", ")}`);
    // Et l'italique du titre a bien traversé jusque dans la note.
    assert.match(lireEntree(f, "word/footnotes.xml"), /<w:i\/>/);
  });
});

describe("un saut de ligne devient un saut de ligne", () => {
  test("`w:br` entre les lignes, et le texte reste dans ses `w:t`", () => {
    // Dans un `w:t`, un `\n` n'est que de l'espace : Word le rendait par une espace, et
    // une citation en vers sortait en prose. La même décision que `htmlDuTexte` porte
    // pour le presse-papier, dite ici dans la langue du format.
    const xml = documentXml([{ html: "μῆνιν ἄειδε θεά\nοὐλομένην", langue: "grc" }]);
    assert.match(xml, /<w:t xml:space="preserve">μῆνιν ἄειδε θεά<\/w:t><w:br\/><w:t xml:space="preserve">οὐλομένην<\/w:t>/);
  });

  test("une prose d'un seul tenant ne gagne aucun saut", () => {
    const xml = documentXml([{ html: "une citation sans saut", langue: "fr" }]);
    assert.doesNotMatch(xml, /<w:br\/>/);
  });
});

describe("la note de bas de page devient un champ", () => {
  const CODE = 'ADDIN ZOTERO_ITEM CSL_CITATION {"citationID":"a","properties":{}}';

  test("les quatre temps d'un champ Word encadrent la référence", () => {
    const xml = footnotesXml([
      { html: "citation", langue: "fr", note: "Bréan Simon, <i>Revue</i>", champ: CODE },
    ]);
    // On ouvre, on écrit le code, on sépare, on met le résultat, on ferme. Ce qui est
    // entre `separate` et `end` est ce que le lecteur voit ; ce qui est dans
    // `instrText` est ce qui permet de le refaire.
    const ordre = [...xml.matchAll(/fldCharType="(begin|separate|end)"|<w:instrText/g)]
      .map((m) => m[1] ?? "instrText");
    assert.deepEqual(ordre, ["begin", "instrText", "separate", "end"]);
    // Le résultat est DEDANS, et il a gardé son italique.
    const dedans = xml.slice(xml.indexOf('fldCharType="separate"'),
                            xml.indexOf('fldCharType="end"'));
    assert.match(dedans, /Bréan Simon/);
    assert.match(dedans, /<w:i\/>/);
  });

  test("le code est échappé : son JSON porte des guillemets", () => {
    const xml = footnotesXml([
      { html: "c", langue: "fr", note: "réf", champ: CODE },
    ]);
    assert.ok(!xml.includes('"citationID"'), "un guillemet nu casserait le XML");
    assert.match(xml, /&quot;citationID&quot;/);
    // Et ce qui a été échappé se déséchappe en ce qu'on avait écrit : un code de champ
    // abîmé au passage ne reconstruirait rien, et rien ne le dirait.
    const instr = /<w:instrText[^>]*>([\s\S]*?)<\/w:instrText>/.exec(xml)?.[1] ?? "";
    assert.equal(decoder(instr), CODE);
  });

  test("un style à références dans le texte n'ouvre aucune note", () => {
    // Le défaut vu en conduisant : un style auteur-date sortait « (Bréan, 2021, p. 80) »
    // AU BAS DE LA PAGE. Personne ne renvoie en bas de page pour lire un appel qui tient
    // en huit caractères — et `styles.ts` disait déjà dans son propre commentaire que le
    // format « change ce que copier une citation doit produire ».
    const paras = [{ html: "citation", langue: "fr", note: "(Bréan, 2021)",
                     placement: "texte" as const, champ: CODE }];
    const corps = documentXml(paras);
    assert.match(corps, /\(Bréan, 2021\)/, "la référence est dans le corps");
    assert.ok(!corps.includes("footnoteReference"), "et aucun appel de note");
    assert.match(corps, /fldCharType="begin"/, "le champ la suit dans le corps");
    // Aucune note, donc aucune partie `footnotes.xml` : un document qui en embarquerait
    // une vide mentirait sur ce qu'il contient.
    const notes = footnotesXml(paras);
    assert.ok(!notes.includes("(Bréan"));
    const lire = new TextDecoder().decode(docx(paras));
    assert.ok(!lire.includes("footnotes.xml"), "ni la partie, ni sa déclaration");
  });

  test("sans code, la note reste ce qu'elle était", () => {
    // Un champ vide ne vaut pas mieux que pas de champ : il ferait mentir le document
    // sur ce qu'il sait de lui-même.
    const xml = footnotesXml([{ html: "c", langue: "fr", note: "réf" }]);
    assert.ok(!xml.includes("fldChar"));
    assert.match(xml, /réf/);
  });
});

describe("le signet et les renvois de page, dans les deux sorties du paragraphe", () => {
  test("un paragraphe les porte, appel de note avant OU après la ponctuation", () => {
    // Ce paragraphe a DEUX sorties, et celle du profil français — qui glisse l'appel de
    // note avant la ponctuation finale — perdait tout ce qui s'ajoute après le texte. Un
    // document exporté avec le profil PAR DÉFAUT sortait donc sans un seul signet, et
    // l'index renvoyait à des signets absents : une sortie qui a l'air de marcher.
    for (const appelAvantPonctuation of [true, false]) {
      const xml = documentXml([{
        html: "&#171;&#160;une citation&#160;&#187;", langue: "fr", note: "réf",
        appelAvantPonctuation, signet: "ibid_cit_0001",
      }]);
      assert.match(xml, /<w:bookmarkStart w:id="\d+" w:name="ibid_cit_0001"\/>/,
                   `signet perdu avec appelAvantPonctuation=${appelAvantPonctuation}`);
      assert.match(xml, /<w:bookmarkEnd w:id="\d+"\/>/);
      // Le MÊME identifiant des deux côtés : Word refuse un signet qui ne se ferme pas.
      const ouvre = /bookmarkStart w:id="(\d+)"/.exec(xml)?.[1];
      const ferme = /bookmarkEnd w:id="(\d+)"/.exec(xml)?.[1];
      assert.equal(ouvre, ferme);
    }
  });

  test("un renvoi est un champ que le traitement de texte calcule", () => {
    const xml = documentXml([
      { html: "Rép. 514a", langue: "und", retrait: true, renvois: ["ibid_cit_0001", "ibid_cit_0003"] },
    ]);
    assert.match(xml, /PAGEREF ibid_cit_0001 \\h/);
    assert.match(xml, /PAGEREF ibid_cit_0003 \\h/);
    // Une tabulation avant le premier, et un résultat provisoire : un champ vide se
    // lirait comme un bogue.
    assert.match(xml, /<w:tab\/>/);
    assert.match(xml, /<w:t>\?<\/w:t>/);
  });

  test("un renvoi qui répète la page précédente la TAIT, et c'est Word qui compare", () => {
    // « 12, 12, 12 » dès que deux occurrences tombent sur la même page, et huit
    // occurrences rendaient la ligne illisible. On ne peut pas dédoublonner ici : on ne
    // connaît pas les pages. Word sait comparer deux champs, et la syntaxe a été
    // essayée sur une machine réelle avant d'entrer — un champ dans le texte entre
    // guillemets d'un `IF` n'était pas une évidence.
    const xml = documentXml([{
      html: "Rép. 514a", langue: "und", style: "Index2",
      renvois: ["ibid_cit_0001", "ibid_cit_0002", "ibid_cit_0007"],
    }]);

    // Ce que WORD lira : les codes de champ de premier niveau, reconstitués.
    assert.deepEqual(codesDeChamp(xml), [
      "PAGEREF ibid_cit_0001 \\h",
      'IF { PAGEREF ibid_cit_0002 } = { PAGEREF ibid_cit_0001 } "" ", { PAGEREF ibid_cit_0002 \\h }"',
      'IF { PAGEREF ibid_cit_0007 } = { PAGEREF ibid_cit_0002 } "" ", { PAGEREF ibid_cit_0007 \\h }"',
    ]);

    // Chaque `IF` compare avec le PRÉCÉDENT, et cela suffit : les renvois sont dans
    // l'ordre du document, donc leurs pages sont croissantes et deux pages égales sont
    // voisines. Mesuré dans Word le 21 septembre — 1, 1, 1, 2, 2, 3, 3, 3, 4.
    //
    // La virgule est DANS le champ : elle ne doit pas s'écrire quand la page ne
    // s'écrit pas, sinon la ligne finirait sur « 12, » suivi de rien.
    assert.ok(!/<w:t xml:space="preserve">, <\/w:t>/.test(xml));

    // Et tous les champs se ferment : Word refuse un document dont un champ reste
    // ouvert, et l'imbrication multiplie les occasions de se tromper.
    assert.equal((xml.match(/fldCharType="begin"/g) ?? []).length,
                 (xml.match(/fldCharType="end"/g) ?? []).length);
  });

  test("deux signets d'un même document n'ont jamais le même identifiant", () => {
    // Word exige des identifiants de signet UNIQUES dans un document. Le nôtre se
    // dérive du NOM par un djb2 modulo 2^30 — dérivé, pour que deux documents rendus
    // dans le même processus aient les mêmes octets. Un hachage peut collisionner ;
    // avec les noms que nous produisons vraiment, il ne collisionne pas, et c'est ce
    // qu'il faut garder plutôt que de le supposer.
    //
    // 20 000 citations : bien au-delà d'une thèse, qui en porte quelques milliers.
    const vus = new Map<string, string>();
    for (let n = 1; n <= 20000; n++) {
      const nom = signetDeCitation(n);
      const xml = documentXml([{ html: "x", langue: "fr", signet: nom }]);
      const id = /bookmarkStart w:id="(\d+)"/.exec(xml)![1]!;
      const deja = vus.get(id);
      assert.equal(deja, undefined,
                   `« ${nom} » et « ${deja} » partagent l'identifiant ${id}`);
      vus.set(id, nom);
    }
  });

  test("l'identifiant d'un signet ne dépend pas de l'ordre des appels", () => {
    // Un compteur de module serait partagé entre deux documents rendus dans le même
    // processus, donc deux documents dont les octets dépendent de l'ordre d'appel — ce
    // que `zip.ts` refuse en fixant ses dates.
    const un = documentXml([{ html: "a", langue: "fr", signet: "ibid_cit_0001" }]);
    documentXml([{ html: "b", langue: "fr", signet: "autre" }]);
    const deux = documentXml([{ html: "a", langue: "fr", signet: "ibid_cit_0001" }]);
    assert.equal(un, deux);
  });

  test("sans signet ni renvoi, aucune marque", () => {
    const xml = documentXml([{ html: "c", langue: "fr", note: "réf" }]);
    assert.ok(!xml.includes("bookmark"));
    assert.ok(!xml.includes("PAGEREF"));
  });
});
