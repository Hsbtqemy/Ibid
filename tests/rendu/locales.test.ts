import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { disponibles, locale, REPLI } from "../../noyau/rendu/locales.ts";

describe("les localisations CSL", () => {
  test("le français et le repli anglais sont versés au dépôt", () => {
    // Mesuré : Zotero ne les laisse pas sur le disque, il les empaquette. Un chemin
    // deviné dans son installation changerait à la prochaine version.
    const o = disponibles();
    assert.ok(o.includes("fr-FR"), `disponibles : ${o}`);
    assert.ok(o.includes(REPLI), "citeproc s'arrête sans son repli");
  });

  test("la française contient bien les mots français", () => {
    // Le défaut qu'on évite est sournois : sans localisation, une référence française
    // sort en anglais et a l'air juste.
    const fr = locale("fr-FR");
    assert.match(fr, /xml:lang="fr-FR"/);
    assert.match(fr, /<term name="editor"[^>]*>[\s\S]{0,200}éd\./);
  });

  test("une étiquette inconnue retombe, et en deux temps", () => {
    // `fr-CA` doit retomber sur le français avant l'anglais : servir de l'anglais à
    // qui demande du français canadien, c'est perdre l'essentiel pour un détail.
    assert.match(locale("fr-CA"), /xml:lang="fr-FR"/);
    assert.match(locale("de-DE"), /xml:lang="en-US"/);
    assert.match(locale(""), /xml:lang="en-US"/);
  });

  test("la casse de l'étiquette n'a pas à être devinée", () => {
    assert.match(locale("FR-fr"), /xml:lang="fr-FR"/);
  });

  test("chaque fichier porte sa licence, qui voyage donc avec lui", () => {
    assert.match(locale("fr-FR"), /creativecommons\.org\/licenses\/by-sa\/3\.0/);
  });
});
