// MEM-1 — les cartes contre la base réelle.
//
// L'arbitrage de l'ancrage a été pris pour que la base puisse EXIGER quelque chose ; ce
// fichier vérifie qu'elle l'exige vraiment, et pas seulement que le code sait écrire des
// lignes cohérentes quand on le lui demande gentiment. Trois contrôles portent tout le
// reste : la base refuse une liaison au mauvais mode, elle périme un masque sans
// l'aide de la commande de correction, et une citation supprimée emporte ses cartes
// sans emporter leur journal.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { DatabaseSync } from "node:sqlite";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { corriger } from "../../noyau/modele/corriger.ts";
import { supprimer } from "../../noyau/modele/supprimer.ts";
import { ulid } from "../../noyau/modele/id.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { plier, REGLE_VERSION } from "../../noyau/typo/regles.ts";
import {
  creerCloze, creerClaim, creerSource, creerConfrontation, lire, dues, compterDues,
  repondre, suspendre, reprendre, refaireMasque, masque, verifierMasque, empreinte,
  cartesSansAncrage, MasqueInvalide, MasqueAReprendre, Introuvable, CarteSansAncrage,
} from "../../noyau/memo/cartes.ts";
import { ENCORE, BIEN, FACILE, NoteInconnue, type Note } from "../../noyau/memo/fsrs.ts";
import { sauvegarder, restaurer } from "../../noyau/modele/sauvegarde.ts";

const T0 = new Date("2026-09-19T09:00:00.000Z");
const JOUR = 86_400_000;
const plus = (j: number) => new Date(T0.getTime() + j * JOUR);

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const TEXTE = "τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι";

/** Un passage avec deux versions. Pas d'usage : une version citée ne se supprime pas,
 *  et l'un des essais a justement besoin d'en supprimer une. */
