import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { texteEntrant, EntreeIllisible } from "../../noyau/modele/entree.ts";

const dossier = mkdtempSync(join(tmpdir(), "sitacion-entree-"));
process.on("exit", () => rmSync(dossier, { recursive: true, force: true }));

/** Un lecteur d'arguments minimal, à la façon des commandes. */
const donne = (valeurs: Record<string, string>) => (n: string) => valeurs[n];

describe("d'où vient le texte d'une commande", () => {
  test("--texte l'emporte, et les bords sont rognés", () => {
    assert.equal(texteEntrant(donne({ texte: "  une phrase  " }), true), "une phrase");
  });

  test("--fichier se lit, accents et apostrophes compris", () => {
    const f = join(dossier, "citation.txt");
    // Ce qui doit survivre au trajet : l'apostrophe typographique de la source. Une
    // apostrophe droite à la place serait déjà une infidélité au texte.
    writeFileSync(f, "Il nous semble qu’elle révèle aussi.\n", "utf8");
    assert.equal(texteEntrant(donne({ fichier: f }), true), "Il nous semble qu’elle révèle aussi.");
  });

  test("un fichier absent se dit en une ligne, sans pile d'appels", () => {
    const f = join(dossier, "jamais-ecrit.txt");
    assert.throws(() => texteEntrant(donne({ fichier: f }), true), (e: unknown) => {
      assert.ok(e instanceof EntreeIllisible);
      assert.match((e as Error).message, /^fichier introuvable : /);
      // Le chemin demandé doit figurer dans la plainte : sans lui, on ne sait pas
      // où l'outil a cherché.
      assert.ok((e as Error).message.includes(f));
      return true;
    });
  });

  test("sans rien, sur une console, on dit ce qui manque plutôt que d'attendre", () => {
    // Sous `cmd`, lire l'entrée standard sans redirection laisse la commande
    // suspendue et muette : c'est le pire des trois comportements possibles.
    assert.throws(() => texteEntrant(donne({}), true), (e: unknown) => {
      assert.ok(e instanceof EntreeIllisible);
      assert.match((e as Error).message, /--texte/);
      return true;
    });
  });
});
