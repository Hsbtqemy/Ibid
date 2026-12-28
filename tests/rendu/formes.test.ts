import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { enTexte, enHtml, enNote, enNoteHtml, enBlocTexte, enBlocHtml, reference, annoncerLocator,
  plainteDuLocator } from "../../noyau/rendu/formes.ts";
import type { Trouvee } from "../../noyau/modele/saisie.ts";

const t = (o: Partial<Trouvee> = {}): Trouvee => ({
  version: "V", texte: "Μετὰ ταῦτα δή", langue: "grc",
  locator: null, typeLocator: null, lecture: null, passage: "P", adresse: null, adresseNue: null, tri: null,
  titreOeuvre: null, triOeuvre: null, source: null, marques: [],
  edition: null, publication: null, bibliotheque: null, typeBibliotheque: null, cleItem: null, figee: false, aVerifier: false, moteur: null,
  traducteurs: [], auteurs: [], ...o,
});

describe("sortie d'une citation", () => {
  test("la référence se lit dans l'ordre : source, lieu, page", () => {
    assert.equal(
      reference(t({ source: "La République (Belles Lettres, 1932)", adresse: "Rép. 514a",
                    locator: "273", typeLocator: "page" })),
      "La République (Belles Lettres, 1932), Rép. 514a, p. 273");
    assert.equal(reference(t()), "");
  });

  test("l'auteur vient devant la source", () => {
    assert.equal(reference(t({ auteurs: ["Proust"], source: "À la recherche du temps perdu",
                               locator: "12", typeLocator: "page" })),
                 "Proust, À la recherche du temps perdu, p. 12");
  });

  test("un locator s'annonce pour ce qu'il est, ou ne s'annonce pas", () => {
    // « p. » devant n'importe quoi faisait sortir une position EPUB en fausse page :
    // une référence qu'aucun lecteur ne peut suivre, et qui ne se distingue pas d'une
    // vraie à la lecture.
    assert.equal(annoncerLocator("273", "page"), "p. 273");
    assert.equal(annoncerLocator("1487", "kindle_location"), "empl. 1487");
    assert.equal(annoncerLocator("epubcfi(/6/14!/4/2/14/2)", "epub_cfi"), "EPUB epubcfi(/6/14!/4/2/14/2)");
    // Un type inconnu ou absent se rend nu : mieux vaut un locator sans étiquette
    // qu'une étiquette qui ment.
    assert.equal(annoncerLocator("§ 12", "other"), "§ 12");
    assert.equal(annoncerLocator("§ 12", null), "§ 12");
    // Et la référence entière en hérite.
    assert.equal(reference(t({ source: "Un EPUB", locator: "epubcfi(/6/4)", typeLocator: "epub_cfi" })),
                 "Un EPUB, EPUB epubcfi(/6/4)");
  });

  test("une citation sans référence sort quand même citable", () => {
    assert.equal(enTexte(t()), "« Μετὰ ταῦτα δή »");
  });

  test("le texte sort tel qu'il est entré", () => {
    // Invariant 1 : `text_raw` est intouchable. Aucune règle typographique ne
    // s'applique ici — ni espace avant les signes doubles, ni rien : c'est un
    // arbitrage ouvert de REN-1, et l'appliquer d'autorité serait le trancher.
    const source = 'Il dit : "oui" ! Et partit...';
    assert.ok(enTexte(t({ texte: source })).includes(source));
    assert.ok(enHtml(t({ texte: source })).includes(" "));
  });

  test("le HTML échappe ce qui casserait un collage", () => {
    const h = enHtml(t({ texte: "a < b & c > d", source: "<script>" }));
    assert.ok(h.includes("a &lt; b &amp; c &gt; d"));
    assert.ok(!h.includes("<script>"));
    assert.ok(h.includes('lang="grc"'), "la langue voyage avec le texte");
  });

  test("un style à notes met la référence en dessous, et garde les guillemets", () => {
    // C'est la forme de la note : le texte dans le corps, la référence au bas de la
    // page. Les guillemets restent — c'est la note qui se détache, pas la citation.
    const n = enNote(t({ texte: "une phrase" }), "Riboulet, « Le sexe… », p. 76.");
    assert.equal(n, "« une phrase »\n\nRiboulet, « Le sexe… », p. 76.");
  });

  test("le HTML de la référence traverse, celui de la citation est échappé", () => {
    // Les deux arrivent par des chemins différents, et il le faut : le HTML de
    // `citeproc` porte les italiques des titres, que Word doit conserver — l'échapper
    // les détruirait. Le texte de la citation, lui, vient de la source et n'est jamais
    // du balisage.
    const h = enNoteHtml(t({ texte: "a < b & c" }), "Riboulet, <i>Revue</i>, p. 76.");
    assert.ok(h.includes("a &lt; b &amp; c"), h);
    assert.ok(h.includes("<i>Revue</i>"), h);
    assert.ok(h.includes('lang="grc"'), "la langue voyage avec le texte");
  });

  test("en bloc, les guillemets partent et la référence reste — dans les deux sorties", () => {
    // En HTML, un bloc sans style perdait sa référence en silence : dans la sortie
    // même qui part vers Word, et sans rien qui le signale.
    assert.equal(enBlocTexte("une longue citation", "VII, 514, p. 42"),
                 "une longue citation\n\nVII, 514, p. 42");
    const h = enBlocHtml("une longue citation", "fr", "VII, 514, p. 42");
    assert.ok(h.includes("<blockquote"), h);
    assert.ok(!h.includes("&#171;"), "pas de guillemets en bloc");
    assert.ok(h.includes("VII, 514, p. 42"), h);
    // Une référence venue du moteur CSL traverse telle quelle ; la nôtre est échappée.
    assert.ok(enBlocHtml("x", "fr", "<i>Revue</i>", true).includes("<i>Revue</i>"));
    assert.ok(enBlocHtml("x", "fr", "a < b").includes("a &lt; b"));
    // Et sans référence, rien ne pend.
    assert.ok(!enBlocHtml("x", "fr", "").includes("reference"));
    assert.equal(enBlocTexte("x", ""), "x");
  });

  test("les guillemets et leurs espaces sont des entités, qui traversent les collages", () => {
    const h = enHtml(t());
    assert.ok(h.includes("&#171;&#160;") && h.includes("&#160;&#187;"));
  });
});

