// MEM-1 — ce qu'une citation peut faire apprendre, et le geste qui pose les cartes.

import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { nommerEdition } from "../../noyau/modele/editions.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { corriger } from "../../noyau/modele/corriger.ts";
import { exercices, apprendre, apprendreLot } from "../../noyau/memo/apprendre.ts";
import { motsDe, proposerMasque } from "../../noyau/memo/creation.ts";
import { lire, suspendre } from "../../noyau/memo/cartes.ts";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};
const compte = (db: ReturnType<typeof ouvrir>) =>
  Number((db.prepare("SELECT count(*) AS n FROM card").get() as { n: number }).n);

/** Une citation avec livre, traduction et thème : les cinq modes y ont un sens. */
function complete(db: ReturnType<typeof ouvrir>) {
  const edition = nommerEdition(db, "Platon 2002", null);
  const s = saisir(db, { texte: "ἰδὲ γὰρ ἀνθρώπους οἷον ἐν καταγείῳ οἰκήσει", langue: "grc", edition });
  const traduction = versionner(db, { passage: s.passage, texte: "Vois des hommes dans une demeure souterraine", langue: "fr" });
  const usage = citer(db, { passage: s.passage, collection: creerCollection(db, "Chapitre I").id, claim: "l'image de l'ignorance" });
  return { ...s, traduction, usage: usage.id };
}

test("sans livre ni thème, seul le texte à trous se propose", (ctx) => {
  const db = neuve(ctx);
  const s = saisir(db, { texte: "une phrase seule et nue", langue: "fr" });
  assert.deepEqual(exercices(db, s.version).map((e) => e.cle), ["cloze"]);
  assert.throws(() => apprendre(db, s.version, ["quote_to_source"]), /ne se prête pas/);
});

test("les cinq exercices se posent d'un geste, et une seconde fois ne double rien", (ctx) => {
  const db = neuve(ctx);
  const s = complete(db);
  const cles = exercices(db, s.version).map((e) => e.cle);
  assert.deepEqual(new Set(cles), new Set(["cloze", "quote_to_source", "source_to_quote",
    `claim_to_quote:${s.usage}`, `version_confrontation:${s.traduction}`]));
  const texte = "ἰδὲ γὰρ ἀνθρώπους οἷον ἐν καταγείῳ οἰκήσει";
  const trous = proposerMasque(texte);
  assert.deepEqual({ ...apprendre(db, s.version, cles, { trous }), creees: 0 }, { creees: 0, deja: 0, refaites: 0 });
  assert.equal(compte(db), 5);
  assert.deepEqual(apprendre(db, s.version, cles, { trous }), { creees: [], deja: 5, refaites: 0 });
  // Le même couple, vu depuis la traduction, est déjà confronté.
  const enFace = exercices(db, s.traduction).find((e) => e.mode === "version_confrontation")!;
  assert.equal(enFace.cartes.length, 1);
  // D'autres mots font une autre carte à trous.
  assert.equal(apprendre(db, s.version, ["cloze"], { trous: [motsDe(texte)[0]!] }).creees.length, 1);
});

test("tout ou rien : un masque refusé ne laisse pas les autres cartes", (ctx) => {
  const db = neuve(ctx);
  const s = complete(db);
  assert.throws(() => apprendre(db, s.version, ["quote_to_source", "cloze"], { trous: [] }), /masque sans trou/);
  assert.equal(compte(db), 0);
});

test("un masque péri se refait sur la même carte, qui revient en séance", (ctx) => {
  const db = neuve(ctx);
  const s = saisir(db, { texte: "la caverne est obscure", langue: "fr" });
  const { creees } = apprendre(db, s.version, ["cloze"], { trous: [{ debut: 3, fin: 10 }] });
  corriger(db, s.version, "une caverne est obscure");
  assert.equal(lire(db, creees[0]!).suspendue?.raison, "mask_stale");
  assert.equal(apprendre(db, s.version, ["cloze"], { trous: [{ debut: 4, fin: 11 }] }).refaites, 1);
  assert.equal(lire(db, creees[0]!).suspendue, null);
  assert.equal(compte(db), 1);
});

test("une carte mise de côté se voit, et ne se double pas", (ctx) => {
  const db = neuve(ctx);
  const s = complete(db);
  const { creees } = apprendre(db, s.version, ["quote_to_source"]);
  suspendre(db, creees[0]!);
  assert.equal(exercices(db, s.version).find((e) => e.cle === "quote_to_source")!.cartes[0]!.suspendue, "manual");
  assert.equal(apprendre(db, s.version, ["quote_to_source"]).deja, 1);
});

test("le lot annonce sans écrire, puis pose, et refuse le texte à trous", (ctx) => {
  const db = neuve(ctx);
  const s = complete(db);
  const nue = saisir(db, { texte: "sans rien autour", langue: "fr" });
  const versions = [s.version, nue.version], modes = ["quote_to_source", "claim_to_quote"] as const;
  assert.deepEqual(apprendreLot(db, versions, modes), { aPoser: 2, deja: 0, horsSujet: 1, ecrit: false });
  assert.equal(compte(db), 0);
  assert.equal(apprendreLot(db, versions, modes, { ecrire: true }).aPoser, 2);
  assert.deepEqual(apprendreLot(db, versions, modes), { aPoser: 0, deja: 2, horsSujet: 1, ecrit: false });
  assert.throws(() => apprendreLot(db, versions, ["cloze"]), /ne se pose pas par lot/);
});

test("les mots se bornent en points de code, marques et lettres hors du plan de base comprises", () => {
  const texte = "𐤀𐤁 μῆνιν l'aube";
  const points = [...texte];
  assert.deepEqual(motsDe(texte).map((m) => points.slice(m.debut, m.fin).join("")), ["𐤀𐤁", "μῆνιν", "l'aube"]);
});
