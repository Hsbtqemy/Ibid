// MEM-1 — poser des cartes.
//
// L'arbitrage : les deux, et c'est le mode qui décide. Ce qui se déduit de la citation se
// pose par lot ; ce qui se décide se pose un par un. Les essais portent donc sur deux
// choses différentes — qu'un lot ne déborde pas, et qu'une proposition de masque tienne
// dans les trois langues du domaine.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { DatabaseSync } from "node:sqlite";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { ulid } from "../../noyau/modele/id.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { compterDues, verifierMasque, creerCloze } from "../../noyau/memo/cartes.ts";
import { presenter, trouer } from "../../noyau/memo/seance.ts";
import { profil } from "../../noyau/rendu/profils.ts";
import {
  parLot, proposerMasque, lireTrous, versionsCitees, LotImpossible,
} from "../../noyau/memo/creation.ts";

const T0 = new Date("2026-09-19T09:00:00.000Z");
const FRANCAIS = profil("francais");

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Une collection de trois usages : deux citations situées, une orpheline. */
function collection(db: DatabaseSync) {
  const col = creerCollection(db, "chapitre II");
  const versions: string[] = [];
  for (const [libelle, systeme, debut] of [
    ["Rép. 514a", "stephanus", [514, 1]], ["DK 28 B3", "diels-kranz", [28, 3]],
  ] as const) {
    const { passage, version } = saisir(db, {
      texte: `le texte de ${libelle}`, langue: "fr", locator: "76", typeLocator: "page",
      adresse: { systeme, libelle, debut: [...debut] },
    });
    citer(db, { collection: col.id, passage, claim: `ce que ${libelle} établit`,
                versions: [version] });
    versions.push(version);
  }
  const orpheline = saisir(db, { texte: "une phrase sans source", langue: "fr" });
  citer(db, { collection: col.id, passage: orpheline.passage });
  return { col: col.id, versions, orpheline: orpheline.version };
}

