// IHM-1 — ce que la feuille de style n'a pas le droit de faire.
//
// « Aucune mise en forme typographique n'est refaite en CSS : le rendu vient du noyau. »
// La case était vraie le jour où on l'a écrite, et rien ne la tenait — or c'est une règle
// qui se perd d'une ligne : une seule déclaration `content: "« "` suffirait à poser des
// guillemets que le profil typographique a déjà posés, ou refusés.
//
// L'enjeu n'est pas l'apparence, c'est la FIDÉLITÉ. Le noyau applique un profil, décide
// des insécables, du seuil de bloc, des isolants bidi ; une seconde mise en forme dans le
// navigateur produirait un texte que personne n'a voulu, et que le presse-papier ne
// rendrait pas. Le même texte doit sortir pareil à l'écran, dans Word et au terminal.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const STYLE = readFileSync(
  join(import.meta.dirname, "..", "..", "coques", "web", "public", "style.css"), "utf8");

describe("la feuille de style", () => {
  test("elle ne pose aucune typographie que le noyau a déjà décidée", () => {
    // `content:` est le plus dangereux : c'est par lui qu'on ajoute des guillemets, une
    // puce, un tiret cadratin — de la typographie que le profil du noyau tient.
    for (const [propriete, motif, pourquoi] of [
      ["content", /content\s*:/, "poserait des signes que le profil décide"],
      ["quotes", /\bquotes\s*:/, "imposerait des guillemets par-dessus ceux du profil"],
      ["text-transform", /text-transform\s*:/, "changerait la casse d'un texte fidèle"],
      ["font-variant", /font-variant\s*:/, "poserait des petites capitales que le style CSL décide"],
      ["letter-spacing", /letter-spacing\s*:/, "changerait l'espacement d'un texte fidèle"],
      ["direction", /\bdirection\s*:/, "le sens vient du noyau, par l'attribut `dir`"],
    ] as const)
      assert.ok(!motif.test(STYLE), `« ${propriete} » est dans la feuille : elle ${pourquoi}`);
  });

  test("elle PRÉSERVE en revanche ce que le noyau a produit", () => {
    // L'autre moitié de la règle, et elle ne va pas de soi : ne rien refaire ne suffit
    // pas, il faut aussi ne rien défaire. Sans `pre-wrap`, une citation en vers perd ses
    // retours à la ligne — que REN-1 a tranchés et rendus exprès, « une citation en vers
    // reste en vers ». Le navigateur, lui, écrase les blancs par défaut.
    assert.match(STYLE, /\.citation[^{]*\{[^}]*white-space:\s*pre-wrap/);
  });
});

describe("les fichiers de l'écran", () => {
  test("ils se parsent tous, sans qu'il faille un navigateur pour l'apprendre", () => {
    // `vue.js` est le seul que les essais importent — les autres touchent au DOM et ne
    // s'importent pas ici. Une virgule de trop dans `app.js` ne se voyait donc qu'en
    // ouvrant la page, et le geste qu'on venait d'écrire mourait sans un mot dans la
    // console d'un navigateur.
    //
    // Ce n'est pas un essai de comportement : c'est le minimum qu'un fichier doive tenir
    // pour que les autres essais aient un sens.
    const ecran = join(import.meta.dirname, "..", "..", "coques", "web", "public");
    const fichiers = readdirSync(ecran).filter((f) => f.endsWith(".js"));
    assert.ok(fichiers.length >= 5, `${fichiers.length} fichier(s) : le dossier a changé`);
    for (const f of fichiers)
      assert.doesNotThrow(
        () => execFileSync(process.execPath, ["--check", join(ecran, f)], { stdio: "pipe" }),
        `${f} ne se parse pas`);
  });
});
