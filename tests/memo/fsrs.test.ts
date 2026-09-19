// MEM-1 — le portage de FSRS-6, éprouvé contre les valeurs de l'original.
//
// Un ordonnanceur mal porté ne se voit pas : il rend des intervalles plausibles. « 46
// jours » et « 51 jours » ont exactement la même tête, et seul l'un des deux est FSRS.
// Les valeurs ci-dessous viennent de la suite d'essais de `py-fsrs` elle-même — c'est
// elles qui font foi, et non ma lecture des formules.
//
// Ce qui est vérifié ici, et qui ne se vérifie nulle part ailleurs :
//   · la trajectoire complète sur treize révisions, avec ses deux oublis ;
//   · l'état mémoriel exact après six révisions espacées ;
//   · les paliers courts, qui sont de la logique et non de l'arithmétique ;
//   · les deux formes de refus, qui appartiennent à ce dépôt et non à l'original.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  reviser, rappel, carteNeuve, verifierReglage, ReglageInvalide, NoteInconnue,
  REGLAGE_DEFAUT, PARAMETRES_DEFAUT, ENCORE, DIFFICILE, BIEN, FACILE,
  type Carte, type Note,
} from "../../noyau/memo/fsrs.ts";

const DEBUT = new Date("2022-11-29T12:30:00.000Z");
const JOUR = 86_400_000;
const jours = (a: Date, b: Date) => Math.floor((a.getTime() - b.getTime()) / JOUR);

/** La séquence de l'original : six bonnes réponses, deux oublis, puis la remontée. */
const SEQUENCE: Note[] = [BIEN, BIEN, BIEN, BIEN, BIEN, BIEN, ENCORE, ENCORE,
                          BIEN, BIEN, BIEN, BIEN, BIEN];

describe("FSRS-6 rend ce que rend l'original", () => {
  test("la trajectoire des treize révisions, intervalle par intervalle", () => {
    // Chaque révision a lieu EXACTEMENT à l'échéance de la précédente : c'est ce qui rend
    // la suite déterministe, et c'est le protocole de l'essai d'origine.
    let carte = carteNeuve(DEBUT);
    let quand = DEBUT;
    const intervalles: number[] = [];
    for (const note of SEQUENCE) {
      carte = reviser(carte, note, quand);
      intervalles.push(jours(carte.due_at, carte.reviewed_at!));
      quand = carte.due_at;
    }
    assert.deepEqual(intervalles, [0, 2, 11, 46, 163, 498, 0, 0, 2, 4, 7, 12, 21]);
  });

  test("l'état mémoriel après six révisions espacées", () => {
    // Le contrôle le plus serré : deux flottants à 1e-4 près. Une constante recopiée de
    // travers, une puissance inversée, un `1 - r` devenu `r - 1` échouent tous ici.
    const notes: Note[] = [ENCORE, BIEN, BIEN, BIEN, BIEN, BIEN];
    const ecarts = [0, 0, 1, 3, 8, 21];
    let carte = carteNeuve(DEBUT);
    let quand = DEBUT;
    for (let i = 0; i < notes.length; i++) {
      quand = new Date(quand.getTime() + ecarts[i]! * JOUR);
      carte = reviser(carte, notes[i]!, quand);
    }
    assert.ok(Math.abs(carte.stability! - 53.62691) < 1e-4, `stabilité ${carte.stability}`);
    assert.ok(Math.abs(carte.difficulty! - 6.3574867) < 1e-4, `difficulté ${carte.difficulty}`);
  });

  test("dix « facile » d'affilée amènent la difficulté au plancher", () => {
    let carte = carteNeuve(DEBUT);
    for (let i = 0; i < 10; i++)
      carte = reviser(carte, FACILE, new Date(DEBUT.getTime() + i));
    assert.equal(carte.difficulty, 1.0);
  });
});

