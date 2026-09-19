import { test, describe } from "node:test";
import assert from "node:assert/strict";
// Un `.js` et non un `.ts` : un navigateur ne charge pas de TypeScript, et le dépôt ne
// compile pas. Ce que l'écran FORMULE s'éprouve quand même ici, sans navigateur — c'est
// toute la raison de l'avoir séparé de son DOM.
import {
  phraseDuCompte, suivante, margeDe, presseCitation, phraseDeLEtat, alerteDIndex,
} from "../../coques/web/public/vue.js";

const reponse = (total: number, combien: number, tronquee: boolean) => ({
  total, tronquee, trouvailles: Array.from({ length: combien }, (_, i) => ({ version: `V${i}` })),
});

describe("ce que l'écran dit d'une liste", () => {
  test("le total s'affiche toujours, et une page bornée le dit", () => {
    // L'invariant 7 est une affaire d'écran autant que de requête : montrer vingt lignes
    // sans dire qu'il y en a trois cents, c'est l'écran qui ment alors que la requête
    // disait vrai.
    assert.equal(phraseDuCompte(reponse(3, 3, false)), "3 citations.");
    assert.equal(phraseDuCompte(reponse(1, 1, false)), "1 citation.");
    assert.equal(phraseDuCompte(reponse(300, 20, true)),
                 "300 citations — celles-ci vont de la 1re à la 20e.");
    assert.equal(phraseDuCompte(reponse(300, 20, true), 20),
                 "300 citations — celles-ci vont de la 21e à la 40e.");
    // Dernière page : plus de suite, mais on n'est pas au début non plus.
    assert.equal(phraseDuCompte(reponse(25, 5, false), 20),
                 "25 citations — celles-ci vont de la 21e à la 25e.");
  });

  test("un total sans lignes se dit, au lieu de faire croire à une base vide", () => {
    assert.equal(phraseDuCompte(reponse(0, 0, false)), "Aucune citation.");
    assert.equal(phraseDuCompte(reponse(5, 0, false), 99),
                 "5 citations — aucune au-delà de la 99e.");
  });

  test("la suite s'annonce là où elle commence", () => {
    // La ligne de commande, elle, proposait de repartir de là où elle venait de
    // commencer : la pagination tournait en rond. Ici c'est éprouvé.
    assert.equal(suivante(reponse(300, 20, true), 0), 20);
    assert.equal(suivante(reponse(300, 20, true), 20), 40);
    assert.equal(suivante(reponse(25, 5, false), 20), null);
  });
});

describe("ce que l'écran dit d'une citation", () => {
  test("la marge donne la source, l'adresse et la page", () => {
    assert.equal(
      margeDe({ source: "La République (1932)", adresse: "VII, 514", annonce: "p. 76", versions: 1 }),
      "La République (1932) · VII, 514 · p. 76");
    // Le locator arrive DÉJÀ annoncé par le noyau : recomposer « p. » ici ferait sortir
    // une position EPUB en fausse page.
    assert.match(margeDe({ source: null, adresse: null, annonce: "EPUB /6/14!/4", versions: 1 }),
                 /EPUB/);
    assert.match(margeDe({ source: null, adresse: null, annonce: null, versions: 1 }),
                 /source non identifiée/);
    // Deux versions répondent : le taire ferait croire qu'on a perdu l'autre langue.
    assert.match(margeDe({ source: "X", adresse: null, annonce: null, versions: 2 }),
                 /2 versions répondent/);
    assert.equal(margeDe({ source: "X", adresse: null, annonce: null, versions: 1 }), "X");
  });

  test("le presse-papier porte les deux formes à la fois", () => {
    const p = presseCitation({ html: "<p>…</p>", plat: "« … »" });
    // L'une sans l'autre ferait coller du balisage dans un éditeur de texte, ou perdre
    // les italiques dans Word. C'est la promesse de REN-1, et elle se tient ici.
    assert.equal(p["text/html"], "<p>…</p>");
    assert.equal(p["text/plain"], "« … »");
  });
});

describe("ce que l'écran dit de la base", () => {
  test("une clé périmée s'annonce à l'écran, et pas seulement en console", () => {
    assert.equal(alerteDIndex({ perimees: 0 }), null);
    const a = alerteDIndex({ perimees: 4 });
    assert.match(a!, /4 citation/);
    assert.match(a!, /incomplètes/);
    assert.match(a!, /npm run indexer/, "un avertissement sans manœuvre ne s'actionne pas");
    assert.equal(phraseDeLEtat({ concepts: 3, collections: 2 }), "3 tag(s), 2 collection(s)");
  });
});
