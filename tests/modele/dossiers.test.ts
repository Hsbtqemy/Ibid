// MOD — les dossiers, éprouvés : le schéma validé le 14 décembre, et ce que le noyau en
// fait. Chaque essai dit la règle qu'il tient ; la plupart viennent de `concepts.ts`, dont
// les dossiers reprennent l'héritage, et du piège propre aux dossiers : un libellé n'est
// unique qu'entre frères.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer, lireMigrations } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import { supprimer as supprimerCitation } from "../../noyau/modele/supprimer.ts";
import { chercher, DossiersContradictoires } from "../../noyau/recherche/chercher.ts";
import { lire as lirePredicat, normaliser } from "../../noyau/recherche/predicat.ts";
import { sauvegarder, restaurer, TABLES } from "../../noyau/modele/sauvegarde.ts";
import {
  creer, renommer, deplacer, supprimer, ranger, rangerTous, sortir, passages, dossiersDe,
  arbre, total, nonClasses, designerDossier, chemin, ancetres, descendants,
  Introuvable, DejaPris, CycleRefuse, DossierPorteur,
} from "../../noyau/modele/dossiers.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Platon › République › Livre VII, Platon › Lois › Livre VII, et trois citations. */
const corpus = (db: ReturnType<typeof ouvrir>) => {
  const platon = creer(db, "Platon");
  const rep = creer(db, "République", { parent: platon.id });
  const rep7 = creer(db, "Livre VII", { parent: rep.id });
  const lois = creer(db, "Lois", { parent: platon.id });
  const lois7 = creer(db, "Livre VII", { parent: lois.id });
  const a = saisir(db, { texte: "la caverne", langue: "fr" });
  const b = saisir(db, { texte: "le soleil", langue: "fr" });
  const c = saisir(db, { texte: "une citation sans dossier", langue: "fr" });
  return { platon, rep, rep7, lois, lois7, a, b, c };
};

describe("le schéma des dossiers", () => {
  test("deux dossiers de même nom sont permis sous deux parents, refusés sous un seul", (ctx) => {
    const db = monter(ctx);
    const { rep7, lois7, rep } = corpus(db);
    assert.notEqual(rep7.id, lois7.id, "« Livre VII » de la République n'est pas celui des Lois");
    // Créer deux fois rend le même : la création est idempotente, comme un tag.
    assert.equal(creer(db, "Livre VII", { parent: rep.id }).id, rep7.id);
    assert.throws(() => db.prepare(
      "INSERT INTO folder (id, parent_id, label, sort_label) VALUES ('x', ?, 'Livre VII', 'Livre VII')")
      .run(rep.id), /UNIQUE/);
  });

  test("à la racine aussi, malgré le NULL que la contrainte UNIQUE tient pour distinct", (ctx) => {
    const db = monter(ctx);
    creer(db, "Platon");
    assert.throws(() => db.prepare(
      "INSERT INTO folder (id, parent_id, label, sort_label) VALUES ('x', NULL, 'Platon', 'Platon')")
      .run(), /UNIQUE/, "deux « Platon » à la racine seraient deux dossiers que rien ne distingue");
  });

  test("supprimer un passage le retire de ses dossiers ; supprimer un dossier ne supprime aucun passage", (ctx) => {
    const db = monter(ctx);
    const { rep7, lois7, a } = corpus(db);
    ranger(db, a.passage, rep7.id);
    ranger(db, a.passage, lois7.id);
    supprimer(db, lois7.id, { ecrire: true });
    assert.ok(db.prepare("SELECT 1 FROM passage WHERE id = ?").get(a.passage), "la citation reste");
    assert.deepEqual(dossiersDe(db, a.passage).map((n) => n.id), [rep7.id]);
    db.prepare("DELETE FROM passage WHERE id = ?").run(a.passage);
    assert.equal(passages(db, rep7.id).length, 0);
  });

  test("la migration s'applique sur une base d'avant les dossiers sans rien toucher d'autre", (ctx) => {
    const db = ouvrir(":memory:");
    ctx.after(() => db.close());
    migrer(db, lireMigrations().filter((m) => m.id < "026"));
    const avant = saisir(db, { texte: "une citation d'avant", langue: "fr" });
    migrer(db);
    assert.equal(nonClasses(db), 1, "elle est non classée, et pas perdue");
    assert.ok(db.prepare("SELECT 1 FROM passage WHERE id = ?").get(avant.passage));
  });
});

