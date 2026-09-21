import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { dossierTemporaire, baseDEssai } from "../temporaire.ts";
import { join } from "node:path";
import { migrer, ouvrir } from "../../noyau/modele/migrer.ts";
import { charger, CAS, BaseHabitee, type Charge } from "../../noyau/modele/jeu-essai.ts";
import { ulid } from "../../noyau/modele/id.ts";
import { annoncerLocator } from "../../noyau/rendu/formes.ts";
import { estDroiteAGauche } from "../../noyau/rendu/typographie.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { cleDeTri, encoderIntervalle } from "../../noyau/modele/locus.ts";
import { premier, a } from "../seul.ts";

const dossier = dossierTemporaire("ibid-jeu-");

let db: ReturnType<typeof ouvrir>;
let jeu: Charge;
before(() => {
  db = baseDEssai(join(dossier, "jeu.db"));
  migrer(db);
  jeu = charger(db);
});
// Windows ne supprime pas un fichier ouvert : sans cette fermeture, le ménage de
// fin de processus échouait et la suite entière passait pour en échec.
after(() => db.close());

describe("le jeu d'essai", () => {
  test("se charge sans intervention sur une base fraîchement migrée", () => {
    assert.deepEqual(Object.keys(jeu), CAS.map((c) => c.cle));
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, CAS.length);
  });

  test("tout ce qu'il pose est retrouvable SANS passer par l'indexeur", () => {
    // La propriété que le passage par les portes apporte, et qui était fausse : le jeu
    // écrivait `text_version` en SQL direct, donc sans clé de pliage. Six cas chargés,
    // dix versions, et aucune ne se retrouvait tant qu'on n'avait pas lancé `indexer` —
    // alors qu'une citation entrée par la commande est trouvable aussitôt. La donnée de
    // référence du dépôt n'était donc pas dans l'état que le produit produit.
    const sansCle = db.prepare(`
      SELECT count(*) n FROM text_version v
       WHERE NOT EXISTS (SELECT 1 FROM text_version_fold f WHERE f.version_id = v.id)`)
      .get()!.n;
    assert.equal(sansCle, 0);
  });

  test("une seule provenance n'est pas « manual », et c'est celle qu'aucune porte n'écrit", () => {
    // Le reste passe par `saisir` et `versionner`, qui écrivent « manual » en dur — et
    // c'est juste : laisser une porte de saisie à la main déclarer qu'un texte vient
    // d'une annotation Zotero, ce serait offrir de forger une provenance. Le jeu écrit
    // ce champ-là lui-même, et c'est ce qu'une fixture a le droit de faire : poser un
    // état que le produit ne doit PAS savoir produire.
    const autres = db.prepare(
      "SELECT origin, count(*) n FROM text_version GROUP BY origin ORDER BY origin")
      .all() as Array<{ origin: string; n: number }>;
    assert.deepEqual(autres.map((l) => [l.origin, Number(l.n)]),
                     [["manual", 9], ["zotero_annotation", 1]]);
  });

  test("les formes de locus viennent du SYSTÈME, et non de ce que le jeu déclare", () => {
    // Le jeu portait un champ `form` à côté du système : une donnée dite deux fois finit
    // par se contredire, et celle-ci pouvait poser une cote de papyrus en « canonical »
    // sans que rien ne le voie. La porte la dérive de `locus_system`, et le champ a
    // disparu.
    const contredits = db.prepare(`
      SELECT count(*) n FROM locus l JOIN locus_system s ON s.id = l.system_id
       WHERE l.form <> s.form`).get()!.n;
    assert.equal(contredits, 0);
  });

  test("une base qui porte du vrai travail refuse le jeu d'essai", () => {
    // Le cas qui comptait, et que le refus accidentel ne couvrait pas : une base réelle
    // n'a aucune clé en commun avec le jeu, donc rien ne butait. Les six cas s'y
    // ajoutaient sans un mot, mêlés au reste et impossibles à retrouver — rien ne garde
    // la liste de leurs identifiants. Et le chemin tenait en une touche : la ligne de
    // commande écrivait dans `ibid.db` par défaut.
    const reelle = ouvrir(":memory:");
    migrer(reelle);
    saisir(reelle, { texte: "une citation qui est le travail de quelqu'un", langue: "fr" });
    assert.throws(() => charger(reelle), BaseHabitee);
    assert.equal(reelle.prepare("SELECT count(*) n FROM passage").get()!.n, 1);
    reelle.close();
  });

  test("un second chargement est refusé net, et ne laisse rien derrière lui", () => {
    const avant = db.prepare("SELECT count(*) n FROM passage").get()!.n;
    // Le refus était accidentel : la clé d'origine du surlignage est unique, et le
    // second passage butait dessus. Une base portant du VRAI travail n'a aucune clé en
    // commun avec le jeu — les six cas s'y ajoutaient sans un mot. C'est la base
    // HABITÉE qu'on refuse maintenant, et le second chargement n'en est qu'un cas.
    assert.throws(() => charger(db), BaseHabitee);
    // Et surtout, rien n'est resté : un jeu à moitié chargé est pire qu'un jeu absent.
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, avant);
    // `exec` ne lève pas sur ce pragma : il faut LIRE ce qu'il rend, sinon la ligne
    // rassure sans rien vérifier.
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  });

  test("les quatre formes de locus sont exercées, et l'absence avec", () => {
    const formes = db.prepare("SELECT DISTINCT form FROM locus ORDER BY form").all().map((r) => r.form);
    assert.deepEqual(formes, ["canonical", "corpus_id", "hierarchical", "opaque"]);
    assert.equal(
      db.prepare("SELECT count(*) n FROM passage WHERE id NOT IN (SELECT passage_id FROM locus)").get()!.n,
      1, "le surlignage importé n'a aucune adresse, et c'est le cas majoritaire à l'import",
    );
  });
});

