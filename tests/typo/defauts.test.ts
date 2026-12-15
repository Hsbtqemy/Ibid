// TYP-1 — ce qu'un PDF laisse dans un texte copié, et la langue proposée. Des
// propositions : rien n'est réparé sans qu'on le demande, et des vers ne se joignent pas.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { defautsDeCopie, reparer, langueProposee, GENRES } from "../../noyau/typo/defauts.ts";

const PROSE = "Représente-toi des hommes dans une sorte de demeure souterraine en forme\n" +
  "de caverne, ayant sur toute sa largeur une entrée ouverte à la lumière ; ces hom-\n" +
  "mes sont là depuis leur enfance, les jambes et le cou pris dans des chaînes,  de\n" +
  "sorte qu'ils restent à la même place et ne voient que ce qui est devant eux, la ﬁn.";
const VERS = "μῆνιν ἄειδε θεὰ Πηληϊάδεω Ἀχιλῆος\nοὐλομένην, ἣ μυρί᾽ Ἀχαιοῖς ἄλγε᾽ ἔθηκε,\n" +
  "πολλὰς δ᾽ ἰφθίμους ψυχὰς Ἄϊδι προΐαψεν";

describe("les défauts d'un copier-coller", () => {
  test("les quatre se voient, chacun avec ses exemples", () => {
    const d = defautsDeCopie(PROSE);
    assert.deepEqual(d.map((x) => [x.genre, x.nombre]), [["cesure", 1], ["retour", 2], ["espaces", 1], ["ligature", 1]]);
    assert.match(d[0]!.exemples[0]!, /hom-⏎mes/);
  });

  test("on ne répare que ce qu'on demande", () => {
    const seulCesure = reparer(PROSE, ["cesure"]);
    assert.match(seulCesure, /ces hommes/);
    assert.match(seulCesure, /ﬁn/, "la ligature reste");
    assert.match(seulCesure, /forme\nde/, "les retours restent");
    const tout = reparer(PROSE, GENRES);
    assert.equal(tout.includes("\n"), false);
    assert.match(tout, /chaînes, de sorte/);
    assert.match(tout, /la fin\.$/);
    assert.equal(reparer(PROSE, []), PROSE, "rien demandé, rien touché");
  });

  test("des vers ne se joignent jamais, et un retour après une fin de phrase reste", () => {
    assert.deepEqual(defautsDeCopie(VERS), []);
    assert.equal(reparer(VERS, GENRES), VERS);
    const longue = "x".repeat(60) + ".\n" + "y".repeat(60);
    assert.deepEqual(defautsDeCopie(longue), []);
  });
});

describe("la langue proposée", () => {
  test("par l'écriture : polytonique, monotonique, hébreu", () => {
    assert.equal(langueProposee(VERS)?.etiquette, "grc");
    assert.equal(langueProposee("Η ζωή είναι ωραία και μεγάλη")?.etiquette, "el");
    assert.equal(langueProposee("בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם")?.etiquette, "he");
  });

  test("par les mots, seulement quand l'écart est net", () => {
    assert.equal(langueProposee(PROSE)?.etiquette, "fr");
    assert.equal(langueProposee("The unexamined life is not worth living, and that is the point of it")?.etiquette, "en");
    assert.equal(langueProposee("Le style est l'homme même."), null, "trop court pour décider");
    assert.equal(langueProposee("1234 5678"), null);
  });
});
