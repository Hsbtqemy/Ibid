// Ce qu'on prend dans une liste quand on en attend UN.
//
// Pas un `.ts` d'essai : `npm test` ne ramasse que les `.test.ts`, ce fichier est une
// aide. Il existe parce que `noUncheckedIndexedAccess` a rendu visible ce que les essais
// faisaient déjà — prendre `[0]` d'une liste sans jamais dire qu'ils en attendaient un
// seul. Le point d'exclamation aurait fait taire le compilateur sans rien apprendre ;
// celui-ci fait taire le compilateur ET renforce l'essai, puisqu'une liste de deux
// résultats devient un échec au lieu de passer sur le premier venu.

import assert from "node:assert/strict";

/** L'unique élément d'une liste qui doit en compter un. */
export function seul<T>(xs: readonly T[], quoi = "élément"): T {
  assert.equal(xs.length, 1, `attendu un seul ${quoi}, trouvé ${xs.length}`);
  return xs[0]!;
}

/** Le premier d'une liste qui doit en compter au moins un. */
export function premier<T>(xs: readonly T[], quoi = "élément"): T {
  assert.ok(xs.length > 0, `attendu au moins un ${quoi}, la liste est vide`);
  return xs[0]!;
}

/** La valeur d'une clé qu'on donne pour présente. */
export function a<T>(o: Record<string, T>, cle: string): T {
  const v = o[cle];
  assert.ok(v !== undefined, `« ${cle} » manque`);
  return v;
}