describe("un saut de ligne est un saut de ligne", () => {
  // La décision du 20 septembre. `text_raw` garde les sauts — c'est l'invariant 1 —, et
  // le rendu les perdait tous : un `\n` dans un `<p>` est une espace. Une citation en
  // vers collée dans Word devenait de la prose, en silence, dans un projet dont les
  // sources sont Homère et les Psaumes.
  const vers = t({ texte: "μῆνιν ἄειδε θεά\nοὐλομένην" });

  test("les trois formes HTML le disent, et la forme texte n'a rien à dire", () => {
    assert.match(enHtml(vers), /μῆνιν ἄειδε θεά<br\/>οὐλομένην/);
    assert.match(enBlocHtml(vers.texte, "grc", ""), /θεά<br\/>οὐλ/);
    assert.match(enNoteHtml(vers, "<i>Il.</i>"), /θεά<br\/>οὐλ/);
    // En texte brut, le saut est déjà un saut : rien à convertir, et surtout rien à
    // ajouter.
    assert.match(enTexte(vers), /θεά\nοὐλ/);
    assert.doesNotMatch(enTexte(vers), /<br/);
  });

  test("une ligne vide entre deux strophes en fait deux, et non une", () => {
    assert.match(enHtml(t({ texte: "a\n\nb" })), /a<br\/><br\/>b/);
  });

  test("l'étiquette de langue est échappée, et elle ne l'était pas", () => {
    // Deux copies d'`echapper` vivaient dans ce dépôt, et celle d'ici n'échappait pas le
    // guillemet droit. La langue vient de `--langue` et part dans un ATTRIBUT : un
    // guillemet dedans sortait de l'attribut et cassait le balisage de la citation —
    // dans la sortie même qui va vers Word.
    const html = enHtml(t({ langue: 'fr" data-x="' }));
    // L'attribut est entier : ce qui suit n'est plus du balisage, c'est du texte dans une
    // valeur. Avant, `lang="fr"` se fermait et `data-x` devenait un attribut.
    assert.match(html, /<p lang="fr&quot; data-x=&quot;">/);
  });
});

describe("le locator se donne nu, et le contrôle vit là où l'étiquette s'ajoute", () => {
  test("ce qui porte déjà son étiquette est refusé, et le refus montre le doublon", () => {
    const p = plainteDuLocator("p. 273", "page");
    assert.ok(p, "« p. 273 » devrait être refusé");
    assert.match(p!, /« 273 »/, "il dit la forme attendue");
    assert.match(p!, /p\. p\. 273/, "il montre ce qui serait sorti");
    assert.ok(plainteDuLocator("pp. 12-14", "page"));
    assert.ok(plainteDuLocator("Page 5", "page"));
    assert.ok(plainteDuLocator("empl. 1234", "kindle_location"));
    assert.ok(plainteDuLocator("EPUB epubcfi(/6/14)", "epub_cfi"));
  });

  test("et ce qui commence seulement PAR la même lettre passe", () => {
    // La borne qui compte : un contrôle trop large refuserait des locators réels et
    // fermerait la porte à qui n'a rien fait de mal. « passim » commence par p, « xii »
    // est une page liminaire, et un CFI commence littéralement par « epubcfi ».
    for (const [v, t] of [["273", "page"], ["passim", "page"], ["xii", "page"],
                          ["pl. IV", "page"], ["1234", "kindle_location"],
                          ["epubcfi(/6/14[chap05]!/4/2/16)", "epub_cfi"]] as const)
      assert.equal(plainteDuLocator(v, t), null, `${v} (${t}) devrait passer`);
    // Un type que le rendu n'étiquette pas n'a rien à refuser.
    assert.equal(plainteDuLocator("p. 3", "other"), null);
    assert.equal(plainteDuLocator("p. 3", null), null);
  });
});