describe("les paliers courts", () => {
  const premier = (note: Note) => reviser(carteNeuve(DEBUT), note, DEBUT);
  const minutes = (c: Carte) => (c.due_at.getTime() - DEBUT.getTime()) / 60_000;

  test("« bien » avance d'un palier, puis passe en révision", () => {
    const un = premier(BIEN);
    assert.equal(un.state, "learning");
    assert.equal(un.step, 1);
    assert.equal(minutes(un), 10);

    const deux = reviser(un, BIEN, un.due_at);
    assert.equal(deux.state, "review");
    assert.equal(deux.step, null);
    assert.ok(jours(deux.due_at, deux.reviewed_at!) >= 1);
  });

  test("« encore » renvoie au premier palier sans quitter l'apprentissage", () => {
    const c = premier(ENCORE);
    assert.equal(c.state, "learning");
    assert.equal(c.step, 0);
    assert.equal(minutes(c), 1);
  });

  test("« difficile » ne bouge pas de palier, et attend la moyenne des deux premiers", () => {
    const c = premier(DIFFICILE);
    assert.equal(c.state, "learning");
    assert.equal(c.step, 0);
    assert.equal(minutes(c), 5.5); // (1 + 10) / 2
  });

  test("« facile » saute l'apprentissage entier", () => {
    const c = premier(FACILE);
    assert.equal(c.state, "review");
    assert.equal(c.step, null);
    assert.ok(jours(c.due_at, c.reviewed_at!) >= 1);
  });

  test("un oubli en révision renvoie au réapprentissage, pas au début", () => {
    let c = reviser(carteNeuve(DEBUT), BIEN, DEBUT);
    c = reviser(c, BIEN, c.due_at);
    assert.equal(c.state, "review");
    const avant = c.due_at;
    c = reviser(c, ENCORE, c.due_at);
    assert.equal(c.state, "relearning");
    assert.equal(c.step, 0);
    assert.equal((c.due_at.getTime() - avant.getTime()) / 60_000, 10);
  });

  test("sans palier de réapprentissage, un oubli reste en révision", () => {
    const reglage = { ...REGLAGE_DEFAUT, paliersReapprentissage: [] };
    let c = reviser(carteNeuve(DEBUT), FACILE, DEBUT, reglage);
    c = reviser(c, ENCORE, c.due_at, reglage);
    assert.equal(c.state, "review");
    assert.equal(c.step, null);
    assert.ok(jours(c.due_at, c.reviewed_at!) >= 1);
  });
});

describe("le rappel", () => {
  test("une carte jamais vue n'a pas de rappel à prédire", () => {
    assert.equal(rappel(carteNeuve(DEBUT), DEBUT), 0);
  });

  test("à l'échelle de sa stabilité, une carte est à 90 %", () => {
    // C'est la définition même de la stabilité, et c'est ce que le facteur de la courbe
    // d'oubli existe pour garantir. Si le couple décalage/facteur diverge, ça se voit ici.
    const carte: Carte = { state: "review", step: null, stability: 30, difficulty: 5,
                           due_at: DEBUT, reviewed_at: DEBUT };
    const r = rappel(carte, new Date(DEBUT.getTime() + 30 * JOUR));
    assert.ok(Math.abs(r - 0.9) < 1e-9, `rappel à t = S : ${r}`);
  });

  test("le rappel décroît, et jamais l'inverse", () => {
    const carte: Carte = { state: "review", step: null, stability: 12, difficulty: 5,
                           due_at: DEBUT, reviewed_at: DEBUT };
    let precedent = 1.1;
    for (const j of [0, 1, 3, 7, 30, 365, 3650]) {
      const r = rappel(carte, new Date(DEBUT.getTime() + j * JOUR));
      assert.ok(r < precedent, `à ${j} jours, ${r} ne décroît pas`);
      assert.ok(r > 0 && r <= 1);
      precedent = r;
    }
  });
});

