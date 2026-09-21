import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { dossierTemporaire, baseDEssai } from "../temporaire.ts";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  texteEntrant, EntreeIllisible, baseDemandee, serviceDeSynchro, MOT_DE_PASSAGE,
} from "../../noyau/modele/entree.ts";
import { mkdirSync, symlinkSync } from "node:fs";
import { ouvrir, migrer, BaseIllisible } from "../../noyau/modele/migrer.ts";
import { saisir, SystemeInconnu, LocusSansOrdre } from "../../noyau/modele/saisie.ts";
import { lire, SourceIntrouvable } from "../../noyau/modele/sauvegarde.ts";
import { tmpdir } from "node:os";

const dossier = dossierTemporaire("ibid-entree-");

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

  test("une cote de papyrus entre SANS clé de tri, et par la porte normale", (ctx) => {
    // La forme opaque est dans le schéma depuis la première migration — son CHECK exige
    // `sort_start IS NULL` — et la saisie encodait pourtant un intervalle dans tous les
    // cas. Un papyrus ne pouvait donc entrer par aucun bout : sans rangs, une
    // `RangeError` sur « un locus ordonnable a au moins une composante » ; avec des
    // rangs, la violation du CHECK en erreur SQL brute.
    //
    // Le jeu d'essai le posait en SQL à la main, ce qui est exactement pourquoi le
    // défaut a tenu : la fixture éprouvait un cas que la porte d'entrée refusait.
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    const { locus } = saisir(db, {
      texte: "Il ajouta au calendrier un jour intercalaire", langue: "fr",
      adresse: { systeme: "papyrus-inventory", libelle: "P.Oxy. 1234", debut: [] },
    });
    assert.ok(locus);
    const l = db.prepare("SELECT label, form, sort_start, sort_end FROM locus WHERE id = ?")
      .get(locus!) as Record<string, unknown>;
    assert.equal(l.label, "P.Oxy. 1234");
    assert.equal(l.form, "opaque");
    // NULL, et non une clé quelconque : une cote d'inventaire n'est pas un lieu du
    // texte, et lui en donner un ferait mentir « mes citations dans l'ordre ».
    assert.equal(l.sort_start, null);
    assert.equal(l.sort_end, null);
  });

  test("des rangs sur une cote sont refusés, et l'inverse aussi", (ctx) => {
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    // Une cote ne prend pas de rangs : ils lui donneraient un ordre qu'elle n'a pas.
    assert.throws(
      () => saisir(db, { texte: "x", langue: "fr",
                         adresse: { systeme: "papyrus-inventory", libelle: "P.Oxy. 1", debut: [1] } }),
      (e: unknown) => {
        assert.ok(e instanceof LocusSansOrdre, String(e));
        assert.match((e as Error).message, /ne prend pas de rangs/);
        return true;
      });
    // Et un lieu du texte les exige : sans eux, l'invariant 6 est perdu en silence.
    assert.throws(
      () => saisir(db, { texte: "x", langue: "fr",
                         adresse: { systeme: "stephanus", libelle: "Rép. 514a", debut: [] } }),
      (e: unknown) => {
        assert.ok(e instanceof LocusSansOrdre, String(e));
        assert.match((e as Error).message, /demande ses rangs/);
        assert.match((e as Error).message, /invariant 6/);
        return true;
      });
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 0,
                 "un refus n'écrit rien");
  });

  test("un dossier synchronisé se reconnaît par son nom, et depuis un sous-dossier", () => {
    // Le geste que quelqu'un fera, parce qu'il est évident : mettre la base dans Dropbox
    // pour la retrouver sur l'autre machine. Et c'est celui qui détruit — ces services
    // copient des fichiers entiers et ne connaissent pas le journal de SQLite.
    //
    // La base est rarement à la racine du dossier synchronisé : elle est dans un
    // sous-dossier de travail, d'où la remontée des parents.
    const d = dossierTemporaire("ibid-synchro-");
    for (const [dossier, attendu] of [
      ["Dropbox", "Dropbox"],
      ["Dropbox (Personnel)", "Dropbox"],
      ["OneDrive - Université", "OneDrive"],
      ["Google Drive", "Google Drive"],
      ["Mobile Documents", "iCloud"],
      ["Nextcloud", "un service de synchronisation"],
    ] as const) {
      const sous = join(d, dossier, "Thèse", "chapitre II");
      mkdirSync(sous, { recursive: true });
      assert.equal(serviceDeSynchro(join(sous, "ibid.db")), attendu,
                   `« ${dossier} » n'est pas reconnu`);
    }
  });

  test("une MARQUE vaut mieux qu'un nom, et un dossier ordinaire passe", () => {
    // Un nom peut être une coïncidence ; un `.stfolder` est une preuve. Syncthing ne
    // nomme pas ses dossiers, c'est l'utilisateur qui le fait — sans la marque, il
    // serait invisible.
    const d = dossierTemporaire("ibid-marque-");
    const travail = join(d, "mes citations", "chapitre II");
    mkdirSync(travail, { recursive: true });
    assert.equal(serviceDeSynchro(join(travail, "ibid.db")), null,
                 "un dossier ordinaire ne doit pas être refusé");

    mkdirSync(join(d, "mes citations", ".stfolder"), { recursive: true });
    assert.equal(serviceDeSynchro(join(travail, "ibid.db")), "Syncthing");

    // Et la base en mémoire n'est dans aucun dossier.
    assert.equal(serviceDeSynchro(":memory:"), null);
    assert.equal(serviceDeSynchro(""), null);
  });

  test("un lien symbolique vers un dossier synchronisé ne cache rien", () => {
    // Trou trouvé en passe adverse : `~/citations` qui pointe dans `~/Dropbox/Thèse`
    // passait sans être vu. `resolve` rend un chemin absolu, il ne traverse pas les
    // liens — seul `realpath` le fait. Et le montage est plausible : quelqu'un qui veut
    // un chemin court, ou qui croit sortir sa base du dossier en la liant depuis
    // ailleurs.
    const d = dossierTemporaire("ibid-lien-");
    const vrai = join(d, "Dropbox", "Thèse");
    mkdirSync(vrai, { recursive: true });
    const lien = join(d, "citations");
    symlinkSync(vrai, lien);

    assert.equal(serviceDeSynchro(join(lien, "ibid.db")), "Dropbox");
    // Y COMPRIS pour une base qui n'existe pas encore : c'est justement le cas où on la
    // crée au mauvais endroit. Le lien porte sur le DOSSIER, qui existe, lui.
    assert.equal(serviceDeSynchro(join(lien, "pas-encore-la.db")), "Dropbox");
    // Et un dossier qui n'existe pas du tout se juge tel qu'il est écrit.
    assert.equal(serviceDeSynchro(join(d, "nulle part", "ibid.db")), null);
  });

  test("le mot de passage existe, et il se lit dans l'aide qu'on donne", () => {
    // La reconnaissance est une HEURISTIQUE : un dossier peut s'appeler Dropbox sans
    // l'être. Refuser sans issue serait enfermer quelqu'un dehors de sa propre base.
    assert.match(MOT_DE_PASSAGE, /^--/);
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

describe("le changement de nom du projet ne fait pas disparaître une base", () => {
  // Le projet s'appelait Sitacion ; sa base par défaut s'appelait `sitacion.db`. Renommer
  // le défaut sans rien dire aurait produit la pire des pannes de cette famille : une
  // commande qui ouvre `ibid.db`, ne le trouve pas, le CRÉE vide, et répond « aucune
  // citation ne correspond » sur une base de dix ans qui dort juste à côté. Pas d'erreur,
  // pas de perte — seulement un outil qui a l'air de mentir.
  const dans = (f: () => void, ou: string) => {
    const avant = process.cwd();
    process.chdir(ou);
    try { f(); } finally { process.chdir(avant); }
  };

  test("l'ancienne base seule : la commande refuse et nomme la manœuvre", (ctx) => {
    void ctx;
    const d = dossierTemporaire("ibid-renom-");
    writeFileSync(join(d, "sitacion.db"), "");
    const dits: string[] = [];
    const vraiErreur = console.error, vraiSortie = process.exit;
    console.error = (m: unknown) => { dits.push(String(m)); };
    (process as { exit: unknown }).exit = ((c: number) => { throw new Error(`sortie ${c}`); });
    try {
      dans(() => assert.throws(() => baseDemandee(undefined), /sortie 2/), d);
    } finally { console.error = vraiErreur; (process as { exit: unknown }).exit = vraiSortie; }
    // LA MANŒUVRE DANS LA LANGUE DU SYSTÈME, et cet essai portait lui-même le défaut
    // qu'il gardait : il exigeait `mv` sur les trois plateformes. `mv` n'existe pas sous
    // `cmd`, et c'est exactement là que le cas s'est produit — sur une vraie machine,
    // avec une vraie base de huit citations. Un message qui nomme une commande
    // introuvable laisse son lecteur plus seul qu'un message muet, et un essai qui
    // l'exige empêche de le réparer.
    assert.match(dits.join("\n"), process.platform === "win32"
      ? /ren sitacion\.db ibid\.db/ : /mv sitacion\.db ibid\.db/);
    assert.match(dits.join("\n"), /--base sitacion\.db/);
  });

  test("la nouvelle base présente : rien à dire", (ctx) => {
    void ctx;
    const d = dossierTemporaire("ibid-renom2-");
    writeFileSync(join(d, "sitacion.db"), "");
    writeFileSync(join(d, "ibid.db"), "");
    dans(() => assert.equal(baseDemandee(undefined), "ibid.db"), d);
  });

  test("ni l'une ni l'autre : on ouvre la neuve, comme avant", (ctx) => {
    void ctx;
    const d = dossierTemporaire("ibid-renom3-");
    dans(() => assert.equal(baseDemandee(undefined), "ibid.db"), d);
  });

  test("une base nommée passe toujours, c'est le défaut seul qui garde", (ctx) => {
    void ctx;
    const d = dossierTemporaire("ibid-renom4-");
    writeFileSync(join(d, "sitacion.db"), "");
    dans(() => assert.equal(baseDemandee("sitacion.db"), "sitacion.db"), d);
    dans(() => assert.equal(baseDemandee("ailleurs.db"), "ailleurs.db"), d);
  });
});