describe("l'ordre du texte, tenu par la base", () => {
  test("un chant se lit dans l'ordre des vers, dix après deux", () => {
    // Trois passages de plus dans le même chant : c'est le tri en base qu'on
    // vérifie ici, pas l'encodeur.
    for (const [debut, fin, label] of [[[1, 2], [1, 2], "Il. I, 2"], [[1, 10], [1, 10], "Il. I, 10"], [[2, 1], [2, 1], "Il. II, 1"]] as const) {
      const p = ulid();
      db.prepare("INSERT INTO passage (id) VALUES (?)").run(p);
      const { sort_start, sort_end } = encoderIntervalle(debut, fin);
      db.prepare("INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end) VALUES (?,?,'book-line','hierarchical',?,?,?)")
        .run(ulid(), p, label, sort_start, sort_end);
    }
    const ordre = db.prepare("SELECT label FROM locus WHERE system_id='book-line' ORDER BY sort_start").all().map((r) => r.label);
    assert.deepEqual(ordre, ["Il. I, 1–7", "Il. I, 2", "Il. I, 10", "Il. II, 1"]);
  });

  test("un intervalle se retrouve par un point qui tombe dedans", () => {
    const dans = (composantes: (number | string)[]) =>
      db.prepare(`SELECT label FROM locus
                   WHERE system_id = 'book-line' AND ? BETWEEN sort_start AND sort_end
                   ORDER BY sort_start`).all(cleDeTri(composantes)).map((r) => r.label);
    assert.deepEqual(dans([1, 3]), ["Il. I, 1–7"]);
    assert.deepEqual(dans([1, 7]), ["Il. I, 1–7"]);
    assert.deepEqual(dans([1, 8]), []);
    // Un point qui tombe à la fois dans l'intervalle et sur une adresse ponctuelle
    // remonte les deux : c'est ce qu'on attend, et ça prouve que le filtre discrimine.
    assert.deepEqual(dans([1, 2]), ["Il. I, 1–7", "Il. I, 2"]);
    // Et la subdivision d'une borne tombe dedans, sans que la voisine y tombe.
    assert.deepEqual(dans([1, 7, 2]), ["Il. I, 1–7"]);
    assert.deepEqual(dans([1, 10, 1]), ["Il. I, 10"]);
  });

  test("une adresse opaque n'a pas de clé et ne fait pas échouer une requête ordonnée", () => {
    const rangs = db.prepare("SELECT label, sort_start FROM locus ORDER BY sort_start").all();
    // SQLite range les NULL en tête : l'adresse sans ordre sort avant celles qui en
    // ont un. À savoir plutôt qu'à découvrir le jour où on pagine.
    assert.equal(premier(rangs, "locus").sort_start, null);
    assert.equal(premier(rangs, "locus").label, "P.Oxy. 1234");
    assert.ok(rangs.slice(1).every((r) => r.sort_start !== null));
    // Et elle vit dans un système à elle : une cote d'inventaire n'est pas une
    // référence Diels-Kranz, et la base refuse désormais de les confondre.
    assert.equal(
      db.prepare("SELECT form FROM locus_system WHERE id = 'papyrus-inventory'").get()!.form, "opaque");
  });
});