describe("ce que l'ordonnanceur refuse", () => {
  test("un paramètre hors bornes est refusé, et l'erreur le nomme", () => {
    const faux = [...PARAMETRES_DEFAUT];
    faux[4] = 99; // la difficulté initiale, bornée à 10
    assert.throws(() => verifierReglage({ ...REGLAGE_DEFAUT, parametres: faux }),
                  (e: unknown) => e instanceof ReglageInvalide && /w4 = 99/.test(String(e)));
  });

  test("un jeu de paramètres incomplet est refusé", () => {
    assert.throws(
      () => verifierReglage({ ...REGLAGE_DEFAUT, parametres: PARAMETRES_DEFAUT.slice(0, 17) }),
      (e: unknown) => e instanceof ReglageInvalide && /21 paramètres, 17/.test(String(e)));
  });

  test("une rétention hors de ]0, 1[ est refusée", () => {
    for (const r of [0, 1, 1.5, -0.2])
      assert.throws(() => verifierReglage({ ...REGLAGE_DEFAUT, retention: r }), ReglageInvalide);
  });

  test("un palier de zéro minute est refusé, et ici plutôt qu'à côté", () => {
    // La garde vivait dans `reglage.ts`, donc dans la façade : elle ne valait que pour
    // ceux qui passaient par la base. Un palier de zéro rend une carte due à l'instant
    // même où l'on y répond — une séance qui ne finit jamais, sans erreur, sans rien qui
    // le dise. La leçon du dépôt, pour la quinzième fois : la garantie appartient à
    // l'opération, pas à la façade.
    for (const paliers of [[0], [1, 0, 10], [-5], [Number.NaN], [Infinity]])
      assert.throws(() => verifierReglage({ ...REGLAGE_DEFAUT, paliers }), ReglageInvalide,
                    `paliers acceptés à tort : ${JSON.stringify(paliers)}`);
    assert.throws(() => verifierReglage({ ...REGLAGE_DEFAUT, paliersReapprentissage: [0] }),
                  ReglageInvalide);
    // Et la liste VIDE reste légitime : elle veut dire « pas de palier du tout ».
    assert.doesNotThrow(() => verifierReglage({ ...REGLAGE_DEFAUT, paliers: [] }));
  });

  test("une note inconnue est refusée au lieu d'être interprétée", () => {
    // Un zéro ou un cinq venu d'une coque ne doit pas donner un intervalle : `note - 3`
    // accepterait n'importe quel nombre et rendrait quelque chose.
    for (const n of [0, 5, -1, 2.5])
      assert.throws(() => reviser(carteNeuve(DEBUT), n as Note, DEBUT), NoteInconnue);
  });
});

describe("ce que l'ordonnanceur ne fait pas", () => {
  test("il ne modifie pas la carte qu'on lui donne", () => {
    const avant = carteNeuve(DEBUT);
    const copie = { ...avant };
    reviser(avant, BIEN, DEBUT);
    assert.deepEqual(avant, copie);
  });

  test("il ne lit pas l'horloge : deux appels identiques donnent le même résultat", () => {
    // Sans ça, rien de ce fichier ne prouverait quoi que ce soit — et le brouillage,
    // qui est du hasard, est absent par défaut pour cette raison exacte.
    const a = reviser(carteNeuve(DEBUT), BIEN, DEBUT);
    const b = reviser(carteNeuve(DEBUT), BIEN, DEBUT);
    assert.deepEqual(a, b);
  });

  test("le brouillage ne s'applique qu'en révision, et reste dans ses bornes", () => {
    // Injecté, donc éprouvable : les deux extrêmes du tirage, et rien entre eux qui
    // sorte de l'intervalle annoncé.
    const cartes = [0, 0.5, 0.999999].map((x) =>
      reviser(reviser(carteNeuve(DEBUT), FACILE, DEBUT),
              BIEN, new Date(DEBUT.getTime() + 400 * JOUR),
              { ...REGLAGE_DEFAUT, alea: () => x }));
    const nu = reviser(reviser(carteNeuve(DEBUT), FACILE, DEBUT),
                       BIEN, new Date(DEBUT.getTime() + 400 * JOUR));
    const nuJours = jours(nu.due_at, nu.reviewed_at!);
    for (const c of cartes) {
      const j = jours(c.due_at, c.reviewed_at!);
      assert.ok(Math.abs(j - nuJours) <= Math.ceil(nuJours * 0.06) + 2,
                `brouillage de ${nuJours} à ${j} : hors de la plage annoncée`);
    }
    assert.notEqual(jours(cartes[0]!.due_at, cartes[0]!.reviewed_at!),
                    jours(cartes[2]!.due_at, cartes[2]!.reviewed_at!));
  });

  test("un palier court n'est jamais brouillé", () => {
    const c = reviser(carteNeuve(DEBUT), BIEN, DEBUT, { ...REGLAGE_DEFAUT, alea: () => 0.999 });
    assert.equal((c.due_at.getTime() - DEBUT.getTime()) / 60_000, 10);
  });
});