describe("l'arbre et ses comptes", () => {
  test("le compte avec les sous-dossiers compte chaque citation une fois", (ctx) => {
    const db = monter(ctx);
    const { platon, rep, rep7, lois7, a, b } = corpus(db);
    ranger(db, a.passage, rep7.id);
    ranger(db, a.passage, lois7.id); // la même, dans deux branches
    ranger(db, b.passage, platon.id);
    const n = new Map(arbre(db).map((x) => [x.id, x]));
    assert.equal(n.get(platon.id)!.citations, 1, "ici : le soleil");
    assert.equal(n.get(platon.id)!.avecSousDossiers, 2, "la caverne n'est comptée qu'une fois");
    assert.equal(n.get(rep.id)!.citations, 0);
    assert.equal(n.get(rep.id)!.avecSousDossiers, 1);
    // Le compte affiché est celui qu'un clic rend : l'arbre et la liste concordent.
    for (const x of arbre(db)) {
      assert.equal(passages(db, x.id).length, x.avecSousDossiers, x.chemin.join(" › "));
      assert.equal(passages(db, x.id, { strict: true }).length, x.citations, x.chemin.join(" › "));
    }
  });

  test("l'arbre se lit dans l'ordre : chaque dossier suivi des siens, les frères par ordre alphabétique", (ctx) => {
    const db = monter(ctx);
    corpus(db);
    creer(db, "Épictète");
    creer(db, "Zénon");
    // « Épictète » avant « Platon » et « Zénon » : un ORDER BY binaire le mettrait après.
    assert.deepEqual(arbre(db).map((n) => `${"·".repeat(n.profondeur)}${n.label}`),
      ["Épictète", "Platon", "·Lois", "··Livre VII", "·République", "··Livre VII", "Zénon"]);
    assert.deepEqual(arbre(db).find((n) => n.profondeur === 2)!.chemin, ["Platon", "Lois", "Livre VII"]);
  });

  test("toute la base et les non classées se comptent en citations, la même unité que la liste", (ctx) => {
    const db = monter(ctx);
    const { rep7, a, b } = corpus(db);
    // Une traduction ne fait pas une seconde citation : c'est le passage qu'on range.
    versionner(db, { passage: a.passage, texte: "the cave", langue: "en", role: "translation" });
    ranger(db, a.passage, rep7.id);
    assert.equal(total(db), 3);
    assert.equal(nonClasses(db), 2);
    ranger(db, b.passage, rep7.id);
    assert.equal(nonClasses(db), 1);
    assert.deepEqual(dossiersDe(db, a.passage).map((n) => n.chemin.join(" › ")),
                     ["Platon › République › Livre VII"]);
  });
});

