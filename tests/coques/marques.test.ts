// IHM-1 — les gestes de l'éditeur sur un texte, sans navigateur.

import { test } from "node:test";
import assert from "node:assert/strict";
import { masquesDe, marquesDepuis, morceaux, basculer, BITS, type Marque } from "../../coques/web/public/marques.js";

test("des intervalles aux masques et retour, sans rien perdre, hors du plan de base aussi", () => {
  const texte = "𐤀 un deux";
  const marques: Marque[] = [{ kind: "italic", debut: 0, fin: 4 }, { kind: "highlight", debut: 2, fin: 9 }];
  assert.deepEqual(marquesDepuis(texte, masquesDe(texte, marques)), marques);
});

test("basculer pose, puis retire ; un blanc oublié n'empêche pas de retirer", () => {
  const pose = basculer("un deux", masquesDe("un deux"), 0, 2, "bold");
  assert.deepEqual(marquesDepuis("un deux", pose), [{ kind: "bold", debut: 0, fin: 2 }]);
  assert.deepEqual(marquesDepuis("un deux", basculer("un deux", pose, 0, 3, "bold")), []);
});

test("l'italique de l'auteur et le mien s'excluent ; le surlignage se pose par-dessus", () => {
  let m = basculer("mot", masquesDe("mot"), 0, 3, "italic");
  m = basculer("mot", m, 0, 3, "highlight");
  m = basculer("mot", m, 0, 3, "emphasis_added");
  assert.deepEqual(morceaux("mot", m), [{ texte: "mot", masque: BITS.emphasis_added | BITS.highlight }]);
});
