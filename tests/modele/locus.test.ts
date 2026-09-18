import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { cleDeTri, encoderIntervalle, contient } from "../../noyau/modele/locus.ts";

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