describe("ranger, sortir", () => {
  test("ranger est idempotent, et sortir ne sort que de ce dossier-là", (ctx) => {
    const db = monter(ctx);
    const { rep7, lois7, a } = corpus(db);
    assert.equal(ranger(db, a.passage, rep7.id), true);
    assert.equal(ranger(db, a.passage, rep7.id), false, "déjà là : rien de neuf");
    ranger(db, a.passage, lois7.id);
    assert.equal(sortir(db, a.passage, lois7.id), true);
    assert.equal(sortir(db, a.passage, lois7.id), false, "elle n'y était plus");
    assert.deepEqual(dossiersDe(db, a.passage).map((n) => n.id), [rep7.id]);
  });

  test("ranger plusieurs citations est tout ou rien", (ctx) => {
    const db = monter(ctx);
    const { rep7, a, b } = corpus(db);
    assert.throws(() => rangerTous(db, [a.passage, "inconnu", b.passage], rep7.id), Introuvable);
    assert.equal(passages(db, rep7.id).length, 0, "un passage inconnu au milieu n'en laisse aucun rangé");
    assert.equal(rangerTous(db, [a.passage, b.passage], rep7.id), 2);
  });

  test("supprimer une citation annonce les dossiers dont elle sortirait", (ctx) => {
    const db = monter(ctx);
    const { rep7, lois7, a } = corpus(db);
    ranger(db, a.passage, rep7.id);
    ranger(db, a.passage, lois7.id);
    assert.equal(supprimerCitation(db, a.version).dossiers, 2);
  });
});

describe("renommer, déplacer, supprimer", () => {
  test("renommer et déplacer ne touchent pas à ce qu'il contient", (ctx) => {
    const db = monter(ctx);
    const { platon, rep, rep7, a } = corpus(db);
    ranger(db, a.passage, rep7.id);
    renommer(db, rep.id, "La République", "République, La");
    deplacer(db, rep.id, null);
    assert.deepEqual(chemin(db, rep7.id), ["La République", "Livre VII"]);
    assert.deepEqual(passages(db, rep.id), [a.passage], "le contenu a suivi");
    assert.equal(passages(db, platon.id).length, 0, "et l'ancien parent ne l'hérite plus");
    // La forme à trier délibérée survit à un renommage qui ne la redonne pas.
    assert.equal(renommer(db, rep.id, "La Politeia").sortLabel, "République, La");
  });

  test("déplacer refuse la boucle et le frère de même nom", (ctx) => {
    const db = monter(ctx);
    const { platon, rep, rep7, lois } = corpus(db);
    assert.throws(() => deplacer(db, platon.id, rep7.id), CycleRefuse);
    assert.throws(() => deplacer(db, rep.id, rep.id), CycleRefuse);
    // Les deux « Livre VII » ne peuvent pas se retrouver frères.
    const l7 = arbre(db).find((n) => n.parent === lois.id)!;
    assert.throws(() => deplacer(db, l7.id, rep.id), DejaPris);
    assert.throws(() => renommer(db, rep.id, "Lois"), DejaPris);
    assert.deepEqual(ancetres(db, rep7.id), [rep.id, platon.id]);
    assert.equal(descendants(db, platon.id).length, 5);
  });

  test("supprimer annonce d'abord, et refuse un dossier qui en porte d'autres", (ctx) => {
    const db = monter(ctx);
    const { platon, rep7, a } = corpus(db);
    ranger(db, a.passage, platon.id);
    const annonce = supprimer(db, platon.id);
    assert.deepEqual([annonce.citations, annonce.sousDossiers, annonce.ecrit], [1, 2, false]);
    assert.ok(db.prepare("SELECT 1 FROM folder WHERE id = ?").get(platon.id), "l'annonce n'écrit rien");
    assert.throws(() => supprimer(db, platon.id, { ecrire: true }), DossierPorteur);
    const fait = supprimer(db, rep7.id, { ecrire: true });
    assert.equal(fait.ecrit, true);
  });
});

describe("désigner un dossier", () => {
  test("par le chemin, sa fin, le libellé seul s'il est unique, ou un fragment", (ctx) => {
    const db = monter(ctx);
    const { platon, rep, rep7, lois7 } = corpus(db);
    assert.equal(designerDossier(db, "Platon › République › Livre VII").id, rep7.id);
    assert.equal(designerDossier(db, "Lois > Livre VII").id, lois7.id, "la fin du chemin suffit");
    assert.equal(designerDossier(db, "République").id, rep.id);
    assert.equal(designerDossier(db, "plat").id, platon.id);
    assert.equal(designerDossier(db, rep7.id).id, rep7.id);
  });

  test("deux candidats refusent en se nommant par leur chemin", (ctx) => {
    const db = monter(ctx);
    corpus(db);
    assert.throws(() => designerDossier(db, "Livre VII"),
      (e: Error) => e instanceof Introuvable && /Platon › Lois › Livre VII/.test(e.message)
        && /Platon › République › Livre VII/.test(e.message));
    assert.throws(() => designerDossier(db, ""), Introuvable);
    assert.throws(() => designerDossier(db, "Aristote"), Introuvable);
  });
});

