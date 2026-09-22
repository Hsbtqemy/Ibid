import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { base, memeLangue, plainteDeLangue, avisDeLangue }
  from "../../noyau/typo/langue.ts";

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

describe("ce qui peut entrer comme étiquette de langue", () => {
  test("les trente étiquettes du domaine passent, et c'est la borne qui compte", () => {
    // Une liste fermée serait une faute contre ce projet : les humanités citent
    // l'akkadien, le copte, le vieux-norrois. Le contrôle ne porte donc que sur la FORME,
    // et cet essai vérifie qu'il ne coûte rien au domaine.
    for (const t of ["fr", "grc", "la", "hbo", "ar", "he", "syc", "cop", "arc", "sa",
                     "pli", "ang", "got", "akk", "sux", "egy", "xcl", "chu", "non",
                     "fro", "frm", "grc-Grek", "fr-FR", "fr-CA", "zh-Hant", "grc-x-ibycus"])
      assert.equal(plainteDeLangue(t), null, `${t} devrait passer`);
  });

  test("ce qui n'est pas une étiquette est refusé, en disant ce qu'est une étiquette", () => {
    // « Grec ancien » porte une espace, « fr_FR » un souligné. Entrés, ils faisaient une
    // langue de plus dans la facette, et la recherche restreinte à `grc` rendait MOINS
    // que ce qu'on demandait.
    for (const t of ["Grec ancien", "fr_FR", "français (moderne)", "", "   "]) {
      const p = plainteDeLangue(t);
      assert.ok(p, `${JSON.stringify(t)} devrait être refusé`);
      assert.match(p!, /BCP 47|sans langue/);
    }
  });

  test("une étiquette bien formée qu'ICU ignore rend un AVIS, jamais un refus", () => {
    // LA BORNE QUI DÉCIDE DE TOUT. `hbo` — l'hébreu biblique — et `xcl` — l'arménien
    // classique — sont des étiquettes justes qu'ICU ne connaît pas. Refuser sur sa
    // méconnaissance fermerait la porte à deux langues réelles du public visé.
    for (const t of ["hbo", "xcl"]) {
      assert.equal(plainteDeLangue(t), null, `${t} ne doit PAS être refusé`);
      assert.ok(avisDeLangue(t), `${t} devrait rendre un avis`);
    }
    // Et une faute de frappe syntaxiquement valide tombe au même endroit : c'est tout ce
    // qu'on peut dire honnêtement d'elle.
    assert.ok(avisDeLangue("francais"));
    // Ce qu'ICU connaît ne dit rien.
    for (const t of ["fr", "grc", "la", "cop", "akk"])
      assert.equal(avisDeLangue(t), null, `${t} ne devrait rien dire`);
  });
});
