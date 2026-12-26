// MOD-1 — la mise en forme tient à côté du texte, et jamais sur les mauvais mots.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, parVersion } from "../../noyau/modele/saisie.ts";
import { corriger } from "../../noyau/modele/corriger.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import { modifier, aModifier } from "../../noyau/modele/modifier.ts";
import { sauvegarder, restaurer } from "../../noyau/modele/sauvegarde.ts";
import {
  marquesDe, poserMarques, normaliserMarques, reporter, MarqueInvalide, type Marque,
} from "../../noyau/modele/mise-en-forme.ts";
import { chercher } from "../../noyau/recherche/chercher.ts";
import { creerCloze, masque } from "../../noyau/memo/cartes.ts";

const neuve = () => { const db = ouvrir(":memory:"); migrer(db); return db; };
/** La marque d'un mot, trouvée pour l'essai et comptée en points de code. */
const sur = (texte: string, mot: string, kind: Marque["kind"] = "italic"): Marque => {
  const i = texte.indexOf(mot);
  assert.ok(i >= 0, mot);
  const debut = [...texte.slice(0, i)].length;
  return { kind, debut, fin: debut + [...mot].length };
};
const mots = (texte: string, marques: readonly Marque[]) =>
  marques.map((m) => [m.kind, [...texte].slice(m.debut, m.fin).join("")]);

describe("la mise en forme d'une citation", () => {
  test("elle ne touche pas au texte, et la recherche ne la voit pas", () => {
    const db = neuve();
    const texte = "Le Cratyle de Platon";
    const { version } = saisir(db, { texte, langue: "fr", marques: [sur(texte, "Cratyle")] });
    assert.equal((db.prepare("SELECT text_raw AS t FROM text_version WHERE id = ?").get(version) as { t: string }).t, texte);
    const r = chercher(db, { texte: "le cratyle de" });
    assert.equal(r.total, 1);
    assert.deepEqual(mots(texte, r.trouvailles[0]!.marques), [["italic", "Cratyle"]]);
  });

  test("les bornes sont en points de code, hors du plan de base aussi", () => {
    const db = neuve();
    const texte = "𐤀𐤁 le Cratyle";
    const { version } = saisir(db, { texte, langue: "fr", marques: [sur(texte, "Cratyle")] });
    assert.deepEqual(mots(texte, parVersion(db, version)!.marques), [["italic", "Cratyle"]]);
  });

  test("deux marques qui se touchent n'en font qu'une, et une marque impossible se refuse", () => {
    assert.deepEqual(normaliserMarques("abcdef", [{ kind: "bold", debut: 2, fin: 4 }, { kind: "bold", debut: 0, fin: 2 }]),
      [{ kind: "bold", debut: 0, fin: 4 }]);
    for (const m of [{ kind: "bold", debut: 0, fin: 9 }, { kind: "bold", debut: 2, fin: 2 }, { kind: "bold", debut: 0.5, fin: 2 },
                     { kind: "red", debut: 0, fin: 1 }])
      assert.throws(() => normaliserMarques("abc", [m as Marque]), MarqueInvalide);
  });

  test("un texte corrigé ailleurs ne déplace pas l'italique sur un autre mot : il le dit perdu", () => {
    const db = neuve();
    const texte = "voir le Cratyle de Platon";
    const { version } = saisir(db, { texte, langue: "fr", marques: [sur(texte, "voir", "bold"), sur(texte, "Cratyle")] });
    corriger(db, version, "voir aussi le Cratyle de Platon");
    const v = marquesDe(db, version);
    assert.deepEqual(v.posees, [{ kind: "bold", debut: 0, fin: 4 }], "ce qui n'a pas bougé vaut encore");
    assert.deepEqual(v.perdues.map((p) => p.mots), ["Cratyle"]);
    assert.equal(parVersion(db, version)!.marques.length, 1, "et rien d'autre ne se rend");
    corriger(db, version, texte);
    assert.equal(marquesDe(db, version).perdues.length, 0, "le texte revenu, elle revient");
  });

  test("modifier texte et mise en forme ensemble, blancs de bord compris", () => {
    const db = neuve();
    const { version } = saisir(db, { texte: "le Cratyle", langue: "fr" });
    const texte = "\n lire le Cratyle ";
    const r = modifier(db, version, { versions: [{ version, texte, marques: [sur(texte, "Cratyle")] }] });
    assert.deepEqual(r.changements.map((c) => c.genre), ["texte", "mise-en-forme"]);
    const [v] = aModifier(db, version).versions;
    assert.deepEqual(mots(v!.texte, v!.marques), [["italic", "Cratyle"]]);
    assert.deepEqual(modifier(db, version, { versions: [{ version, marques: v!.marques }] }).changements, []);
  });

  test("une page corrigée n'efface pas ce qui reste à refaire", () => {
    const db = neuve();
    const { version } = saisir(db, { texte: "le Cratyle", langue: "fr", marques: [sur("le Cratyle", "Cratyle")] });
    corriger(db, version, "dans le Cratyle");
    modifier(db, version, { versions: [{ version, texte: "dans le Cratyle", page: "12" }] });
    assert.equal(marquesDe(db, version).perdues.length, 1);
    poserMarques(db, version, []);
    assert.equal(marquesDe(db, version).perdues.length, 0);
  });

  test("une traduction a la sienne, et une carte à trous ne périme pas quand on met en forme", () => {
    const db = neuve();
    const { passage, version } = saisir(db, { texte: "ab cd", langue: "la" });
    const carte = creerCloze(db, version, [{ debut: 0, fin: 2 }]);
    poserMarques(db, version, [{ kind: "italic", debut: 0, fin: 5 }]);
    assert.equal(masque(db, carte).perime, false);
    const t = versionner(db, { passage, texte: "  le Cratyle", langue: "fr", marques: [sur("  le Cratyle", "Cratyle")] });
    assert.deepEqual(mots("le Cratyle", parVersion(db, t)!.marques), [["italic", "Cratyle"]]);
  });

  test("elle part avec la sauvegarde", () => {
    const db = neuve(), autre = neuve();
    const { version } = saisir(db, { texte: "abc", langue: "fr", marques: [{ kind: "highlight", debut: 0, fin: 3 }] });
    restaurer(autre, sauvegarder(db));
    assert.deepEqual(marquesDe(autre, version).posees, [{ kind: "highlight", debut: 0, fin: 3 }]);
  });

  test("elle suit un texte réparé : lignes jointes, césure recollée, ligature défaite", () => {
    for (const [avant, apres, mot, voulu] of [
      ["il lit le\nCratyle de", "il lit le Cratyle de", "Cratyle", "Cratyle"],
      ["le Cra-\ntyle de Platon", "le Cratyle de Platon", "Cra-\ntyle", "Cratyle"],
      ["la ﬁn du Cratyle", "la fin du Cratyle", "Cratyle", "Cratyle"],
      ["un  deux   trois", "un deux trois", "trois", "trois"],
    ] as const)
      assert.deepEqual(mots(apres, reporter(avant, apres, [sur(avant, mot)])), [["italic", voulu]], avant);
  });
});
