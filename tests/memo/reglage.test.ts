// MEM-1 — le paramétrage de FSRS, dans la base.
//
// Deux choses à prouver, et la seconde est la vraie.
//
// La première : ce qu'on fixe s'applique. Elle se vérifie par l'ÉCHÉANCE, pas par une
// relecture de la ligne — relire ce qu'on vient d'écrire ne prouve que l'écriture, et
// c'est l'ordonnancement qui doit changer.
//
// La seconde : un réglage illisible est REFUSÉ, jamais ignoré. C'est la famille de défaut
// qui a mordu le plus souvent ici — un profil mal tapé qui s'appliquait à moitié pendant
// que le fichier déclarait autre chose. Un paramètre hors bornes ferait pareil : des
// intervalles plausibles et faux. Retomber en silence sur les valeurs d'origine serait
// pire que planter, parce que la carte continuerait de se programmer.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { creerSource, repondre, lire } from "../../noyau/memo/cartes.ts";
import { reglage, fixer, fixees, oublierReglage, regleeALaMain, ReglageIllisible }
  from "../../noyau/memo/reglage.ts";
import { REGLAGE_DEFAUT, PARAMETRES_DEFAUT, ReglageInvalide, FACILE }
  from "../../noyau/memo/fsrs.ts";

const T0 = new Date("2026-09-19T09:00:00.000Z");

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const carte = (db: ReturnType<typeof ouvrir>) => {
  const { version } = saisir(db, { texte: "une phrase à retenir", langue: "fr" });
  return creerSource(db, version, "quote_to_source", T0);
};

describe("le paramétrage vit dans la base", () => {
  test("une base neuve suit le code, et le dit", (ctx) => {
    const db = neuve(ctx);
    assert.equal(regleeALaMain(db), false);
    assert.deepEqual(reglage(db), REGLAGE_DEFAUT);
  });

  test("ce qui n'est pas fixé reste ce que le code propose", (ctx) => {
    const db = neuve(ctx);
    fixer(db, { retention: 0.85 });
    const r = reglage(db);
    assert.equal(r.retention, 0.85);
    assert.deepEqual(r.parametres, REGLAGE_DEFAUT.parametres);
    assert.deepEqual(r.paliers, REGLAGE_DEFAUT.paliers);
    assert.equal(regleeALaMain(db), true);
  });

  test("et il reste NULL en base, ce qui n'est pas la même chose", (ctx) => {
    // LE défaut de la passe du 19 septembre, et il ne se voyait pas : `fixer` écrivait
    // les cinq colonnes à chaque appel, donc `--retention 0.85` gravait du même geste les
    // vingt-et-un paramètres du jour. L'utilisateur croyait n'avoir touché qu'un réglage,
    // et le jour où le code passerait à FSRS-7 il n'aurait rien reçu — sans que rien ne
    // le lui dise. Le schéma disait déjà que NULL vaut « suis le code » ; encore
    // fallait-il que quelque chose le laisse NULL.
    const db = neuve(ctx);
    fixer(db, { retention: 0.85 });
    const ligne = db.prepare("SELECT * FROM memo_setting").get() as Record<string, unknown>;
    assert.equal(ligne.desired_retention, 0.85);
    for (const colonne of ["parameters", "learning_steps", "relearning_steps", "maximum_interval"])
      assert.equal(ligne[colonne], null, `${colonne} ne devait pas être gravée`);
    assert.deepEqual([...fixees(db)], ["retention"]);
  });

  test("un réglage qui n'est plus lisible est RÉPARÉ, et la réparation se dit", (ctx) => {
    // La correction du défaut ci-dessus en a créé un autre : `fixer` préservait si bien
    // les colonnes qu'il conservait aussi celles qu'il ne savait plus lire, et écrivait
    // donc une ligne qu'il refuserait ensuite de relire. La base restait bloquée par le
    // geste que le message d'erreur recommande.
    const db = neuve(ctx);
    db.prepare("INSERT INTO memo_setting (id, parameters) VALUES ('unique', ?)")
      .run(JSON.stringify([1, 2, 3]));
    assert.throws(() => reglage(db), ReglageIllisible);

    const { repare } = fixer(db, { retention: 0.9 });

    assert.deepEqual(repare, ["parametres"]);
    assert.doesNotThrow(() => reglage(db));
    assert.deepEqual(reglage(db).parametres, REGLAGE_DEFAUT.parametres);
    assert.equal(
      (db.prepare("SELECT parameters FROM memo_setting").get() as { parameters: unknown })
        .parameters, null, "la colonne illisible est retournée à NULL, pas recopiée");
  });

  test("ce que l'appelant DEMANDE est refusé, jamais réparé", (ctx) => {
    // On ne corrige pas en silence ce qu'on vient de taper : une consigne fausse est une
    // erreur à dire, alors qu'une colonne illisible est un dégât à réparer.
    const db = neuve(ctx);
    assert.throws(() => fixer(db, { paliers: [0, 10] }), ReglageInvalide);
    assert.equal(regleeALaMain(db), false, "rien n'a été écrit");
  });

  test("une rétention plus haute rapproche l'échéance — et c'est ÇA, le contrôle", (ctx) => {
    // Relire la ligne ne prouverait que l'écriture. Ce qui doit changer, c'est
    // l'ordonnancement : viser 99 % de rappel veut dire revoir bien plus souvent.
    const db = neuve(ctx);
    const jours = (retention: number) => {
      fixer(db, { retention });
      const c = carte(db);
      const apres = repondre(db, c, FACILE, T0, reglage(db));
      return Math.round((apres.etat.due_at.getTime() - T0.getTime()) / 86_400_000);
    };
    const large = jours(0.7);
    const serre = jours(0.99);
    assert.ok(serre < large, `0,99 devrait revenir plus vite que 0,70 : ${serre} contre ${large}`);
  });

  test("l'intervalle maximum écrête, et pas approximativement", (ctx) => {
    const db = neuve(ctx);
    fixer(db, { intervalleMax: 3 });
    const c = carte(db);
    const apres = repondre(db, c, FACILE, T0, reglage(db));
    assert.equal(Math.round((apres.etat.due_at.getTime() - T0.getTime()) / 86_400_000), 3);
  });

  test("un palier ajouté se voit dès la première réponse", (ctx) => {
    const db = neuve(ctx);
    fixer(db, { paliers: [5, 30, 120] });
    const c = carte(db);
    const apres = repondre(db, c, 3, T0, reglage(db));
    assert.equal(apres.etat.state, "learning");
    assert.equal(apres.etat.step, 1);
    assert.equal((apres.etat.due_at.getTime() - T0.getTime()) / 60_000, 30);
  });

  test("oublier le réglage rend la base au code, et la ligne part", (ctx) => {
    const db = neuve(ctx);
    fixer(db, { retention: 0.8 });
    assert.equal(oublierReglage(db), true);
    assert.equal(oublierReglage(db), false, "oublier deux fois n'est pas un effet");
    assert.deepEqual(reglage(db), REGLAGE_DEFAUT);
    assert.equal(regleeALaMain(db), false);
  });

  test("la base ne peut pas porter deux réglages", (ctx) => {
    const db = neuve(ctx);
    fixer(db, { retention: 0.8 });
    assert.throws(
      () => db.prepare("INSERT INTO memo_setting (id, desired_retention) VALUES ('autre', 0.5)").run(),
      /CHECK constraint failed/);
  });
});

