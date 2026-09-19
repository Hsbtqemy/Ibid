import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import {
  concept, creer, renommer, promouvoir, affecter, retirer, passages, conceptsDe, origineDe,
} from "../../noyau/modele/concepts.ts";
import { PALETTE, libelle, conceptDeCouleur, appliquer, recenser } from "../../noyau/zotero/couleurs.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const unPassage = (db: ReturnType<typeof ouvrir>, texte = "un passage surligné") =>
  saisir(db, { texte, langue: "fr" }).passage;

describe("la couleur d'une annotation devient un tag", () => {
  test("elle produit un tag LIBRE, préfixé par son origine", (ctx) => {
    const db = monter(ctx);
    const passage = unPassage(db);
    appliquer(db, { passage, couleur: "#ffd400" });

    const tag = conceptDeCouleur(db, "#ffd400");
    assert.equal(tag.label, "zotero:jaune");
    // Libre, et c'est le cadrage : le sens d'une couleur est propre à chaque lecteur,
    // alors qu'une facette suppose un vocabulaire partagé.
    assert.equal(tag.nature, "free");
    assert.deepEqual(passages(db, tag.id), [passage]);
    assert.deepEqual(conceptsDe(db, passage).map((c) => c.label), ["zotero:jaune"]);
  });

  test("une couleur hors palette se range quand même, sous son code", (ctx) => {
    const db = monter(ctx);
    const passage = unPassage(db);
    // La palette de Zotero a déjà changé une fois. Ne pas savoir nommer une couleur ne
    // doit pas faire perdre l'information : ce serait le pire moment pour la jeter.
    assert.equal(libelle("#123456"), "zotero:#123456");
    appliquer(db, { passage, couleur: "#123456" });
    assert.deepEqual(conceptsDe(db, passage).map((c) => c.label), ["zotero:#123456"]);
    assert.ok(!PALETTE["#123456"]);
  });

  test("le tag se retrouve par son identifiant, même renommé et promu", (ctx) => {
    const db = monter(ctx);
    const premier = unPassage(db, "un premier surlignage");
    appliquer(db, { passage: premier, couleur: "#ffd400" });
    const tag = conceptDeCouleur(db, "#ffd400");

    // L'utilisateur s'approprie le tag : il le renomme et le range dans son thésaurus.
    const methode = promouvoir(db, creer(db, "méthode").id);
    renommer(db, tag.id, "à citer");
    promouvoir(db, tag.id, methode.id);

    const second = unPassage(db, "un second surlignage");
    appliquer(db, { passage: second, couleur: "#ffd400" });

    // Chercher par libellé aurait créé un second « zotero:jaune », et les affectations
    // se seraient dispersées entre deux tags qui désignent la même chose.
    assert.equal(conceptDeCouleur(db, "#ffd400").id, tag.id);
    assert.equal(concept(db, tag.id).label, "à citer");
    assert.equal(concept(db, tag.id).nature, "thesaurus");
    assert.deepEqual(passages(db, tag.id).sort(), [premier, second].sort());
    // Et la hiérarchie en hérite, comme pour n'importe quel nœud.
    assert.deepEqual(passages(db, methode.id).sort(), [premier, second].sort());
  });

  test("changer la couleur dans Zotero déplace le tag", (ctx) => {
    const db = monter(ctx);
    const passage = unPassage(db);
    appliquer(db, { passage, couleur: "#ffd400" });
    const effet = appliquer(db, { passage, couleur: "#ff6666", ancienne: "#ffd400" });

    assert.equal(effet.retire, conceptDeCouleur(db, "#ffd400").id);
    assert.equal(effet.pose, conceptDeCouleur(db, "#ff6666").id);
    assert.deepEqual(conceptsDe(db, passage).map((c) => c.label), ["zotero:rouge"]);
    // Le tag de l'ancienne couleur existe toujours : d'autres citations le portent
    // peut-être. Ce qui a changé, c'est cette affectation-ci.
    assert.equal(conceptDeCouleur(db, "#ffd400").label, "zotero:jaune");
  });

  test("un tag ajouté à la main survit au rafraîchissement", (ctx) => {
    const db = monter(ctx);
    const passage = unPassage(db);
    appliquer(db, { passage, couleur: "#ffd400" });
    const mien = creer(db, "mimèsis");
    affecter(db, passage, mien.id);

    appliquer(db, { passage, couleur: "#ff6666", ancienne: "#ffd400" });

    // C'est la case de la fiche : « une annotation modifiée dans Zotero met à jour sa
    // version sans effacer les tags ajoutés localement ».
    assert.deepEqual(conceptsDe(db, passage).map((c) => c.label).sort(),
                     ["mimèsis", "zotero:rouge"]);
  });

  test("le geste humain ne se laisse pas reprendre par un import", (ctx) => {
    const db = monter(ctx);
    const passage = unPassage(db);
    appliquer(db, { passage, couleur: "#ffd400" });
    const jaune = conceptDeCouleur(db, "#ffd400");
    assert.equal(origineDe(db, passage, jaune.id), "zotero");

    // L'utilisateur affecte à la main le tag que l'import avait posé : il le fait sien.
    affecter(db, passage, jaune.id);
    assert.equal(origineDe(db, passage, jaune.id), "manual");

    // Dès lors, changer la couleur côté Zotero ne le retire plus. Sans quoi un geste
    // humain se serait défait tout seul, et sans laisser de trace.
    appliquer(db, { passage, couleur: "#ff6666", ancienne: "#ffd400" });
    assert.deepEqual(conceptsDe(db, passage).map((c) => c.label).sort(),
                     ["zotero:jaune", "zotero:rouge"]);
    // Et l'inverse ne dégrade pas non plus : un import ne rend pas « venu de Zotero »
    // ce que la main a posé.
    appliquer(db, { passage, couleur: "#ffd400", ancienne: "#ff6666" });
    assert.equal(origineDe(db, passage, jaune.id), "manual");
  });

  test("retirer la couleur dans Zotero retire le tag, et rien d'autre", (ctx) => {
    const db = monter(ctx);
    const passage = unPassage(db);
    appliquer(db, { passage, couleur: "#ffd400" });
    const mien = creer(db, "mimèsis");
    affecter(db, passage, mien.id);

    // Le cas se produit d'un clic dans Zotero, et il n'était éprouvé nulle part : on
    // vérifiait le changement de couleur, jamais son retrait.
    const effet = appliquer(db, { passage, couleur: null, ancienne: "#ffd400" });
    assert.equal(effet.retire, conceptDeCouleur(db, "#ffd400").id);
    assert.equal(effet.pose, null);
    assert.deepEqual(conceptsDe(db, passage).map((c) => c.label), ["mimèsis"]);
  });

  test("une annotation sans couleur ne déclasse rien", (ctx) => {
    const db = monter(ctx);
    const passage = unPassage(db);
    const mien = creer(db, "mimèsis");
    affecter(db, passage, mien.id);

    const effet = appliquer(db, { passage, couleur: null });
    assert.deepEqual(effet, { pose: null, retire: null });
    assert.deepEqual(conceptsDe(db, passage).map((c) => c.label), ["mimèsis"]);
  });

  test("retirer borné à une origine ne touche pas à l'autre", (ctx) => {
    const db = monter(ctx);
    const passage = unPassage(db);
    const tag = creer(db, "posé à la main");
    affecter(db, passage, tag.id);

    assert.equal(retirer(db, passage, tag.id, { origine: "zotero" }), false,
                 "un import ne défait pas ce qu'il n'a pas fait");
    assert.equal(origineDe(db, passage, tag.id), "manual");
    // Sans borne, le retrait est celui de l'utilisateur, et rien ne lui résiste.
    assert.equal(retirer(db, passage, tag.id), true);
    assert.equal(origineDe(db, passage, tag.id), null);
  });

  test("le recensement dit où sont passées les couleurs", (ctx) => {
    const db = monter(ctx);
    const a = unPassage(db, "un surlignage jaune");
    const b = unPassage(db, "un autre surlignage jaune");
    const c = unPassage(db, "un surlignage rouge");
    for (const p of [a, b]) appliquer(db, { passage: p, couleur: "#ffd400" });
    appliquer(db, { passage: c, couleur: "#ff6666" });
    renommer(db, conceptDeCouleur(db, "#ffd400").id, "à citer");

    // Le libellé d'AUJOURD'HUI, pas celui que l'import avait posé : c'est la réponse à
    // « où sont passées mes couleurs ? », que la palette seule ne donne pas.
    assert.deepEqual(recenser(db).map((x) => [x.couleur, x.concept.label, x.passages]),
                     [["#ff6666", "zotero:rouge", 1], ["#ffd400", "à citer", 2]]);

    // Et ce que l'utilisateur a posé lui-même se distingue de ce que l'import a fait :
    // donner le seul total ferait passer son travail pour celui de la machine.
    const d = unPassage(db, "une citation taguée à la main");
    affecter(db, d, conceptDeCouleur(db, "#ffd400").id);
    const jaune = recenser(db).find((x) => x.couleur === "#ffd400")!;
    assert.deepEqual([jaune.passages, jaune.importees], [3, 2]);
  });

  test("deux couleurs ramenées au même tag ne s'annulent pas", (ctx) => {
    const db = monter(ctx);
    const passage = unPassage(db);
    // Le cas arrive sans malice : on renomme le tag du jaune « zotero:vert », puis le
    // vert s'importe pour la première fois et retrouve ce libellé.
    appliquer(db, { passage, couleur: "#ffd400" });
    const tag = conceptDeCouleur(db, "#ffd400");
    renommer(db, tag.id, "zotero:vert");
    assert.equal(conceptDeCouleur(db, "#5fb236").id, tag.id, "un seul tag pour les deux");

    // Passer du jaune au vert retire puis repose le MÊME tag. L'ordre des deux gestes
    // est ce qui sauve l'affectation : reposer d'abord et retirer ensuite la perdrait.
    const effet = appliquer(db, { passage, couleur: "#5fb236", ancienne: "#ffd400" });
    assert.equal(effet.retire, tag.id);
    assert.equal(effet.pose, tag.id);
    assert.deepEqual(conceptsDe(db, passage).map((c) => c.label), ["zotero:vert"]);
  });
});
