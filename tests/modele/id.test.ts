import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ulid, creerGenerateur, estUlid, horodatage } from "../../noyau/modele/id.ts";

describe("identifiants", () => {
  test("forme : 26 caractères de l'alphabet de Crockford", () => {
    for (let i = 0; i < 200; i++) {
      const id = ulid();
      assert.equal(id.length, 26);
      assert.ok(estUlid(id), id);
    }
    assert.ok(!estUlid("ILOU00000000000000000000000"));
  });

  test("l'ordre lexicographique est l'ordre du temps", () => {
    let t = 1_600_000_000_000;
    const g = creerGenerateur(() => t);
    const ids: string[] = [];
    for (let i = 0; i < 50; i++) { ids.push(g()); t += 1; }
    assert.deepEqual(ids, [...ids].sort());
  });

  test("monotone à l'intérieur d'une même milliseconde", () => {
    const g = creerGenerateur(() => 1_600_000_000_000);
    const ids = Array.from({ length: 500 }, g);
    assert.deepEqual(ids, [...ids].sort());
    assert.equal(new Set(ids).size, ids.length);
  });

  test("deux appareils hors ligne ne produisent aucune collision", () => {
    // Même instant, deux générateurs indépendants : c'est exactement la situation
    // qu'un auto-incrément rend impossible à tenir.
    const instant = () => 1_600_000_000_000;
    const bureau = creerGenerateur(instant), telephone = creerGenerateur(instant);
    const n = 5_000;
    const tous = new Set([
      ...Array.from({ length: n }, bureau),
      ...Array.from({ length: n }, telephone),
    ]);
    assert.equal(tous.size, 2 * n);
  });

  test("l'instant de création se relit depuis l'identifiant", () => {
    const t = 1_758_000_000_000;
    const id = creerGenerateur(() => t)();
    assert.equal(horodatage(id).getTime(), t);
  });
});