describe("chercher par dossier", () => {
  test("les sous-dossiers sont compris par défaut, et l'autre réponse se demande", (ctx) => {
    const db = monter(ctx);
    const { platon, rep7, a, b } = corpus(db);
    ranger(db, a.passage, rep7.id);
    ranger(db, b.passage, platon.id);
    const avec = chercher(db, { dossiers: [platon.id] });
    assert.equal(avec.total, 2);
    const ici = chercher(db, { dossiers: [platon.id], dossiersStricts: true });
    assert.deepEqual(ici.trouvailles.map((t) => t.passage), [b.passage]);
    // Et le compte de l'arbre est celui que la recherche rend.
    assert.equal(arbre(db).find((n) => n.id === platon.id)!.avecSousDossiers, avec.total);
  });

  test("« non classées » rend ce qui n'est dans aucun dossier, et ne se combine pas avec un dossier", (ctx) => {
    const db = monter(ctx);
    const { platon, rep7, a, c } = corpus(db);
    ranger(db, a.passage, rep7.id);
    const r = chercher(db, { nonClasses: true, texte: "citation" });
    assert.deepEqual(r.trouvailles.map((t) => t.passage), [c.passage]);
    assert.equal(chercher(db, { nonClasses: true }).total, nonClasses(db));
    assert.throws(() => chercher(db, { nonClasses: true, dossiers: [platon.id] }), DossiersContradictoires);
  });

  test("un dossier supprimé depuis s'annonce, au lieu de rendre une liste vide prise pour un fait", (ctx) => {
    const db = monter(ctx);
    const { rep7, a } = corpus(db);
    ranger(db, a.passage, rep7.id);
    supprimer(db, rep7.id, { ecrire: true });
    const r = chercher(db, { dossiers: [rep7.id] });
    assert.equal(r.total, 0);
    assert.match(r.avertissement ?? "", /dossier/);
  });

  test("le prédicat garde ses dossiers à l'enregistrement et à la relecture", () => {
    const p = normaliser({ dossiers: [" b ", "a", "a"], dossiersStricts: true, nonClasses: false });
    assert.deepEqual(p, { dossiers: ["a", "b"], dossiersStricts: true });
    assert.deepEqual(lirePredicat(JSON.stringify(p)), p);
    assert.deepEqual(normaliser({ dossiersStricts: true }), {}, "sans dossier, « strict » ne qualifie rien");
    assert.throws(() => lirePredicat('{"nonClasses":"oui"}'), TypeError);
  });
});

describe("la sauvegarde", () => {
  test("un dossier déplacé sous un plus jeune fait l'aller-retour", (ctx) => {
    const db = monter(ctx);
    const vieux = creer(db, "Vieux");
    const jeune = creer(db, "Jeune");
    // L'enfant est inséré AVANT son parent : `SELECT *` le sortirait en premier, et la
    // restauration échouerait sur sa clé étrangère.
    deplacer(db, vieux.id, jeune.id);
    const { passage } = saisir(db, { texte: "rangée", langue: "fr" });
    ranger(db, passage, vieux.id);
    assert.ok(TABLES.includes("folder") && TABLES.includes("folder_passage"));

    const cible = monter(ctx);
    restaurer(cible, sauvegarder(db));
    assert.deepEqual(chemin(cible, vieux.id), ["Jeune", "Vieux"]);
    assert.deepEqual(passages(cible, jeune.id), [passage]);
  });
});
