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

describe("les titres des cadres", () => {
  test("aucun n'est posé sur la bordure : un cadre se titre à l'intérieur", () => {
    // Une `legend` se dessine à cheval sur la bordure de son `fieldset`. Le groupe se dit
    // au lecteur d'écran par `role="group"` et le titre qui le nomme.
    const public_ = join(import.meta.dirname, "..", "..", "coques", "web", "public");
    for (const f of readdirSync(public_).filter((x) => x.endsWith(".html")))
      assert.doesNotMatch(readFileSync(join(public_, f), "utf8"), /<fieldset class="[^"]*\bcadre\b/, f);
  });
});

describe("la barre du bas", () => {
  test("chaque icône garde son nom écrit : seule, elle ne se devinerait pas", () => {
    const js = readFileSync(join(import.meta.dirname, "..", "..", "coques", "web", "public", "bandeau.js"), "utf8");
    assert.match(js, /a\.append\(icone\(nom\)\);\s*if \(libelle\) a\.append\(element\("span", \{ class: "libelle"/);
    assert.doesNotMatch(STYLE, /\.onglets[^{}]*\.libelle[^{}]*\{[^}]*display:\s*none/);
  });
});

describe("les écrans étroits", () => {
  test("rien ne cache la barre latérale de la Bibliothèque une fois ouverte", () => {
    // Travaux et la Bibliothèque ont la même barre, `#laterale`. Une règle de Travaux qui la
    // visait par son identifiant l'emportait sur `.ouverte` : sous 1100 px, plus de dossiers,
    // et un bouton « Dossiers » qui ne faisait rien.
    const caches = [...STYLE.matchAll(/^\s*([^{}\n]*\.laterale[^{}\n]*)\{\s*display:\s*none/gm)].map((m) => m[1]!.trim());
    assert.ok(caches.length >= 2, "la feuille a changé : relire cet essai");
    for (const c of caches.filter((x) => !x.includes("summary")))
      assert.ok(c === ".coque > .laterale:not(.ouverte)" || c.includes(".travaux"), `« ${c} » cacherait aussi la Bibliothèque`);
  });
});

describe("ce que l'audit d'accessibilité a fait tenir", () => {
  const PUBLIC = join(import.meta.dirname, "..", "..", "coques", "web", "public");

  /** Les variables de couleur d'un bloc, par leur nom. */
  const bloc = (selecteur: string) => {
    const debut = STYLE.indexOf(`${selecteur} {`);
    assert.ok(debut >= 0, selecteur);
    const texte = STYLE.slice(debut, STYLE.indexOf("}", debut) + 1);
    return { texte, couleurs: new Map([...texte.matchAll(/(--[\w-]+):\s*(#[0-9A-Fa-f]{6}|rgb\([^)]*\))/g)].map((m) => [m[1]!, m[2]!])) };
  };
  const clair = bloc("\nbody.coque");
  const sombre = bloc(':root[data-theme="sombre"] body.coque');

  test("une couleur s'écrit une fois, dans le bloc des variables", () => {
    const hors = STYLE.replace(clair.texte, "").replace(sombre.texte, "");
    assert.deepEqual(hors.match(/#[0-9a-fA-F]{3,8}\b(?=[^{}]*[;}])/g) ?? [], []);
  });

  test("le sombre redonne une valeur à chaque couleur du clair", () => {
    // Une variable oubliée garderait sa valeur claire : un texte noir sur fond noir.
    assert.deepEqual([...sombre.couleurs.keys()].sort(), [...clair.couleurs.keys()].sort());
  });

  test("les textes se lisent dans les deux modes : 4,5 pour 1 au moins", () => {
    const luminance = (hex: string) => {
      const [r, v, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * v + 0.0722 * b;
    };
    const paires = [
      ...["--texte-1", "--texte-2", "--texte-3"].flatMap((t) =>
        ["--fond", "--surface", "--lateral", "--teinte"].map((f) => [t, f])),
      ["--texte-1", "--surligne"],
      ["--lieu", "--surface"], ["--lieu", "--survol"], ["--lieu", "--choisi"], ["--lieu", "--selection"],
      ["--encre", "--surface"], ["--encre", "--fond"], ["--encre", "--choisi"], ["--sur-encre", "--encre"],
      ["--ambre", "--ambre-fond"], ["--erreur", "--surface"],
      ["--retrait", "--retrait-fond"], ["--ajout", "--ajout-fond"],
    ] as [string, string][];
    for (const [nom, { couleurs }] of [["clair", clair], ["sombre", sombre]] as const)
      for (const [texte, fond] of paires) {
        const [a, b] = [luminance(couleurs.get(texte)!), luminance(couleurs.get(fond)!)];
        const c = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        assert.ok(c >= 4.5, `${nom} : ${texte} sur ${fond} fait ${c.toFixed(2)}`);
      }
  });

  test("chaque écran décide du mode avant de charger la feuille", () => {
    for (const f of readdirSync(PUBLIC).filter((x) => x.endsWith(".html"))) {
      const page = readFileSync(join(PUBLIC, f), "utf8");
      const script = page.indexOf('<script src="/apparence.js"></script>');
      assert.ok(script > 0 && script < page.indexOf("/style.css"), f);
    }
  });

  test("chaque écran a un titre de premier rang", () => {
    for (const f of readdirSync(PUBLIC).filter((x) => x.endsWith(".html")))
      assert.match(readFileSync(join(PUBLIC, f), "utf8"), /<h1\b/, f);
  });

  test("la liste à lire n'a ni en-têtes ni colonnes de côté, et le téléphone y est toujours", () => {
    assert.match(STYLE, /\.en-liste \.table thead, \.en-liste \.table td \{ display: none; \}/);
    assert.match(STYLE, /\.en-liste \.table tbody td\.col-texte \{ display: block;/);
    assert.match(readFileSync(join(PUBLIC, "app.js"), "utf8"), /const enListe = \(\) => telephone\.matches \|\|/);
  });

  test("la Bibliothèque passe l'état du service jusqu'au menu de copie", () => {
    // `poserLesFacettes` rend l'état, `poserLesStyles` le lit. Un maillon ajouté entre les
    // deux sans le rendre laissait le menu sans profil ni style, à chaque chargement.
    const source = readFileSync(join(PUBLIC, "app.js"), "utf8");
    const maillon = /const facettes = poserLesFacettes\(\)(?:\.then\(\((\w+)\) => \{([\s\S]*?)\n\}\))?;/.exec(source);
    assert.ok(maillon, "`facettes` ne se lit plus : reprendre cet essai avec le code");
    if (maillon[2] !== undefined) {
      assert.match(maillon[2], new RegExp(`\\n  return ${maillon[1]};$`));
      assert.doesNotMatch(maillon[2], /return;/);
    }
    assert.match(source, /facettes\.then\(poserLesStyles\)/);
  });

  test("au téléphone, un champ se lit à 16 px : en dessous, Safari agrandit la page", () => {
    assert.match(STYLE, /\.coque textarea \{ font-size: 16px; \}/);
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
