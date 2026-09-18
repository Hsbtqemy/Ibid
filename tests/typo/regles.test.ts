import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { plier, seReplient, REGLE_VERSION } from "../../noyau/typo/regles.ts";

describe("pliage — Unicode", () => {
  test("un mot grec combinant et le même précomposé donnent la même clé", () => {
    const combinant = "ἀλήθεια";
    const precompose = "ἀλήθεια";
    assert.notEqual(combinant, precompose, "les deux graphies diffèrent bien octet pour octet");
    assert.ok(seReplient(combinant, precompose));
  });

  test("une requête sans accents remonte la forme polytonique", () => {
    assert.ok(seReplient("ἀλήθεια", "αληθεια"));
    // Esprit rude, accent circonflexe, iota souscrit : tout tombe.
    assert.ok(seReplient("ὥδη", "ωδη"));
    assert.equal(plier("ᾳ"), "α");
  });

  test("sigma médian et sigma final se replient sur la même clé", () => {
    assert.ok(seReplient("κόσμος", "κοσμοσ"));
    assert.equal(plier("Σοφία"), plier("σοφια"));
  });

  test("« oeuvre » et « œuvre » se rejoignent, dans les deux sens", () => {
    // Ni « œ » ni « æ » ne se décomposent : Unicode les tient pour des lettres, et
    // seules les ligatures de présentation se défont toutes seules. D'où la règle.
    assert.equal("œ".normalize("NFKD"), "œ", "le fait mesuré qui justifie l'entrée");
    assert.ok(seReplient("œuvre", "oeuvre"));
    assert.ok(seReplient("Cæsar", "caesar"));
    assert.ok(seReplient("ﬁn", "fin"), "la ligature de présentation, elle, tombe seule");
  });

  test("une requête en hébreu non ponctué remonte la forme ponctuée", () => {
    const ponctue = "בְרֵאשִׁית";
    assert.ok(seReplient(ponctue, "בראשית"));
    // Et les cinq finales rejoignent leur forme médiane, comme le sigma.
    assert.ok(seReplient("שלום", "שלומ"));
    assert.ok(seReplient("מלך", "מלכ"));
  });

  test("ce qu'aucune bibliothèque standard ne fait est bien fait ici", () => {
    assert.equal("ς".toLowerCase(), "ς", "JavaScript n'a pas de casefold");
    assert.equal(plier("ς"), "σ");
    assert.equal("ß".toLowerCase(), "ß");
    assert.equal(plier("Straße"), "strasse");
  });

  test("la règle sur-rapproche là où elle ne peut pas trancher, et jamais l'inverse", () => {
    // Le turc y perd la distinction du i sans point, le suédois celle du rond en chef.
    // Du bruit, jamais du silence : c'est le sens autorisé.
    assert.ok(seReplient("Işık", "isik"));
    assert.ok(seReplient("Malmö", "malmo"));
    assert.ok(seReplient("København", "kobenhavn"));
  });

  test("la règle porte un numéro", () => {
    assert.equal(typeof REGLE_VERSION, "number");
    assert.ok(REGLE_VERSION >= 1);
  });
});

describe("pliage — ce qu'il ne fait pas", () => {
  test("il ne lemmatise pas", () => {
    // Un génitif ne rejoint pas son nominatif : c'est un autre métier, et il n'a pas
    // sa place dans une clé.
    assert.ok(!seReplient("ἀληθείας", "ἀλήθεια"));
  });

  test("replier une clé déjà pliée ne la change pas", () => {
    // Garde-fou : les entrées du tableau s'appliquent en série, et une entrée future
    // dont la sortie serait l'entrée d'une autre casserait la règle en silence.
    for (const s of ["ΚΌΣΜΟΣ", "œuvre", "Straße", "Işık", "\u05D1\u05B0\u05E8\u05B5\u05D0\u05E9\u05C1\u05B4\u05D9\u05EA", "שלום"]) {
      const une = plier(s);
      assert.equal(plier(une), une, `non idempotent sur ${JSON.stringify(s)}`);
    }
  });

  test("il ne touche pas au texte qu'on lui donne", () => {
    const source = "Μῆνιν ἄειδε, θεά";
    const avant = [...source];
    plier(source);
    assert.deepEqual([...source], avant);
  });
});
