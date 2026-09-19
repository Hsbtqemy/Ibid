import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { base, memeLangue } from "../../noyau/typo/langue.ts";

describe("l'étiquette de langue", () => {
  test("elle se compare sur sa sous-étiquette primaire", () => {
    assert.equal(base("fr-CA"), "fr");
    assert.equal(base("  FR  "), "fr");
    assert.equal(base("grc-x-ibycus"), "grc");
    // Exiger l'étiquette entière laisserait dehors la moitié d'une base réelle : on
    // saisit en `fr-CA` et on cherche en `fr`.
    assert.ok(memeLangue("fr", "fr-CA"));
    assert.ok(memeLangue("FR-ca", "fr"));
    assert.ok(!memeLangue("fr", "grc"));
    // `fr` ne vaut pas `fra` : la base n'est pas un préfixe libre, sans quoi `he`
    // rendrait `heb` et `hebrew-quelque-chose`.
    assert.ok(!memeLangue("fr", "fra"));
  });

  test("une étiquette sans base ne vaut aucune autre, pas même une seconde vide", () => {
    assert.equal(base(""), "");
    assert.equal(base("-"), "");
    // Deux absences d'information ne se ressemblent pas : une version dont la langue
    // est inconnue ne doit hériter d'aucune règle typographique par accident.
    assert.ok(!memeLangue("", ""));
    assert.ok(!memeLangue("", "fr"));
    assert.ok(!memeLangue("-", "fr"));
  });
});
