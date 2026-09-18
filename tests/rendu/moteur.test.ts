import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ATTRIBUTION, moteurCsl } from "../../noyau/rendu/moteur.ts";

describe("le moteur CSL", () => {
  test("il se charge depuis un module CommonJS, sans chaîne d'outillage", async () => {
    // `citeproc` est en CommonJS, ce dépôt est en ESM et sans compilation : c'est
    // exactement le genre d'interop qui se découvre à l'exécution, et six mois trop
    // tard si rien ne l'éprouve.
    const CSL = await moteurCsl();
    assert.equal(typeof CSL.Engine, "function");
    assert.match(String(CSL.PROCESSOR_VERSION), /^\d+\.\d+/);
  });

  test("la mention d'attribution que CPAL exige est présente et nommée", () => {
    // Ce n'est pas de la politesse : la licence l'impose, et une mention qui vit
    // seulement dans un commentaire ne s'affiche jamais.
    assert.match(ATTRIBUTION, /citeproc-js/);
    assert.match(ATTRIBUTION, /Frank Bennett/);
    assert.match(ATTRIBUTION, /CPAL/);
  });

  test("elle s'affiche vraiment, dans l'aide de la commande qui rend", async () => {
    // Le test porte sur ce qui atteint l'utilisateur. Une constante exportée que
    // personne n'imprime satisfait la lettre et manque l'objet.
    const { execFileSync } = await import("node:child_process");
    // `fileURLToPath` et non `.pathname` : sous Windows, `.pathname` rend
    // « /C:/Users/… », que Node prend ensuite pour un chemin relatif et résout en
    // « C:\C:\Users\… ». La conversion d'une URL de fichier en chemin n'est pas une
    // découpe de chaîne, et c'est exactement le genre de raccourci qui marche sur la
    // machine où on l'écrit.
    const { fileURLToPath } = await import("node:url");
    const aide = (() => {
      try {
        execFileSync(process.execPath,
          ["--experimental-sqlite", "--disable-warning=ExperimentalWarning",
           fileURLToPath(new URL("../../noyau/rendu/rendre.ts", import.meta.url))],
          { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
        return "";
      } catch (e) {
        // La commande sort en code 2 sans requête : c'est son usage qui nous intéresse.
        return String((e as { stderr?: string }).stderr ?? "");
      }
    })();
    assert.match(aide, /citeproc-js/);
  });

  test("l'obligation est écrite quelque part qu'on relit", () => {
    // Une dépendance ajoutée sans noter ce qu'elle engage est une obligation qu'on
    // découvre au moment de publier.
    const tiers = readFileSync(new URL("../../TIERS.md", import.meta.url), "utf8");
    assert.match(tiers, /citeproc/);
    assert.match(tiers, /CPAL-1\.0/);
  });
});
