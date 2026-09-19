import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { creer, promouvoir, affecter, renommer as renommerTag, supprimer as supprimerTag }
  from "../../noyau/modele/concepts.ts";
import {
  enregistrer, recherches, recherche, parLibelle, renommer, supprimerRecherche, rejouer,
  Introuvable, SansCritere,
} from "../../noyau/recherche/sauvegardees.ts";
import { TexteIndicible } from "../../noyau/recherche/predicat.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("les recherches sauvegardées", () => {
  test("rejouée, elle intègre les citations ajoutées depuis", (ctx) => {
    const db = monter(ctx);
    const tag = creer(db, "mimèsis");
    const a = saisir(db, { texte: "une première citation", langue: "fr" });
    affecter(db, a.passage, tag.id);
    const r = enregistrer(db, "mes citations sur la mimèsis", { concepts: [tag.id] });
    assert.equal(rejouer(db, r.id).total, 1);

    const b = saisir(db, { texte: "une citation lue depuis", langue: "fr" });
    affecter(db, b.passage, tag.id);

    // C'est une QUESTION qu'on conserve, pas une réponse. Une liste figée cesserait
    // d'être vraie sans cesser d'être affichée.
    assert.equal(rejouer(db, r.id).total, 2);
  });

  test("elle survit au renommage d'un tag qu'elle utilise", (ctx) => {
    const db = monter(ctx);
    const tag = creer(db, "mimèsis");
    const { passage } = saisir(db, { texte: "une citation", langue: "fr" });
    affecter(db, passage, tag.id);
    const r = enregistrer(db, "sur la mimèsis", { concepts: [tag.id] });

    renommerTag(db, tag.id, "imitation");
    promouvoir(db, tag.id);

    // Par construction, et non par précaution : le prédicat référence un identifiant.
    // Stockée en toutes lettres — « tag:mimèsis » —, elle serait morte ici, en silence.
    const rejoue = rejouer(db, r.id);
    assert.equal(rejoue.total, 1);
    assert.equal(rejoue.avertissement, null);
  });

  test("elle dit quand elle désigne ce qui n'existe plus", (ctx) => {
    const db = monter(ctx);
    const tag = creer(db, "mimèsis");
    const { passage } = saisir(db, { texte: "une citation", langue: "fr" });
    affecter(db, passage, tag.id);
    const r = enregistrer(db, "sur la mimèsis", { concepts: [tag.id] });

    supprimerTag(db, tag.id);

    // La liste ne se contente pas de rétrécir : elle répond à une question amputée, et
    // le taire la donnerait pour entière. C'est l'invariant 7 pris par l'autre bout.
    const rejoue = rejouer(db, r.id);
    assert.equal(rejoue.total, 0);
    assert.match(rejoue.avertissement ?? "", /ne connaît plus/);
    assert.match(rejoue.avertissement ?? "", new RegExp(tag.id));
  });

  test("l'affiner ne change pas son identité", (ctx) => {
    const db = monter(ctx);
    const tag = creer(db, "mimèsis");
    const a = enregistrer(db, "mon chantier", { concepts: [tag.id] }, { note: "pour le chapitre II" });
    // On affine une recherche des dizaines de fois avant qu'elle soit juste ; ce qui
    // pointe vers elle doit continuer de pointer vers elle.
    const b = enregistrer(db, "  mon chantier  ", { concepts: [tag.id], langues: ["fr"] });
    assert.equal(b.id, a.id);
    assert.deepEqual(b.predicat, { concepts: [tag.id], langues: ["fr"] });
    assert.equal(b.note, "pour le chapitre II", "la note posée d'abord n'est pas écrasée");
    assert.equal(recherches(db).length, 1);
  });

  test("une recherche sans critère est refusée à l'enregistrement", (ctx) => {
    const db = monter(ctx);
    // La refuser ici évite de la retrouver dans six mois en train de rendre la base
    // entière sous couleur de sélection.
    assert.throws(() => enregistrer(db, "tout", {}), SansCritere);
    assert.throws(() => enregistrer(db, "   ", { langues: ["fr"] }), SansCritere);
    // Un texte qui ne se cherche pas non plus : enregistré, il élargirait la liste à
    // chaque rejeu, sans que rien ne le dise.
    assert.throws(() => enregistrer(db, "les tirets", { texte: "—", langues: ["fr"] }),
                  TexteIndicible);
    assert.equal(recherches(db).length, 0);
  });

  test("elles s'ordonnent selon la langue, et se retrouvent par leur libellé", (ctx) => {
    const db = monter(ctx);
    for (const l of ["zèbres", "étude du style", "Antiquité tardive"])
      enregistrer(db, l, { langues: ["fr"] });
    assert.deepEqual(recherches(db, "fr").map((r) => r.label),
                     ["Antiquité tardive", "étude du style", "zèbres"]);
    assert.equal(parLibelle(db, " zèbres ")?.label, "zèbres");
    assert.equal(parLibelle(db, "rien de tel"), null);
  });

  test("elle se renomme et se supprime, sans toucher à une citation", (ctx) => {
    const db = monter(ctx);
    const tag = creer(db, "mimèsis");
    const { passage } = saisir(db, { texte: "une citation", langue: "fr" });
    affecter(db, passage, tag.id);
    const r = enregistrer(db, "brouillon", { concepts: [tag.id] });

    assert.equal(renommer(db, r.id, "chapitre II").label, "chapitre II");
    assert.equal(recherche(db, r.id).predicat.concepts?.[0], tag.id);

    supprimerRecherche(db, r.id);
    assert.throws(() => recherche(db, r.id), Introuvable);
    assert.throws(() => rejouer(db, r.id), Introuvable);
    // Ce qu'elle désignait est intact : une question qu'on jette n'emporte pas ses
    // réponses.
    assert.equal(db.prepare("SELECT count(*) n FROM passage_concept").get()!.n, 1);
  });
});
