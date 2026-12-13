import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { cleDeTri, encoderIntervalle, contient, type Composante } from "../../noyau/modele/locus.ts";
import { ouvrir } from "../../noyau/modele/migrer.ts";

describe("clés de tri du locus", () => {
  test("les notations du domaine s'encodent comme annoncé", () => {
    assert.equal(cleDeTri([514, "a"]), "00000514.a");        // Stephanus
    assert.equal(cleDeTri([1094, "a", 23]), "00001094.a.00000023"); // Bekker
    assert.equal(cleDeTri([22, "B", 12]), "00000022.b.00000012");   // Diels-Kranz
    assert.equal(cleDeTri([1, 7]), "00000001.00000007");     // livre et vers
  });

  test("le vers 10 vient après le vers 2, et non l'inverse", () => {
    // Sans cadrage à gauche, l'ordre serait celui du dictionnaire et la fresque d'un
    // chant serait fausse sans que rien ne le signale.
    const vers = [[1, 2], [1, 10], [2, 1], [1, 1]].map((c) => cleDeTri(c));
    assert.deepEqual([...vers].sort(), [
      cleDeTri([1, 1]), cleDeTri([1, 2]), cleDeTri([1, 10]), cleDeTri([2, 1]),
    ]);
  });

  test("la page entière précède sa section", () => {
    assert.ok(cleDeTri([514]) < cleDeTri([514, "a"]));
    assert.ok(cleDeTri([514, "a"]) < cleDeTri([514, "b"]));
    assert.ok(cleDeTri([514, "b"]) < cleDeTri([515, "a"]));
  });

  test("les sections d'un corpus s'ordonnent : témoignages, fragments, imitations", () => {
    const dk = (s: string, n: number) => cleDeTri([22, s, n]);
    assert.deepEqual([dk("B", 12), dk("A", 1), dk("C", 1)].sort(), [dk("A", 1), dk("B", 12), dk("C", 1)]);
  });

  test("un intervalle contient ses bornes et rien au-delà", () => {
    const chant = encoderIntervalle([1, 1], [1, 7]);
    for (const v of [1, 3, 7]) assert.ok(contient(chant, cleDeTri([1, v])), `I, ${v}`);
    for (const v of [8, 100]) assert.ok(!contient(chant, cleDeTri([1, v])), `I, ${v}`);
    assert.ok(!contient(chant, cleDeTri([2, 1])));
  });

  test("un locus grossier contient ses subdivisions", () => {
    // Le défaut que la fermeture de la borne haute corrige : sans elle, la clé d'un
    // point est un préfixe strict de celle de sa subdivision, donc lui est
    // inférieure, donc la subdivision tombait hors de son propre intervalle.
    const chantI = encoderIntervalle([1]);
    assert.ok(contient(chantI, cleDeTri([1, 3])), "« chant I » doit contenir I, 3");
    assert.ok(!contient(chantI, cleDeTri([2, 1])), "et s'arrêter au chant II");

    const section = encoderIntervalle([514, "a"]);
    assert.ok(contient(section, cleDeTri([514, "a", 3])), "« 514a » doit contenir sa ligne 3");
    assert.ok(!contient(section, cleDeTri([514, "b"])), "et ne pas déborder sur 514b");

    const chant = encoderIntervalle([1, 1], [1, 7]);
    assert.ok(contient(chant, cleDeTri([1, 7, 2])), "la borne haute est fermée sur ses subdivisions");
    assert.ok(!contient(chant, cleDeTri([1, 8])));
  });

  test("un intervalle à l'envers est refusé là où on peut encore nommer la borne fautive", () => {
    assert.throws(() => encoderIntervalle([1, 7], [1, 1]), /à l'envers/);
    // La passe du cheminement demande que le refus montre la bonne écriture, dans les
    // mots de la saisie et non dans ceux des clés de tri.
    assert.throws(
      () => encoderIntervalle([541], [514, "a"]),
      (e: Error) => e.message.includes("« 541 » vient après « 514 a »") &&
        e.message.includes("de « 514 a » à « 541 »") && !e.message.includes("00000"),
    );
  });

  test("ce qui casserait l'ordre en silence est refusé à l'encodage", () => {
    assert.throws(() => cleDeTri([1.5]), RangeError);
    assert.throws(() => cleDeTri([-1]), RangeError);
    assert.throws(() => cleDeTri([10 ** 8]), RangeError);
    // Un point dans une composante décalerait toutes les suivantes.
    assert.throws(() => cleDeTri(["a.b"]), RangeError);
    // Le terminateur de borne haute ne doit jamais apparaître dans une composante,
    // sinon elle passerait au-dessus de tout.
    assert.throws(() => cleDeTri(["a~"]), RangeError);
    assert.throws(() => cleDeTri(["à"]), RangeError);
    assert.throws(() => cleDeTri(["a b"]), RangeError);
    assert.throws(() => cleDeTri([]), RangeError);
  });
});

describe("un intervalle écrit dans une seule composante", () => {
  test("il est refusé, parce qu'il se rangerait après tous les rangs", () => {
    // C'est la façon dont on écrit un intervalle partout ailleurs, donc c'est la façon
    // dont on l'écrit ici sans y penser. « 1-7 » n'est pas un nombre : il échappait au
    // cadrage par des zéros et se rangeait APRÈS 10, pendant que le libellé restait
    // juste. Un locus qui s'affiche bien et se range dernier est exactement le défaut
    // que la clé de tri existe pour rendre impossible.
    // Le motif porte sur l'EFFET et non sur la tournure : c'est lui qui doit rester vrai
    // si la phrase change.
    for (const ecrit of ["1-7", "1–7", "514 – 517", "12—15"])
      assert.throws(() => cleDeTri([ecrit]), /rangerait après tous les rangs/, ecrit);
  });

  test("et pas seulement quand les deux côtés sont des chiffres", () => {
    // MESURÉ le 23 septembre : le contrôle ne voyait que « 1-7 », chiffres des deux
    // côtés. « 514-a » — la façon dont on écrit Rép. 514a sans y penser — passait, et se
    // rangeait sous la clé TEXTUELLE `514-a` là où un vrai rang donne `00000514.a`, donc
    // après tous les rangs numériques. Le libellé, lui, restait juste : un locus qui
    // s'affiche bien et se range dernier est exactement ce que la clé de tri existe pour
    // rendre impossible. Et le README affirmait déjà que la commande le refusait.
    for (const ecrit of ["514-a", "12-13a", "1–a", "3-bis"])
      assert.throws(() => cleDeTri([ecrit]), /rangerait après tous les rangs/, ecrit);
  });

  test("le tiret reste permis dans une composante purement textuelle", () => {
    // LA BORNE QUI COMPTE : « a-b » et « p-oxy » sont des cotes réelles, et un contrôle
    // trop large fermerait la porte à qui n'a rien fait de mal. Ce qu'on refuse est la
    // composante qui a l'AIR numérique — celle dont on attend l'ordre des nombres.
    for (const ecrit of ["a-b", "p-oxy", "xii", "bis"])
      assert.equal(cleDeTri([ecrit]), ecrit, ecrit);
  });

  test("ce qui n'est pas un intervalle passe toujours", () => {
    // La garde ne doit pas emporter le trait d'union en général : il est admis dans une
    // composante textuelle, et une section peut légitimement s'appeler « a-b ».
    assert.equal(cleDeTri(["a-b"]), "a-b");
    assert.equal(cleDeTri(["p-oxy"]), "p-oxy");
    assert.equal(cleDeTri([1, 7]), "00000001.00000007");
  });

  test("l'intervalle correctement saisi se range où il faut", () => {
    // Le cas réel : « Il. I, 1–7 » est l'un des six cas du jeu d'essai, et il a deux
    // bornes.
    const i = encoderIntervalle([1, 1], [1, 7]);
    assert.ok(contient(i, cleDeTri([1, 3])));
    assert.ok(contient(i, cleDeTri([1, 7, 2])), "fermé sur les subdivisions de la borne haute");
    assert.ok(!contient(i, cleDeTri([1, 8])));
    // Et il se range parmi les rangs numériques, pas après eux.
    const ranges = [cleDeTri([2]), cleDeTri([10]), i.sort_start].sort();
    assert.deepEqual(ranges, [i.sort_start, cleDeTri([2]), cleDeTri([10])]);
  });
});

describe("le noyau et SQLite ordonnent pareil", () => {
  // Le module l'AFFIRME depuis le début — « la même comparaison s'écrit en SQL,
  // `? BETWEEN sort_start AND sort_end`, et c'est voulu : la recherche et le noyau
  // doivent ordonner pareil ». Personne ne l'avait vérifié, et aucune requête ne s'en
  // sert encore : le jour où « mes citations du livre VII dans l'ordre » s'écrira, c'est
  // sur cette égalité qu'elle reposera.
  //
  // Elle tient parce que les clés sont en ASCII pur — chiffres, minuscules, point, tiret,
  // terminateur — et que la comparaison binaire de SQLite coïncide alors avec celle de
  // JavaScript sur les unités UTF-16. C'est l'encodage qui le garantit, pas la chance :
  // toute composante hors de cet alphabet est refusée.
  const POINTS: Composante[][] = [
    [1], [1, 2], [1, 10], [2], [10], [514], [514, "a"], [514, "a", 3], [514, "b"],
    [22, "a", 1], [22, "b", 12], [1094, "a", 23], [1, 7, 2], [0], ["a"], ["a-b"], ["z"],
  ];

  const avecLesCles = (ctx: TestContext) => {
    const db = ouvrir(":memory:");
    ctx.after(() => db.close());
    db.exec("CREATE TABLE essai (cle TEXT NOT NULL) STRICT");
    const poser = db.prepare("INSERT INTO essai (cle) VALUES (?)");
    const cles = POINTS.map((p) => cleDeTri(p));
    for (const c of cles) poser.run(c);
    return { db, cles };
  };

  test("le même ordre des deux côtés, clé par clé", (ctx) => {
    const { db, cles } = avecLesCles(ctx);
    const enSql = db.prepare("SELECT cle FROM essai ORDER BY cle")
      .all().map((l) => String((l as { cle: unknown }).cle));
    assert.deepEqual(enSql, [...cles].sort());
  });

  test("BETWEEN dit ce que `contient` dit", (ctx) => {
    const { db, cles } = avecLesCles(ctx);
    const entre = db.prepare("SELECT 1 AS x FROM essai WHERE cle = ? AND cle BETWEEN ? AND ?");
    const intervalles = [
      encoderIntervalle([1]), encoderIntervalle([1], [7]), encoderIntervalle([514, "a"]),
      encoderIntervalle([22, "b"]), encoderIntervalle([1, 1], [1, 7]), encoderIntervalle(["a"]),
    ];
    for (const i of intervalles)
      for (const c of cles)
        assert.equal(Boolean(entre.get(c, i.sort_start, i.sort_end)), contient(i, c),
                     `${c} dans [${i.sort_start}, ${i.sort_end}]`);
  });
});
