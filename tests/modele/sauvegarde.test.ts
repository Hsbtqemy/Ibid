import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { charger } from "../../noyau/modele/jeu-essai.ts";
import {
  sauvegarder, restaurer, ecrire, lire, TABLES, FORMAT,
  BaseNonVide, FormatInconnu, MigrationsManquantes, CibleEstUneBase, SourceEstUneBase,
} from "../../noyau/modele/sauvegarde.ts";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("sauvegarder et restaurer", () => {
  test("le jeu d'essai entier fait l'aller-retour à l'identique", async (ctx) => {
    const source = neuve(ctx);
    charger(source);
    // Ce que le jeu d'essai ne porte pas, et qui est le plus récent : une notice
    // Zotero avec sa forme CSL, et une annotation écartée. Une sauvegarde qui perdrait
    // l'une ou l'autre serait pire qu'absente — le CSL se redemande à Zotero, mais la
    // décision d'écarter n'existe nulle part ailleurs.
    const { rapatrier } = await import("../../noyau/zotero/cache.ts");
    const { ecarter } = await import("../../noyau/zotero/ecarter.ts");
    rapatrier(source, "2979700", "local", {
      key: "ZHZ33PLC", version: 30,
      data: { key: "ZHZ33PLC", itemType: "journalArticle", title: "Le sexe, le désir, le texte" },
      csljson: JSON.stringify([{ id: "urn:x", type: "article-journal", title: "Le sexe, le désir, le texte" }]),
    });
    ecarter(source, "2979700", "A1", "surlignage d'un titre courant");
    // Et un thésaurus, dont l'oubli ne se verrait qu'à la restauration.
    const { creer, promouvoir, affecter } = await import("../../noyau/modele/concepts.ts");
    const parent = promouvoir(source, creer(source, "rhétorique").id);
    const enfant = promouvoir(source, creer(source, "métaphore").id, parent.id);
    affecter(source, source.prepare("SELECT id FROM passage LIMIT 1").get()!.id as string,
             enfant.id);
    saisir(source, {
      texte: "une citation saisie à la main", langue: "fr", locator: "76",
      typeLocator: "page", adresse: { systeme: "book-line", libelle: "VII, 514", debut: [7, 514] },
    });

    const s = sauvegarder(source);
    const cible = neuve(ctx);
    restaurer(cible, s);

    // Table par table, ligne par ligne : une sauvegarde qui perd une table sans le
    // dire est pire que pas de sauvegarde du tout.
    for (const t of TABLES) {
      const a = source.prepare(`SELECT * FROM ${t}`).all();
      const b = cible.prepare(`SELECT * FROM ${t}`).all();
      assert.deepEqual(b, a, t);
    }
    // Et ce qui compte vraiment : la citation se retrouve par ses mots, donc sa clé de
    // repli a voyagé avec elle.
    assert.equal(retrouver(cible, "saisie à la main").length, 1);
    // La forme CSL est là, prête pour le moteur, sans avoir à redemander Zotero.
    const { csl } = await import("../../noyau/zotero/cache.ts");
    assert.equal(csl(cible, "2979700", "ZHZ33PLC")!.type, "article-journal");
    // Et la décision d'écarter, qui n'existe nulle part ailleurs.
    const { listerEcartees } = await import("../../noyau/zotero/ecarter.ts");
    assert.deepEqual(listerEcartees(cible).map((e) => [e.origin_key, e.raison]),
                     [["A1", "surlignage d'un titre courant"]]);
    // Le thésaurus et ses affectations aussi — la hiérarchie comprise.
    const { passages, ancetres } = await import("../../noyau/modele/concepts.ts");
    assert.equal(passages(cible, parent.id).length, 1, "l'héritage a voyagé");
    assert.deepEqual(ancetres(cible, enfant.id), [parent.id]);
  });

  test("elle refuse une base qui contient déjà quelque chose", (ctx) => {
    const source = neuve(ctx);
    saisir(source, { texte: "la première", langue: "fr" });
    const s = sauvegarder(source);

    const cible = neuve(ctx);
    saisir(cible, { texte: "un travail déjà commencé ici", langue: "fr" });
    assert.throws(() => restaurer(cible, s), BaseNonVide);
    // Rien n'a été touché : le refus est total, pas partiel.
    assert.equal(retrouver(cible, "déjà commencé").length, 1);
    assert.equal(retrouver(cible, "la première").length, 0);
  });

  test("elle refuse un format qu'elle ne sait pas lire", (ctx) => {
    const db = neuve(ctx);
    assert.throws(() => restaurer(db, { ...sauvegarder(db), format: FORMAT + 1 }), FormatInconnu);
  });

  test("elle refuse une sauvegarde venue d'une base plus récente", (ctx) => {
    const db = neuve(ctx);
    const s = sauvegarder(db);
    // Écrire des lignes dans des colonnes qui n'existent pas encore ici échouerait à
    // mi-chemin ; mieux vaut le dire avant d'ouvrir la transaction.
    assert.throws(() => restaurer(db, { ...s, migrations: [...s.migrations, "099-a-venir"] }),
                  MigrationsManquantes);
  });

  test("les systèmes de locus ne sont pas sauvegardés", (ctx) => {
    const db = neuve(ctx);
    // Ils viennent de la migration et sont identiques partout. Les relire entrerait en
    // conflit avec ce que la migration a déjà posé.
    assert.ok(!(TABLES as readonly string[]).includes("locus_system"));
    const s = sauvegarder(db);
    assert.equal(s.tables.locus_system, undefined);
    // Et la restauration les trouve quand même, puisque la migration les a posés.
    const cible = neuve(ctx);
    restaurer(cible, s);
    assert.ok((cible.prepare("SELECT count(*) n FROM locus_system").get() as { n: number }).n > 0);
  });

  test("aucune table du schéma n'échappe à la liste sans l'avoir décidé", (ctx) => {
    const db = neuve(ctx);
    // La liste est écrite à la main, et c'est voulu. Mais « ajouter une table est un
    // geste, l'inscrire ici en est la seconde moitié » ne tenait que par la mémoire de
    // qui écrit la migration : une table oubliée ne se refusait pas, elle se taisait,
    // et la sauvegarde perdait ses lignes sans rien en dire. C'est ce test qui rend la
    // phrase vraie — il échoue le jour où l'on ajoute une table sans trancher son sort.
    const exclues = new Set([
      "locus_system", // contenu de migration, posé à l'identique sur toute base
      "schema_migration", // le registre des migrations, rejoué par `migrer`
    ]);
    const reelles = db.prepare(`
      SELECT name FROM sqlite_master
       WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
      .all().map((l) => String((l as { name: unknown }).name))
      .filter((n) => !exclues.has(n));
    const inscrites = new Set<string>(TABLES);
    assert.deepEqual(reelles.filter((n) => !inscrites.has(n)), [],
                     "des tables du schéma ne sont ni sauvegardées ni exclues");
    // Et l'inverse : une table inscrite qui n'existe plus ferait échouer la lecture
    // au moment le plus coûteux, c'est-à-dire pendant une restauration.
    assert.deepEqual([...inscrites].filter((n) => !reelles.includes(n)), []);
  });

  test("le fichier est du JSON lisible, sans binaire ni encodage maison", (ctx) => {
    const db = neuve(ctx);
    saisir(db, { texte: "Il nous semble qu’elle révèle aussi", langue: "fr" });
    const texte = JSON.stringify(sauvegarder(db), null, 1);
    // L'apostrophe typographique traverse telle quelle : c'est la promesse du format,
    // qu'un éditeur de texte ouvre et qu'un script quelconque relit.
    assert.ok(texte.includes("Il nous semble qu’elle révèle aussi"));
    assert.deepEqual(JSON.parse(texte).tables.text_version.length, 1);
  });
});

describe("le fichier, c'est-à-dire la seule partie qui peut détruire quelque chose", () => {
  // Le ménage se fait à la sortie du processus, par `dossierTemporaire`, et non dans un
  // `after` : sous Windows un fichier ouvert ne se supprime pas, et un ménage qui passe
  // avant la fermeture d'une base ferait échouer le fichier d'essai entier sans qu'aucune
  // case ne soit rouge.
  const dossier = () => dossierTemporaire("sitacion-sauvegarde-");
  // Une vraie base sur le disque : c'est sa SIGNATURE qu'on veut voir refuser, pas une
  // extension de fichier.
  const base = (d: string, nom = "sitacion.db") => {
    const chemin = join(d, nom);
    const db = ouvrir(chemin);
    migrer(db);
    saisir(db, { texte: "le travail de saisie de plusieurs mois", langue: "fr" });
    db.close();
    return chemin;
  };

  test("écrire la sauvegarde sur la base qu'on lit est refusé", (ctx) => {
    const d = dossier();
    const chemin = base(d);
    const avant = readFileSync(chemin);
    const db = ouvrir(chemin);
    ctx.after(() => db.close());

    // `--base sitacion.db --vers sitacion.db` remplaçait la base par sa propre
    // sauvegarde : le fichier cessait d'être une base. Ce qui l'écrasait était une
    // sauvegarde complète, donc rien n'était perdu — mais c'est un hasard, pas une
    // garantie, et un module dont la raison d'être est le jour où la base a disparu ne
    // peut pas être ce qui la fait disparaître.
    assert.throws(() => ecrire(chemin, sauvegarder(db), chemin), CibleEstUneBase);
    assert.deepEqual(readFileSync(chemin), avant, "la base n'a pas été touchée");
  });

  test("écrire sur une AUTRE base est refusé aussi", (ctx) => {
    const d = dossier();
    const lue = base(d), autre = base(d, "un-autre-travail.db");
    const avant = readFileSync(autre);
    const db = ouvrir(lue);
    ctx.after(() => db.close());

    // La garde porte sur la signature du fichier, pas sur son nom : la base d'à côté
    // n'est pas moins précieuse que celle qu'on sauvegarde, et l'extension ne prouve
    // rien — l'utilisateur nomme ses fichiers comme il veut.
    assert.throws(() => ecrire(autre, sauvegarder(db), lue), CibleEstUneBase);
    assert.deepEqual(readFileSync(autre), avant);
  });

  test("relire une base au lieu d'une sauvegarde se dit en une phrase", () => {
    const d = dossier();
    const chemin = base(d);
    // Sans cette garde, l'erreur était une analyse JSON qui échoue sur un octet
    // quelconque : elle n'apprend rien à qui s'est trompé de fichier.
    assert.throws(() => lire(chemin), SourceEstUneBase);
  });

  test("une écriture qui échoue laisse la sauvegarde précédente entière", (ctx) => {
    const d = dossier();
    const db = ouvrir(join(d, "b.db"));
    migrer(db);
    saisir(db, { texte: "ce qu'on avait sauvegardé hier", langue: "fr" });
    ctx.after(() => db.close());

    const cible = join(d, "sauvegarde.json");
    ecrire(cible, sauvegarder(db));
    const hier = readFileSync(cible, "utf8");
    assert.ok(hier.includes("ce qu'on avait sauvegardé hier"));

    // On fait échouer l'écriture du provisoire en occupant sa place par un dossier.
    // C'est un disque plein ou une machine éteinte en moins spectaculaire : l'écriture
    // s'interrompt après avoir commencé.
    mkdirSync(`${cible}.part`);
    saisir(db, { texte: "le travail d'aujourd'hui", langue: "fr" });
    assert.throws(() => ecrire(cible, sauvegarder(db)));
    // L'écriture directe remplaçait l'ancienne sauvegarde avant d'avoir produit la
    // nouvelle : il ne restait ni l'une ni l'autre. Le renommage la fait tenir jusqu'à
    // la dernière seconde.
    assert.equal(readFileSync(cible, "utf8"), hier);
  });

  test("l'aller-retour passe par le disque, et ne laisse rien derrière lui", (ctx) => {
    const d = dossier();
    const db = ouvrir(join(d, "b.db"));
    migrer(db);
    charger(db);
    ctx.after(() => db.close());

    const cible = join(d, "sauvegarde.json");
    ecrire(cible, sauvegarder(db));
    assert.deepEqual(readdirSync(d).filter((f) => f.endsWith(".part")), [],
                     "le fichier provisoire ne survit pas à son renommage");

    const rendue = ouvrir(join(d, "rendue.db"));
    migrer(rendue);
    ctx.after(() => rendue.close());
    restaurer(rendue, lire(cible));
    for (const t of TABLES)
      assert.deepEqual(rendue.prepare(`SELECT * FROM ${t}`).all(),
                       db.prepare(`SELECT * FROM ${t}`).all(), t);
  });
});