describe("un lot annonce avant d'écrire", () => {
  test("sans --ecrire, rien n'est posé", (ctx) => {
    const db = neuve(ctx);
    const { col } = collection(db);
    const vu = parLot(db, "quote_to_source", col, { maintenant: T0 });
    assert.equal(vu.aPoser.length, 2);
    assert.equal(vu.ecrit, false);
    assert.equal(compterDues(db, T0), 0, "l'annonce n'écrit rien");
  });

  test("une citation à qui le mode ne s'applique pas est comptée hors sujet", (ctx) => {
    // Et pas silencieusement sautée : un lot qui pose deux cartes là où on en attendait
    // trois doit dire pourquoi, ou on le croit cassé.
    const db = neuve(ctx);
    const { col } = collection(db);
    const vu = parLot(db, "quote_to_source", col, { maintenant: T0 });
    assert.equal(vu.horsSujet, 1);
    assert.equal(vu.deja, 0);
  });

  test("rejouer un lot ne double rien, et le dit", (ctx) => {
    const db = neuve(ctx);
    const { col } = collection(db);
    parLot(db, "quote_to_source", col, { ecrire: true, maintenant: T0 });
    const second = parLot(db, "quote_to_source", col, { ecrire: true, maintenant: T0 });
    assert.deepEqual(second.aPoser, []);
    assert.equal(second.deja, 2);
    assert.equal(compterDues(db, T0), 2);
  });

  test("les deux sens de la source sont deux lots", (ctx) => {
    const db = neuve(ctx);
    const { col } = collection(db);
    parLot(db, "quote_to_source", col, { ecrire: true, maintenant: T0 });
    parLot(db, "source_to_quote", col, { ecrire: true, maintenant: T0 });
    assert.equal(compterDues(db, T0, "quote_to_source"), 2);
    assert.equal(compterDues(db, T0, "source_to_quote"), 2);
  });

  test("un lot de thèmes ne prend que les usages qui en formulent un", (ctx) => {
    const db = neuve(ctx);
    const { col } = collection(db);
    const vu = parLot(db, "claim_to_quote", col, { ecrire: true, maintenant: T0 });
    assert.equal(vu.aPoser.length, 2, "l'usage sans thème n'en est pas");
    assert.equal(compterDues(db, T0, "claim_to_quote"), 2);
  });

  test("tout ce qu'un lot pose se présente", (ctx) => {
    // Le lien qui compte : poser en masse ne doit pas fabriquer une carte dont le verso
    // est vide. C'est la même règle que `modesPossibles`, et elle est ici aussi.
    const db = neuve(ctx);
    const { col } = collection(db);
    for (const mode of ["quote_to_source", "source_to_quote", "claim_to_quote"] as const)
      parLot(db, mode, col, { ecrire: true, maintenant: T0 });
    for (const carte of ["quote_to_source", "source_to_quote", "claim_to_quote"]
      .flatMap((m) => db.prepare("SELECT id FROM card WHERE mode = ?").all(m)
        .map((l) => String((l as { id: unknown }).id)))) {
      const p = presenter(db, carte, FRANCAIS);
      assert.ok(p.recto.length && p.verso.length, `${carte} : une face est vide`);
    }
  });

  test("les deux modes qui se décident refusent le lot, et disent pourquoi", (ctx) => {
    const db = neuve(ctx);
    const { col } = collection(db);
    assert.throws(() => parLot(db, "cloze", col), 
                  (e: unknown) => e instanceof LotImpossible && /un par un/.test(String(e)));
    assert.throws(() => parLot(db, "version_confrontation", col),
                  (e: unknown) => e instanceof LotImpossible && /trois couples/.test(String(e)));
  });

  test("un lot cite ce que la collection cite, et rien d'autre", (ctx) => {
    // Un usage qui ne nomme aucune version retombe sur le texte de base — la règle du
    // rendu et de la présentation. Une troisième règle ici poserait des cartes sur des
    // textes que la collection ne cite pas.
    const db = neuve(ctx);
    const { passage, version } = saisir(db, { texte: "le grec", langue: "grc" });
    const autre = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw,
                                          authority, origin) VALUES (?,?,'translation','fr',
                                          'la traduction','own','manual')`).run(autre, passage);
    const col = creerCollection(db, "essai");
    citer(db, { collection: col.id, passage });
    assert.deepEqual(versionsCitees(db, col.id), [version],
                     "sans version nommée, c'est le texte de base et lui seul");
  });
});

describe("la proposition de masque", () => {
  const mots = (texte: string) =>
    proposerMasque(texte).map((t) => [...texte].slice(t.debut, t.fin).join(""));

  test("elle propose les mots longs, dans les trois langues du domaine", () => {
    // Pas de dictionnaire, pas de liste de mots vides : la longueur suffit là où le
    // domaine va. « le », « τὸ », « γὰρ », « in », « ad » sont courts ; ce qui porte le
    // sens est long.
    assert.deepEqual(mots("τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι"), ["νοεῖν"]);
    assert.deepEqual(mots("de gustibus et coloribus non est disputandum"), ["disputandum"]);
    assert.deepEqual(mots("le doute est le commencement de la sagesse"), ["commencement"]);
  });

  test("elle ne propose jamais deux mots voisins", () => {
    // Un texte troué à ce point-là ne se restitue plus, il se devine.
    const texte = "constitution démocratique fondamentale et souveraineté populaire absolue "
      + "dans la république athénienne classique et tardive aussi";
    const trous = proposerMasque(texte, 0.5);
    for (let i = 1; i < trous.length; i++) {
      const entre = [...texte].slice(trous[i - 1]!.fin, trous[i]!.debut).join("");
      assert.match(entre, /\p{L}/u, `rien entre deux trous : « ${entre} »`);
    }
  });

  test("elle ne propose rien d'impossible : le masque qu'elle rend est valide", (ctx) => {
    const db = neuve(ctx);
    for (const texte of [
      "τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι",
      "Qui suis-je? Un homme: rien de plus.",
      "𝔄 dit : penser et être, c'est la même chose",
      "a b c",
      "incompréhensiblement",
    ]) {
      const trous = proposerMasque(texte);
      // Une proposition VIDE est une réponse légitime — « aucun mot assez long » — et
      // c'est à l'appelant de le dire plutôt que de poser une carte sans trou.
      if (!trous.length) continue;
      assert.doesNotThrow(() => verifierMasque(trous, texte), `masque invalide pour « ${texte} »`);
      const { version } = saisir(db, { texte, langue: "fr" });
      assert.doesNotThrow(() => creerCloze(db, version, trous, T0));
    }
  });

  test("elle compte en points de code, comme les masques", () => {
    // Un caractère hors du plan de base décale tous les index JavaScript d'un cran. Si
    // la proposition comptait en UTF-16, le trou tomberait à côté — et la carte
    // interrogerait le mauvais mot sans que rien ne le dise.
    const texte = "𝔄 dit : penser et être, c'est la même chose";
    assert.equal([...texte].length, texte.length - 1);
    for (const t of proposerMasque(texte)) {
      const mot = [...texte].slice(t.debut, t.fin).join("");
      assert.match(mot, /^[\p{L}\p{M}\p{N}'’-]+$/u, `« ${mot} » n'est pas un mot entier`);
    }
  });

  test("elle est reproductible : deux appels donnent le même masque", () => {
    const texte = "constitution démocratique fondamentale et souveraineté populaire";
    assert.deepEqual(proposerMasque(texte), proposerMasque(texte));
  });

  test("un texte sans mot assez long ne propose rien plutôt que n'importe quoi", () => {
    assert.deepEqual(proposerMasque("a b c d e f g"), []);
  });

  test("le masque proposé se relit tel quel dans le texte troué", () => {
    const texte = "le doute est le commencement de la sagesse";
    const { troue, reponses } = trouer(texte, proposerMasque(texte));
    assert.deepEqual(reponses, ["commencement"]);
    assert.equal(troue, "le doute est le […] de la sagesse");
  });
});

describe("les bornes écrites à la main", () => {
  test("elles se lisent, et se refusent lisiblement", () => {
    assert.deepEqual(lireTrous("23-27,40-45"), [{ debut: 23, fin: 27 }, { debut: 40, fin: 45 }]);
    assert.deepEqual(lireTrous(" 3 - 9 "), [{ debut: 3, fin: 9 }]);
    for (const faux of ["", "23", "23-", "a-b", "23:27", "23–27"])
      assert.throws(() => lireTrous(faux), LotImpossible, `« ${faux} » accepté à tort`);
  });
});
