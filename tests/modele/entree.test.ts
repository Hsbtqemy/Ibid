import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { dossierTemporaire, baseDEssai } from "../temporaire.ts";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { texteEntrant, EntreeIllisible } from "../../noyau/modele/entree.ts";
import { ouvrir, migrer, BaseIllisible } from "../../noyau/modele/migrer.ts";
import { saisir, SystemeInconnu } from "../../noyau/modele/saisie.ts";
import { lire, SourceIntrouvable } from "../../noyau/modele/sauvegarde.ts";
import { tmpdir } from "node:os";

const dossier = dossierTemporaire("sitacion-entree-");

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

describe("ce qu'une commande fait d'une option fautive", () => {
  // Un balayage des seize commandes avec un argument hostile a rendu six piles d'appels
  // à l'écran. La leçon était déjà écrite en tête de ce module — « un outil qui jette
  // ses entrailles n'apprend rien à qui s'en sert » — et elle ne valait que pour le
  // fichier d'entrée. Voici les autres.

  test("une base qui ne s'ouvre pas dit son chemin et la raison", () => {
    // `node:sqlite` rend « unable to open database file » et rien d'autre : ni le
    // chemin, ni la cause. Or seize commandes prennent `--base`.
    assert.throws(() => ouvrir(tmpdir()), (e: unknown) => {
      assert.ok(e instanceof BaseIllisible);
      assert.match((e as Error).message, new RegExp(tmpdir().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match((e as Error).message, /dossier au lieu d'un fichier/);
      return true;
    });
  });

  test("une page vide n'est pas une page", (ctx) => {
    // `--page ""` rendait la chaîne vide, qui n'est pas `undefined` : la version partait
    // avec un locator vide et un type absent, et la base refusait la ligne sur un CHECK.
    // Une erreur SQL brute pour une option qu'on a laissée vide.
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    const { version } = saisir(db, { texte: "une citation", langue: "fr", locator: undefined });
    assert.equal(
      (db.prepare("SELECT locator FROM text_version WHERE id = ?").get(version) as { locator: unknown }).locator,
      null);
  });

  test("un système de locus inconnu nomme ceux qui existent", (ctx) => {
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    assert.throws(
      () => saisir(db, { texte: "x", langue: "fr",
                         adresse: { systeme: "zzz", libelle: "x", debut: [1] } }),
      (e: unknown) => {
        assert.ok(e instanceof SystemeInconnu);
        // Un refus qui laisse chercher la bonne valeur se paie en allers-retours.
        assert.match((e as Error).message, /stephanus/);
        return true;
      });
  });

  test("une sauvegarde absente se dit, au lieu de rendre la pile de node:fs", () => {
    assert.throws(() => lire(join(tmpdir(), "nexiste-pas-du-tout.json")),
                  (e: unknown) => {
                    assert.ok(e instanceof SourceIntrouvable);
                    assert.match((e as Error).message, /aucune sauvegarde/);
                    return true;
                  });
  });
});