describe("deux systèmes sur un même passage", () => {
  test("le Miserere se retrouve par son numéro hébreu comme par celui de la Vulgate", () => {
    const par = (systeme: string, composantes: number[]) =>
      db.prepare("SELECT passage_id FROM locus WHERE system_id = ? AND ? BETWEEN sort_start AND sort_end")
        .get(systeme, cleDeTri(composantes))?.passage_id;
    const attendu = a(jeu, "miserere").passage;
    assert.equal(par("masoretic", [51, 1]), attendu);
    assert.equal(par("vulgate", [50, 1]), attendu);
    // Et le décalage est réel : le 50 de l'hébreu n'est pas ce passage.
    assert.notEqual(par("masoretic", [50, 1]), attendu);
  });

  test("l'hébreu et le latin sont deux versions du même passage, pas deux citations", () => {
    const langues = db.prepare("SELECT language FROM text_version WHERE passage_id = ? ORDER BY language")
      .all(a(jeu, "miserere").passage).map((r) => r.language);
    assert.deepEqual(langues, ["hbo", "la"]);
  });

  test("chaque langue du jeu a un sens d'écriture DÉCIDÉ, et non hérité du silence", () => {
    // La donnée de référence est ce que le dépôt montre, et ce qu'on montre s'apprend.
    // Elle portait un psaume en `hbo` que le sens d'écriture ignorait : il s'affichait de
    // gauche à droite sur les trois écrans, et se collait dans un paragraphe français
    // sans isolant. Personne ne le signalait, puisque les essais du sens d'écriture
    // disaient tous `he` — une étiquette que ce projet n'écrit nulle part.
    //
    // Cet essai attache les deux : ajouter une langue au jeu sans dire de quel côté elle
    // s'écrit fait tomber la suite, au lieu de laisser un texte à l'envers passer.
    const SENS: Record<string, "rtl" | "ltr"> = {
      hbo: "rtl", la: "ltr", grc: "ltr", fr: "ltr", en: "ltr", de: "ltr",
    };
    const langues = [...new Set(db.prepare("SELECT DISTINCT language FROM text_version")
      .all().map((r) => String((r as { language: unknown }).language)))].sort();
    for (const l of langues) {
      assert.ok(SENS[l], `${l} est dans le jeu d'essai sans sens d'écriture décidé ici`);
      assert.equal(estDroiteAGauche(l) ? "rtl" : "ltr", SENS[l], l);
    }
  });
});

describe("ce que le jeu prouve du modèle", () => {
  test("une version personnelle se distingue d'une publiée sans qu'on lise `edition_id`", () => {
    const perso = db.prepare("SELECT language, edition_id FROM text_version WHERE authority = 'own'").all();
    assert.equal(perso.length, 1);
    assert.equal(premier(perso, "version perso").language, "fr");
    // Son `edition_id` est nul — mais c'est aussi le cas de l'original grec du même
    // fragment, qui n'est pas une traduction personnelle. Le nul ne distingue rien.
    const nuls = db.prepare("SELECT count(*) n FROM text_version WHERE edition_id IS NULL").get()!.n;
    assert.ok(Number(nuls) > 1, "un `edition_id` nul recouvre plusieurs situations distinctes");
  });

  test("un fragment se cite sans qu'aucune édition soit connue", () => {
    const fragment = a(jeu, "fleuve").passage;
    assert.equal(db.prepare("SELECT count(*) n FROM text_version WHERE passage_id = ? AND edition_id IS NOT NULL").get(fragment)!.n, 0);
    assert.equal(db.prepare("SELECT label FROM locus WHERE passage_id = ?").get(fragment)!.label, "DK 22 B 12");
  });

  test("deux traductions du même passage portent des pages différentes", () => {
    const pages = db.prepare(`SELECT language, locator FROM text_version
                               WHERE passage_id = ? AND role = 'translation' ORDER BY language`)
      .all(a(jeu, "caverne").passage)
      // `node:sqlite` rend des objets à prototype nul : on compare des valeurs.
      .map((r) => [r.language, r.locator]);
    assert.deepEqual(pages, [["en", "193"], ["fr", "273"]]);
  });

  test("une annotation importée porte sa clé d'origine, qui est ce qui rendra la réimportation idempotente", () => {
    const v = db.prepare("SELECT origin, origin_key, locator_kind FROM text_version WHERE passage_id = ?")
      .get(a(jeu, "surlignage").passage)!;
    assert.equal(v.origin, "zotero_annotation");
    assert.ok(v.origin_key);
    assert.equal(v.locator_kind, "epub_cfi");
    // La même clé ne peut pas entrer deux fois : c'est l'index unique partiel.
    assert.throws(
      () => db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin, origin_key)
                        VALUES (?,?,?,?,?,?,?,?)`)
        .run(ulid(), a(jeu, "surlignage").passage, "translation", "fr", "…", "published", "zotero_annotation", String(v.origin_key)),
      /UNIQUE/i,
    );
  });
});

describe("le locator porte la page nue", () => {
  test("le jeu d'essai suit la convention que le rendu suppose", () => {
    // Il ne la suivait pas : il stockait « p. 273 », et `annoncerLocator` ajoutait son
    // « p. » par-dessus. Toute référence tirée du jeu d'essai sortait « p. p. 273 ».
    // Le jeu d'essai est la donnée de référence du dépôt : ce qu'il montre s'apprend.
    const pages = db.prepare(
      "SELECT locator FROM text_version WHERE locator_kind = 'page' ORDER BY locator")
      .all().map((l) => String((l as { locator: unknown }).locator));
    assert.deepEqual(pages, ["193", "273"]);
    for (const p of pages)
      assert.doesNotMatch(p, /^\s*(p{1,2}\.|page)\s/i, `« ${p} » porte son étiquette`);
  });

  test("et le rendu l'ajoute, une seule fois, selon le type", () => {
    assert.equal(annoncerLocator("273", "page"), "p. 273");
    assert.equal(annoncerLocator("epubcfi(/6/14)", "epub_cfi"), "EPUB epubcfi(/6/14)");
    assert.equal(annoncerLocator("4521", "kindle_location"), "empl. 4521");
  });
});