function passageNu(db: DatabaseSync, texte = TEXTE) {
  const { passage, version } = saisir(db, { texte, langue: "grc" });
  const autre = ulid();
  const traduit = "car c'est le même, penser et être";
  db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw,
                                        authority, origin, is_base)
              VALUES (?,?,'translation','fr',?,'own','manual',0)`)
    .run(autre, passage, traduit);
  db.prepare("INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)")
    .run(autre, plier(traduit), REGLE_VERSION);
  return { passage, version, autre };
}

describe("ce que la base exige d'une carte", () => {
  test("une liaison ne se pose pas sur une carte d'un autre mode", (ctx) => {
    // LE contrôle que l'arbitrage a acheté. Sans la clé étrangère composée sur
    // `(card_id, mode)`, cette ligne passerait, et on aurait une carte « trous » qui
    // interroge un thème.
    const db = neuve(ctx);
    const { version, passage } = passageNu(db);
    const carte = creerCloze(db, version, [{ debut: 0, fin: 3 }], T0);
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage, claim: "un thème" });
    assert.throws(
      () => db.prepare("INSERT INTO card_claim (card_id, mode, use_id) VALUES (?, 'claim_to_quote', ?)")
        .run(carte, u.id),
      /FOREIGN KEY constraint failed/);
  });

  test("un mode inconnu est refusé par la base, pas ignoré", (ctx) => {
    const db = neuve(ctx);
    assert.throws(
      () => db.prepare("INSERT INTO card (id, mode, due_at) VALUES (?, 'devinette', ?)")
        .run(ulid(), T0.toISOString()),
      /CHECK constraint failed/);
  });

  test("un état FSRS incohérent est refusé", (ctx) => {
    const db = neuve(ctx);
    // Une carte en révision qui garde un palier court, et une difficulté hors de [1, 10] :
    // deux formes que l'ordonnanceur ne produit jamais, et que rien n'empêchait d'écrire.
    for (const [sql, args] of [
      ["INSERT INTO card (id, mode, state, step, due_at) VALUES (?,'cloze','review',1,?)",
       [ulid(), T0.toISOString()]],
      ["INSERT INTO card (id, mode, stability, difficulty, due_at) VALUES (?,'cloze',5.0,42.0,?)",
       [ulid(), T0.toISOString()]],
      ["INSERT INTO card (id, mode, stability, due_at) VALUES (?,'cloze',5.0,?)",
       [ulid(), T0.toISOString()]],
    ] as Array<[string, string[]]>)
      assert.throws(() => db.prepare(sql).run(...args), /CHECK constraint failed/);
  });

  test("une confrontation ne franchit pas la frontière du passage", (ctx) => {
    const db = neuve(ctx);
    const a = passageNu(db);
    const b = passageNu(db, "ἓν πάντα εἶναι");
    assert.throws(() => creerConfrontation(db, a.version, b.version, T0), Introuvable);
    // Et le refus tient aussi contre une écriture directe : c'est la clé composée.
    assert.throws(
      () => db.prepare(`INSERT INTO card_confrontation
                        (card_id, mode, passage_id, version_a_id, version_b_id)
                        VALUES (?, 'version_confrontation', ?, ?, ?)`)
        .run(ulid(), a.passage, a.version, b.version),
      /FOREIGN KEY constraint failed/);
  });

  test("aucune carte ne reste sans ancrage", (ctx) => {
    const db = neuve(ctx);
    const { version, autre, passage } = passageNu(db);
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage, claim: "un thème" });
    creerCloze(db, version, [{ debut: 0, fin: 3 }], T0);
    creerClaim(db, u.id, T0);
    creerSource(db, version, "quote_to_source", T0);
    creerSource(db, version, "source_to_quote", T0);
    creerConfrontation(db, version, autre, T0);
    assert.deepEqual(cartesSansAncrage(db), []);
    assert.equal(compterDues(db, T0), 5);
  });
});

describe("le masque et sa péremption", () => {
  test("une correction périme le masque, et c'est la base qui le pose", (ctx) => {
    // Écrit en SQL NU, exprès : si l'essai passait par `corriger`, il prouverait que la
    // commande pense à suspendre, pas que la base l'impose. C'est toute la différence
    // entre une garantie et une habitude.
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerCloze(db, version, [{ debut: 7, fin: 12 }], T0);
    assert.equal(lire(db, carte).suspendue, null);

    db.prepare("UPDATE text_version SET text_raw = ? WHERE id = ?")
      .run(`${TEXTE} (corrigé)`, version);

    const fiche = lire(db, carte);
    assert.equal(fiche.suspendue?.raison, "mask_stale");
    assert.deepEqual(dues(db, plus(30), 10), []);
    assert.equal(compterDues(db, plus(30)), 0);
  });

  test("et par la commande de correction aussi, évidemment", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerCloze(db, version, [{ debut: 7, fin: 12 }], T0);
    corriger(db, version, `${TEXTE} τε`);
    assert.equal(lire(db, carte).suspendue?.raison, "mask_stale");
  });

  test("l'empreinte dément, même si le déclencheur a été contourné", (ctx) => {
    // La ceinture ET les bretelles, et ce n'est pas de la redondance : le déclencheur
    // suspend au moment de l'écriture, l'empreinte répond à la lecture. Un chemin qui
    // écrirait `text_raw` avec les déclencheurs désactivés laisserait la carte active ;
    // l'empreinte le dit quand même.
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerCloze(db, version, [{ debut: 7, fin: 12 }], T0);
    assert.equal(masque(db, carte).perime, false);

    db.exec("DROP TRIGGER card_cloze_perime");
    db.prepare("UPDATE text_version SET text_raw = ? WHERE id = ?").run("autre chose", version);

    assert.equal(lire(db, carte).suspendue, null, "le déclencheur est bien hors jeu");
    assert.equal(masque(db, carte).perime, true);
  });

  test("un masque périmé ne se REPREND pas : il se refait", (ctx) => {
    // La première version reposait l'empreinte au passage, et c'était le défaut exact que
    // toute cette mécanique existe pour empêcher. Un masque dont le texte a changé tient
    // encore dans le texte neuf la plupart du temps — il est simplement posé ailleurs.
    // Reposer l'empreinte rendait donc la carte active avec un masque qui ne masque plus
    // rien de voulu, par la fonction chargée de l'en empêcher.
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerCloze(db, version, [{ debut: 0, fin: 3 }], T0);
    corriger(db, version, "ἄλλο τι λέγει· τὸ γὰρ αὐτὸ νοεῖν");
    assert.equal(masque(db, carte).perime, true);

    assert.throws(() => reprendre(db, carte), MasqueAReprendre);
    assert.equal(lire(db, carte).suspendue?.raison, "mask_stale", "elle reste en attente");
    assert.equal(masque(db, carte).perime, true, "et son empreinte n'a pas été retouchée");
  });

  test("refaire le masque remet la carte en jeu, sans toucher à son histoire", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerCloze(db, version, [{ debut: 0, fin: 3 }], T0);
    repondre(db, carte, BIEN, T0);
    const histoire = lire(db, carte).etat;
    corriger(db, version, "ἄλλο τι λέγει· τὸ γὰρ αὐτὸ νοεῖν");

    refaireMasque(db, carte, [{ debut: 14, fin: 17 }]);

    assert.equal(lire(db, carte).suspendue, null);
    assert.equal(masque(db, carte).perime, false);
    assert.deepEqual(masque(db, carte).trous, [{ debut: 14, fin: 17 }]);
    // Redécouper un trou n'est pas recommencer à apprendre.
    assert.deepEqual(lire(db, carte).etat, histoire);
  });

  test("un masque refait de travers est refusé, et la carte reste en attente", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerCloze(db, version, [{ debut: 20, fin: 30 }], T0);
    corriger(db, version, "court");
    assert.throws(() => refaireMasque(db, carte, [{ debut: 0, fin: 40 }]), MasqueInvalide);
    assert.equal(lire(db, carte).suspendue?.raison, "mask_stale");
  });

  test("une carte mise de côté À LA MAIN dont le texte change périme quand même", (ctx) => {
    // LE défaut de la passe du 19 septembre, et il demandait trois conditions pour se
    // montrer : une mise de côté à la main, une correction, une reprise. Le déclencheur
    // ne marquait que les cartes actives, et `reprendre` regardait la RAISON de la mise à
    // l'écart plutôt que l'ancrage. La carte revenait en séance avec un masque posé sur
    // un texte qui n'existait plus — sans erreur, sans avis.
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerCloze(db, version, [{ debut: 0, fin: 3 }], T0);
    assert.equal(suspendre(db, carte), true);
    const miseDeCote = lire(db, carte).suspendue!.le;

    corriger(db, version, "ἄλλο τι λέγει· τὸ γὰρ αὐτὸ νοεῖν");

    const fiche = lire(db, carte);
    assert.equal(fiche.suspendue?.raison, "mask_stale",
                 "la péremption est plus grave que la mise de côté, et prend le dessus");
    assert.equal(fiche.suspendue?.le, miseDeCote, "la date est celle de la PREMIÈRE mise à l'écart");
    assert.throws(() => reprendre(db, carte), MasqueAReprendre);
  });

  test("reprendre une carte qui n'est pas à trous ne demande rien de plus", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerSource(db, version, "quote_to_source", T0);
    suspendre(db, carte);
    assert.equal(reprendre(db, carte), true);
    assert.equal(lire(db, carte).suspendue, null);
    assert.equal(reprendre(db, carte), false, "reprendre deux fois n'est pas une erreur");
  });

  test("un masque de travers est refusé à la pose", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const n = [...TEXTE].length;
    for (const trous of [
      [],
      [{ debut: 5, fin: 5 }],
      [{ debut: 9, fin: 4 }],
      [{ debut: 0, fin: n + 1 }],
      [{ debut: -1, fin: 3 }],
      [{ debut: 0, fin: 5 }, { debut: 3, fin: 8 }],
      [{ debut: 1.5, fin: 4 }],
    ])
      assert.throws(() => creerCloze(db, version, trous, T0), MasqueInvalide,
                    `masque accepté à tort : ${JSON.stringify(trous)}`);
    assert.equal(compterDues(db, T0), 0, "aucune carte n'a été écrite au passage");
  });

  test("les trous se comptent en points de code, pas en unités UTF-16", (ctx) => {
    // Un texte qui sort du plan de base : si les bornes étaient des index JavaScript,
    // le masque déborderait d'un cran et le contrôle laisserait passer un trou trop long.
    const db = neuve(ctx);
    const texte = "𝔄 dit : penser et être";
    const { version } = passageNu(db, texte);
    assert.equal([...texte].length, texte.length - 1);
    assert.throws(() => creerCloze(db, version, [{ debut: 0, fin: texte.length }], T0),
                  MasqueInvalide);
    const carte = creerCloze(db, version, [{ debut: 0, fin: [...texte].length }], T0);
    assert.equal(masque(db, carte).trous[0]!.fin, [...texte].length);
  });
});

describe("répondre à une carte", () => {
  test("la carte et le journal s'écrivent ensemble", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerSource(db, version, "quote_to_source", T0);

    const apres = repondre(db, carte, BIEN, T0, undefined, 4200);
    assert.equal(apres.etat.state, "learning");
    assert.equal(apres.etat.step, 1);

    const journal = db.prepare("SELECT * FROM card_review WHERE card_id = ?").all(carte);
    assert.equal(journal.length, 1);
    const l = journal[0] as Record<string, unknown>;
    assert.equal(Number(l.rating), BIEN);
    assert.equal(Number(l.duration_ms), 4200);
    assert.equal(l.elapsed_days, null, "la première réponse n'a rien avant elle");
    assert.equal(String(l.state), apres.etat.state);

    // Et l'état relu de la base est celui qu'on a écrit, aux types près.
    const relue = lire(db, carte);
    assert.deepEqual(relue.etat, apres.etat);
  });

  test("une séance rend la carte à l'heure, et pas avant", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerSource(db, version, "quote_to_source", T0);
    repondre(db, carte, FACILE, T0);
    const du = lire(db, carte).etat.due_at;
    assert.ok(du.getTime() > T0.getTime() + JOUR);
    assert.deepEqual(dues(db, T0, 10), []);
    assert.equal(dues(db, new Date(du.getTime() + 1), 10).length, 1);
  });

  test("les deux sens de la source sont deux cartes, avec chacune son état", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const aller = creerSource(db, version, "quote_to_source", T0);
    const retour = creerSource(db, version, "source_to_quote", T0);
    assert.notEqual(aller, retour);
    repondre(db, aller, FACILE, T0);
    assert.notDeepEqual(lire(db, aller).etat, lire(db, retour).etat);
    // Et la même carte ne se crée pas deux fois.
    assert.throws(() => creerSource(db, version, "quote_to_source", T0),
                  /UNIQUE constraint failed/);
  });

  test("le journal garde les jours écoulés tels que l'ordonnanceur les a comptés", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerSource(db, version, "quote_to_source", T0);
    repondre(db, carte, FACILE, T0);
    repondre(db, carte, BIEN, plus(13));
    const ecoules = db.prepare(
      "SELECT elapsed_days FROM card_review WHERE card_id = ? ORDER BY reviewed_at")
      .all(carte).map((l) => (l as { elapsed_days: number | null }).elapsed_days);
    assert.deepEqual(ecoules, [null, 13]);
  });

  test("une carte suspendue ne se révise pas", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerSource(db, version, "quote_to_source", T0);
    assert.equal(suspendre(db, carte), true);
    assert.equal(suspendre(db, carte), false, "suspendre deux fois n'est pas un effet");
    assert.throws(() => repondre(db, carte, BIEN, T0), Introuvable);
    assert.deepEqual(dues(db, T0, 10), []);
    assert.equal(reprendre(db, carte), true);
    assert.equal(dues(db, T0, 10).length, 1);
  });

  test("une séance se borne, et par mode", (ctx) => {
    const db = neuve(ctx);
    const { version, autre, passage } = passageNu(db);
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage, claim: "un thème" });
    creerCloze(db, version, [{ debut: 0, fin: 3 }], T0);
    creerCloze(db, version, [{ debut: 4, fin: 8 }], T0);
    creerClaim(db, u.id, T0);
    creerConfrontation(db, version, autre, T0);

    assert.equal(dues(db, T0, 2).length, 2);
    assert.equal(dues(db, T0, 100).length, 4);
    assert.equal(dues(db, T0, 100, "cloze").length, 2);
    assert.equal(compterDues(db, T0, "claim_to_quote"), 1);
  });

  test("ce qui est dû passe par l'index, et ne parcourt pas la table", (ctx) => {
    // « Ce qui est dû aujourd'hui se calcule sans parcourir toute la base » est une case
    // de la fiche, et c'est le planificateur qui la valide, pas une intuition.
    const db = neuve(ctx);
    const plan = db.prepare(`EXPLAIN QUERY PLAN
      SELECT id FROM card WHERE suspended_at IS NULL AND due_at <= ? ORDER BY due_at LIMIT ?`)
      .all(T0.toISOString(), 10).map((l) => String((l as { detail: unknown }).detail)).join(" | ");
    assert.match(plan, /USING INDEX card_du/);
    assert.doesNotMatch(plan, /SCAN card(?! USING)/);
  });
});

describe("ce qu'une suppression emporte, et ce qu'elle laisse", () => {
  test("une citation supprimée emporte ses cartes, jamais leur journal", (ctx) => {
    const db = neuve(ctx);
    const { version, autre } = passageNu(db);
    const cloze = creerCloze(db, autre, [{ debut: 0, fin: 4 }], T0);
    const source = creerSource(db, autre, "quote_to_source", T0);
    const face = creerConfrontation(db, version, autre, T0);
    repondre(db, cloze, ENCORE, T0);
    repondre(db, source, BIEN, T0);

    const consequence = supprimer(db, autre, { ecrire: true });
    assert.equal(consequence.ecrit, true);

    for (const c of [cloze, source, face])
      assert.throws(() => lire(db, c), Introuvable);
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM card").get() as { n: number }).n), 0);
    assert.deepEqual(cartesSansAncrage(db), [], "aucune carte ne survit à son ancrage");

    // Le journal survit, et il survit ENTIER : c'est ce qui permettra de réoptimiser
    // les paramètres FSRS sur dix ans de réponses plutôt que sur ce qui reste en base.
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM card_review").get() as { n: number }).n), 2);
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM card_review WHERE card_id = ?")
        .get(cloze) as { n: number }).n), 1);
  });

  test("supprimer une carte n'emporte que son ancrage", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerCloze(db, version, [{ debut: 0, fin: 4 }], T0);
    db.prepare("DELETE FROM card WHERE id = ?").run(carte);
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM card_cloze").get() as { n: number }).n), 0);
    // La citation, elle, est intacte : une carte pend de la citation, pas l'inverse.
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM text_version WHERE id = ?")
        .get(version) as { n: number }).n), 1);
  });

  test("un usage supprimé emporte la carte de thème", (ctx) => {
    const db = neuve(ctx);
    const { passage } = passageNu(db);
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage, claim: "un thème" });
    const carte = creerClaim(db, u.id, T0);
    db.prepare("DELETE FROM passage_use WHERE id = ?").run(u.id);
    assert.throws(() => lire(db, carte), Introuvable);
  });
});

describe("ce que la création refuse", () => {
  test("un thème sans thème n'est pas une carte", (ctx) => {
    const db = neuve(ctx);
    const { passage } = passageNu(db);
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage });
    assert.throws(() => creerClaim(db, u.id, T0), /ne formule aucun thème/);
    assert.equal(compterDues(db, T0), 0);
  });

  test("une citation inconnue ne donne aucune carte", (ctx) => {
    const db = neuve(ctx);
    for (const f of [
      () => creerCloze(db, "PASNEXISTEPAS", [{ debut: 0, fin: 1 }], T0),
      () => creerSource(db, "PASNEXISTEPAS", "quote_to_source", T0),
      () => creerClaim(db, "PASNEXISTEPAS", T0),
      () => creerConfrontation(db, "PASNEXISTEPAS", "NONPLUS", T0),
    ]) assert.throws(f, Introuvable);
    assert.equal(compterDues(db, T0), 0);
  });

  test("le masque d'une carte qui n'est pas un texte à trous se refuse", (ctx) => {
    const db = neuve(ctx);
    const { version } = passageNu(db);
    const carte = creerSource(db, version, "source_to_quote", T0);
    assert.throws(() => masque(db, carte), CarteSansAncrage);
  });
});

describe("l'empreinte", () => {
  test("elle distingue ce que la clé de repli confond", (ctx) => {
    // La clé de repli rapproche « œ » et « oe » pour retrouver une citation ; une
    // empreinte qui ferait pareil laisserait un masque pointer de travers après une
    // correction typographique. Les deux artefacts n'ont pas le même métier.
    void ctx;
    assert.notEqual(empreinte("cœur"), empreinte("coeur"));
    assert.equal(empreinte(TEXTE), empreinte(TEXTE));
  });

  test("verifierMasque se tient debout sans base", () => {
    assert.doesNotThrow(() => verifierMasque([{ debut: 0, fin: 2 }, { debut: 2, fin: 4 }], "abcd"));
    assert.throws(() => verifierMasque([{ debut: 0, fin: 5 }], "abcd"), MasqueInvalide);
  });
});

describe("une sauvegarde emporte les cartes", () => {
  test("cartes, ancrages et journal repassent entiers par le JSON", (ctx) => {
    // L'ordre de la liste de sauvegarde est l'ordre de relecture : une liaison qui
    // arriverait avant sa carte échouerait sur sa clé étrangère, et c'est le genre de
    // défaut qui ne se découvre que le jour où l'on restaure pour de bon.
    const db = neuve(ctx);
    const { version, autre, passage } = passageNu(db);
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage, claim: "un thème" });
    const cloze = creerCloze(db, version, [{ debut: 0, fin: 3 }], T0);
    creerClaim(db, u.id, T0);
    creerSource(db, version, "quote_to_source", T0);
    creerConfrontation(db, version, autre, T0);
    repondre(db, cloze, BIEN, T0);

    const cible = neuve(ctx);
    const comptes = restaurer(cible, sauvegarder(db));

    assert.equal(comptes.card, 4);
    assert.equal(comptes.card_review, 1);
    assert.deepEqual(cartesSansAncrage(cible), []);
    assert.deepEqual(cible.prepare("PRAGMA foreign_key_check").all(), []);
    assert.deepEqual(lire(cible, cloze).etat, lire(db, cloze).etat);
    assert.deepEqual(masque(cible, cloze), masque(db, cloze));
  });
});

describe("ce que la révision n'a pas le droit de faire", () => {
  test("aucun geste de mémorisation ne touche à `text_raw`", (ctx) => {
    // L'invariant 1 tenu du côté de MEM. Le contrôle est GÉNÉRIQUE — on relève tous les
    // textes avant, on joue toute la vie d'une carte, on les relève après — parce que
    // c'est la forme qui survit à l'ajout d'un geste qu'on n'a pas encore écrit.
    const db = neuve(ctx);
    const { version, autre, passage } = passageNu(db);
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage, claim: "un thème" });
    const textes = () => db.prepare("SELECT id, text_raw FROM text_version ORDER BY id")
      .all().map((l) => `${(l as { id: string }).id}=${(l as { text_raw: string }).text_raw}`);
    const avant = textes();

    const cloze = creerCloze(db, version, [{ debut: 4, fin: 9 }], T0);
    creerClaim(db, u.id, T0);
    const src = creerSource(db, autre, "source_to_quote", T0);
    creerConfrontation(db, version, autre, T0);
    repondre(db, cloze, ENCORE, T0);
    repondre(db, cloze, BIEN, plus(1));
    repondre(db, src, FACILE, T0);
    suspendre(db, src);
    reprendre(db, src);
    masque(db, cloze);
    dues(db, plus(400), 50);

    assert.deepEqual(textes(), avant);
  });
});

describe("une séance interrompue", () => {
  test("ne perd aucune des réponses déjà données, et n'en écrit aucune à moitié", (ctx) => {
    // Chaque réponse est sa propre transaction : c'est ce qui fait qu'une séance
    // s'interrompt sans rien coûter. L'essai prend l'interruption la plus méchante —
    // celle qui survient PENDANT une réponse — et vérifie les deux sens : ce qui était
    // écrit reste, ce qui échouait n'a rien laissé.
    const db = neuve(ctx);
    const { version, autre } = passageNu(db);
    const a = creerSource(db, version, "quote_to_source", T0);
    const b = creerSource(db, autre, "quote_to_source", T0);
    const c = creerCloze(db, version, [{ debut: 0, fin: 3 }], T0);

    repondre(db, a, BIEN, T0);
    repondre(db, b, FACILE, T0);
    assert.throws(() => repondre(db, c, 7 as Note, T0), NoteInconnue);

    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM card_review").get() as { n: number }).n), 2);
    assert.notEqual(lire(db, a).etat.reviewed_at, null);
    assert.notEqual(lire(db, b).etat.reviewed_at, null);
    // La carte qui a échoué est EXACTEMENT comme avant : ni état, ni échéance déplacée.
    const neuve_ = lire(db, c);
    assert.equal(neuve_.etat.reviewed_at, null);
    assert.equal(neuve_.etat.stability, null);
    assert.equal(neuve_.etat.due_at.toISOString(), T0.toISOString());
    // Et la base n'est pas restée dans une transaction ouverte.
    assert.doesNotThrow(() => db.exec("BEGIN; COMMIT"));
  });
});