describe("un réglage qui ne tient pas debout est refusé", () => {
  test("il ne s'écrit pas — la base ne contient jamais ce qu'elle refusera de relire", (ctx) => {
    const db = neuve(ctx);
    const faux = [...PARAMETRES_DEFAUT];
    faux[4] = 99;
    assert.throws(() => fixer(db, { parametres: faux }), ReglageInvalide);
    assert.equal(regleeALaMain(db), false, "rien n'a été écrit");
  });

  test("et s'il est arrivé là par une autre porte, la lecture le dit", (ctx) => {
    // Une main sur `sqlite3`, une restauration d'une base plus ancienne, un import : la
    // ligne peut exister sans être jamais passée par `fixer`. Elle DOIT alors faire
    // échouer la lecture, et non retomber en douce sur les valeurs d'origine.
    const db = neuve(ctx);
    db.prepare("INSERT INTO memo_setting (id, parameters) VALUES ('unique', ?)")
      .run(JSON.stringify([1, 2, 3]));
    assert.throws(() => reglage(db),
                  (e: unknown) => e instanceof ReglageIllisible && /21 paramètres, 3/.test(String(e)));
  });

  test("un JSON illisible se dit comme tel", (ctx) => {
    const db = neuve(ctx);
    db.prepare("INSERT INTO memo_setting (id, learning_steps) VALUES ('unique', ?)")
      .run("{pas du json");
    assert.throws(() => reglage(db),
                  (e: unknown) => e instanceof ReglageIllisible && /JSON illisible/.test(String(e)));
  });

  test("un palier négatif ou nul est refusé : une minute est une durée", (ctx) => {
    const db = neuve(ctx);
    db.prepare("INSERT INTO memo_setting (id, learning_steps) VALUES ('unique', ?)")
      .run(JSON.stringify([1, 0, 10]));
    assert.throws(() => reglage(db), ReglageIllisible);
  });

  test("une rétention hors bornes est refusée par la base elle-même", (ctx) => {
    const db = neuve(ctx);
    assert.throws(
      () => db.prepare("INSERT INTO memo_setting (id, desired_retention) VALUES ('unique', 1.5)").run(),
      /CHECK constraint failed/);
  });

  test("un palier illisible gardé en base se répare aussi", (ctx) => {
    const db = neuve(ctx);
    db.prepare("INSERT INTO memo_setting (id, learning_steps) VALUES ('unique', ?)")
      .run(JSON.stringify([1, 0, 10]));
    assert.throws(() => reglage(db), ReglageIllisible);
    const { repare } = fixer(db, { retention: 0.9 });
    assert.deepEqual(repare, ["paliers"]);
    assert.deepEqual(reglage(db).paliers, REGLAGE_DEFAUT.paliers);
  });
});

describe("changer le réglage ne réécrit aucune carte", () => {
  test("la stabilité déjà calculée reste, seules les révisions à venir suivent", (ctx) => {
    const db = neuve(ctx);
    const c = carte(db);
    repondre(db, c, FACILE, T0, reglage(db));
    const avant = lire(db, c).etat;

    fixer(db, { retention: 0.6, intervalleMax: 10 });

    const apres = lire(db, c).etat;
    assert.deepEqual(apres, avant, "la carte n'a pas bougé");
  });
});
