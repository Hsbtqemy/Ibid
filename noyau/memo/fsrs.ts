// MEM-1 — l'ordonnanceur FSRS, et rien d'autre.
//
// Ce module ne connaît ni la base, ni une citation, ni un mode de révision. Il prend
// l'état d'une carte et une note, il rend le nouvel état. C'est délibéré : la question
// « de quoi pend une carte » est un arbitrage ouvert du chantier, et il ne faut pas que
// la réponse s'écrive ici par accident.
//
// Porté de `py-fsrs` 6.3.2 (FSRS-6), lu le 19 septembre 2026 plutôt que reconstitué de
// mémoire : les vingt-et-un paramètres et l'ordre des clauses ne se devinent pas, et une
// formule approchante ne se voit pas — elle donne des intervalles plausibles et faux.
//
//   Copyright (c) 2022 Open Spaced Repetition — licence MIT.
//   https://github.com/open-spaced-repetition/py-fsrs
//
// La notice est ici parce que ce fichier est du code emprunté, et non une dépendance
// qu'on appelle. Voir `TIERS.md` pour ce que ça engage.
//
// CE QUE FSRS DEMANDE PAR CARTE — c'est la question que la fiche posait, et la réponse
// tient en six champs : `state`, `step`, `stability`, `difficulty`, `due_at`,
// `reviewed_at`. Rien de plus. Pas d'historique : l'algorithme est markovien, chaque
// révision se calcule à partir du seul état courant. L'historique des réponses reste
// utile — pour réoptimiser les paramètres, et pour qu'une séance interrompue ne perde
// rien — mais l'ordonnanceur ne le lit jamais.
//
// CE QU'IL REND — le même état, plus la date due. Il ne rend aucune décision de
// présentation : ce qui s'affiche au recto n'est pas son affaire.
//
// DEUX CHOSES QUE LE PORTAGE A APPRISES, et qu'il faut savoir avant de brancher :
//
//   · le temps écoulé se compte en JOURS ENTIERS, pas en heures. Deux révisions le même
//     jour passent par une autre formule que deux révisions à un jour d'écart, et le
//     seuil est strictement « moins d'un jour ». Le fuseau dans lequel on tronque décide
//     donc du calcul, ce qui sera un arbitrage de coque, pas d'algorithme ;
//   · le brouillage de l'intervalle (`fuzz`) est du HASARD, et l'original l'active par
//     défaut. Ici il est injecté et absent par défaut : un ordonnanceur qui ne rend pas
//     deux fois le même résultat sur la même entrée ne s'éprouve pas. La coque qui veut
//     étaler la charge passera son tirage.

/** Ce que le réviseur répond. Les quatre notes de FSRS, dans leur ordre numérique — il
 *  est significatif : la formule se sert de `note - 3`. */
export const ENCORE = 1, DIFFICILE = 2, BIEN = 3, FACILE = 4;
export type Note = 1 | 2 | 3 | 4;

/** Où en est la carte. `learning` et `relearning` sont les paliers courts, comptés en
 *  minutes ; `review` est le régime où l'intervalle se calcule. */
export type Etat = "learning" | "review" | "relearning";

export type Carte = {
  state: Etat;
  /** Le palier courant dans `learning`/`relearning`, `null` en `review`. */
  step: number | null;
  /** Le nombre de jours au bout duquel la mémoire de cette carte retombe à 90 %.
   *  `null` tant que la carte n'a jamais été vue. */
  stability: number | null;
  /** Entre 1 et 10. `null` tant que la carte n'a jamais été vue. */
  difficulty: number | null;
  due_at: Date;
  reviewed_at: Date | null;
};

export type Reglage = {
  /** Les vingt-et-un paramètres. Bornés, et vérifiés : un paramètre hors bornes ne donne
   *  pas une erreur mais un intervalle aberrant, et c'est pire. */
  parametres: readonly number[];
  /** La rétention visée. 0,9 veut dire « j'accepte d'oublier une carte sur dix ». */
  retention: number;
  /** Les paliers d'apprentissage, en minutes. */
  paliers: readonly number[];
  paliersReapprentissage: readonly number[];
  /** En jours. Au-delà, l'intervalle est écrêté. */
  intervalleMax: number;
  /** Le tirage du brouillage, dans [0, 1). Absent = pas de brouillage, et l'ordonnanceur
   *  est alors une fonction pure de son entrée. */
  alea?: () => number;
};

const DECALAGE_DEFAUT = 0.1542;

/** Entraînés sur environ 700 millions de révisions. Ils ne sont pas sacrés — le chantier
 *  prévoit de les rendre réglables sans toucher au code — mais ils sont le point de
 *  départ, et un utilisateur qui n'a pas d'historique n'a rien de mieux. */
export const PARAMETRES_DEFAUT: readonly number[] = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666,
  0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658,
  DECALAGE_DEFAUT,
];

const BORNES_BASSES: readonly number[] = [
  0.001, 0.001, 0.001, 0.001, 1.0, 0.001, 0.001, 0.001, 0.0, 0.0, 0.001, 0.001,
  0.001, 0.001, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.1,
];
const BORNES_HAUTES: readonly number[] = [
  100.0, 100.0, 100.0, 100.0, 10.0, 4.0, 4.0, 0.75, 4.5, 0.8, 3.5, 5.0, 0.25,
  0.9, 4.0, 1.0, 6.0, 2.0, 2.0, 0.8, 0.8,
];

const STABILITE_MIN = 0.001, DIFFICULTE_MIN = 1.0, DIFFICULTE_MAX = 10.0;

export const REGLAGE_DEFAUT: Reglage = {
  parametres: PARAMETRES_DEFAUT,
  retention: 0.9,
  paliers: [1, 10],
  paliersReapprentissage: [10],
  intervalleMax: 36500,
};

import { Refusable } from "../refus.ts";

export class ReglageInvalide extends Refusable {}

/** Refuse un réglage au lieu de l'appliquer. Un paramètre hors bornes ne se voit pas
 *  dans le résultat : il rend des intervalles plausibles et faux. */
export function verifierReglage(r: Reglage): void {
  const p = r.parametres;
  if (p.length !== BORNES_BASSES.length)
    throw new ReglageInvalide(
      `FSRS attend ${BORNES_BASSES.length} paramètres, ${p.length} donné(s)`);
  const fautifs: string[] = [];
  for (let i = 0; i < p.length; i++) {
    const v = p[i]!, bas = BORNES_BASSES[i]!, haut = BORNES_HAUTES[i]!;
    if (!(v >= bas && v <= haut)) fautifs.push(`w${i} = ${v} hors de [${bas}, ${haut}]`);
  }
  if (fautifs.length) throw new ReglageInvalide(`paramètres hors bornes :\n${fautifs.join("\n")}`);
  if (!(r.retention > 0 && r.retention < 1))
    throw new ReglageInvalide(`la rétention visée doit être strictement entre 0 et 1, reçu ${r.retention}`);
  if (r.intervalleMax < 1)
    throw new ReglageInvalide(`l'intervalle maximum doit valoir au moins un jour, reçu ${r.intervalleMax}`);
  // Les paliers se vérifient ICI et non chez l'appelant, et la leçon est chère : une
  // garantie qui vit dans une façade ne vaut que pour ceux qui passent par la façade.
  // Un palier de zéro minute rend une carte due à l'instant même où on y répond — une
  // séance qui ne finit jamais, sans erreur, sans rien qui le dise.
  for (const [nom, v] of [["paliers", r.paliers],
                          ["paliersReapprentissage", r.paliersReapprentissage]] as const) {
    if (!Array.isArray(v))
      throw new ReglageInvalide(`${nom} : attendu une liste de minutes`);
    const fautif = v.find((m) => !(Number.isFinite(m) && m > 0));
    if (fautif !== undefined)
      throw new ReglageInvalide(
        `${nom} : un palier se compte en minutes et vaut plus de zéro, reçu ${fautif}`);
  }
}

const MINUTE = 60_000, JOUR = 86_400_000;

/** Le nombre de jours ENTIERS écoulés, jamais négatif — la troncature est celle de
 *  l'original, et elle décide de la branche « même jour ».
 *
 *  Exporté parce que le journal des révisions doit enregistrer le MÊME nombre que celui
 *  qui a servi au calcul. Deux copies de cette ligne divergeraient un jour, et le journal
 *  raconterait alors une autre histoire que l'ordonnanceur — ce qui rend une
 *  réoptimisation fausse sans que rien ne le signale. */
export const joursEcoules = (de: Date, a: Date) =>
  Math.max(0, Math.floor((a.getTime() - de.getTime()) / JOUR));

type Machine = {
  decalage: number; facteur: number; p: readonly number[]; r: Reglage;
};

function machine(r: Reglage): Machine {
  const decalage = -r.parametres[20]!;
  return { decalage, facteur: Math.pow(0.9, 1 / decalage) - 1, p: r.parametres, r };
}

/** La probabilité de se rappeler la carte maintenant. Zéro pour une carte jamais vue :
 *  ce n'est pas « on l'a oubliée », c'est « la question ne se pose pas encore ». */
export function rappel(carte: Carte, maintenant: Date, reglage: Reglage = REGLAGE_DEFAUT): number {
  if (carte.reviewed_at === null || carte.stability === null) return 0;
  const m = machine(reglage);
  return Math.pow(1 + m.facteur * joursEcoules(carte.reviewed_at, maintenant) / carte.stability,
                  m.decalage);
}

const borner = (x: number, bas: number, haut: number) => Math.min(Math.max(x, bas), haut);
const bornerStabilite = (s: number) => Math.max(s, STABILITE_MIN);
const bornerDifficulte = (d: number) => borner(d, DIFFICULTE_MIN, DIFFICULTE_MAX);

const stabiliteInitiale = (m: Machine, note: Note) => bornerStabilite(m.p[note - 1]!);

const difficulteInitiale = (m: Machine, note: Note, bornee: boolean) => {
  const d = m.p[4]! - Math.exp(m.p[5]! * (note - 1)) + 1;
  return bornee ? bornerDifficulte(d) : d;
};

/** L'intervalle, en jours : le temps au bout duquel le rappel prédit tombe à la rétention
 *  visée. Un jour au minimum — une carte due « dans zéro jour » serait due deux fois. */
function intervalle(m: Machine, stabilite: number): number {
  const jours = (stabilite / m.facteur) * (Math.pow(m.r.retention, 1 / m.decalage) - 1);
  return Math.min(Math.max(Math.round(jours), 1), m.r.intervalleMax);
}

/** Deux révisions le même jour. La formule est autre, et l'augmentation est forcée à 1 au
 *  minimum dès qu'on n'a pas répondu « encore » : revoir une carte le jour même ne doit
 *  pas pouvoir faire reculer sa stabilité. */
function stabiliteCourtTerme(m: Machine, stabilite: number, note: Note): number {
  let facteur = Math.exp(m.p[17]! * (note - 3 + m.p[18]!)) * Math.pow(stabilite, -m.p[19]!);
  if (note !== ENCORE) facteur = Math.max(facteur, 1.0);
  return bornerStabilite(stabilite * facteur);
}

/** L'amortissement linéaire rend une carte déjà difficile moins sensible : à 10, plus
 *  rien ne bouge. Le retour à la moyenne l'empêche de rester coincée en haut — l'« ease
 *  hell » d'Anki, que FSRS existe en partie pour éviter. */
function difficulteSuivante(m: Machine, difficulte: number, note: Note): number {
  const delta = -(m.p[6]! * (note - 3));
  const amorti = difficulte + (10.0 - difficulte) * delta / 9.0;
  const cible = difficulteInitiale(m, FACILE, false);
  return bornerDifficulte(m.p[7]! * cible + (1 - m.p[7]!) * amorti);
}

function stabiliteOubli(m: Machine, difficulte: number, stabilite: number, r: number): number {
  const longTerme = m.p[11]! * Math.pow(difficulte, -m.p[12]!)
    * (Math.pow(stabilite + 1, m.p[13]!) - 1) * Math.exp((1 - r) * m.p[14]!);
  // Le plafond court terme : oublier ne peut pas rendre une carte plus stable qu'elle ne
  // le serait en la revoyant dans la foulée.
  const courtTerme = stabilite / Math.exp(m.p[17]! * m.p[18]!);
  return Math.min(longTerme, courtTerme);
}

function stabiliteRappel(m: Machine, difficulte: number, stabilite: number, r: number,
                         note: Note): number {
  const penalite = note === DIFFICILE ? m.p[15]! : 1;
  const prime = note === FACILE ? m.p[16]! : 1;
  // `(1 - r)` est ce qui donne à FSRS son espacement : une carte rappelée alors qu'on
  // était sur le point de l'oublier gagne beaucoup plus qu'une carte revue trop tôt.
  return stabilite * (1 + Math.exp(m.p[8]!) * (11 - difficulte)
    * Math.pow(stabilite, -m.p[9]!) * (Math.exp((1 - r) * m.p[10]!) - 1) * penalite * prime);
}

const stabiliteSuivante = (m: Machine, difficulte: number, stabilite: number, r: number,
                           note: Note) => bornerStabilite(
  note === ENCORE ? stabiliteOubli(m, difficulte, stabilite, r)
                  : stabiliteRappel(m, difficulte, stabilite, r, note));

const PLAGES_BROUILLAGE = [
  { debut: 2.5, fin: 7.0, facteur: 0.15 },
  { debut: 7.0, fin: 20.0, facteur: 0.1 },
  { debut: 20.0, fin: Infinity, facteur: 0.05 },
] as const;

/** Étale la charge : deux cartes apprises le même jour ne reviennent pas le même jour
 *  pendant des années. En dessous de 2,5 jours, rien — l'écart n'aurait pas de place. */
function brouiller(m: Machine, jours: number): number {
  if (!m.r.alea || jours < 2.5) return jours;
  let ecart = 1.0;
  for (const plage of PLAGES_BROUILLAGE)
    ecart += plage.facteur * Math.max(Math.min(jours, plage.fin) - plage.debut, 0.0);
  let bas = Math.max(2, Math.round(jours - ecart));
  const haut = Math.min(Math.round(jours + ecart), m.r.intervalleMax);
  bas = Math.min(bas, haut);
  return Math.min(Math.round(m.r.alea() * (haut - bas + 1) + bas), m.r.intervalleMax);
}

export class NoteInconnue extends Refusable {}

/** Une carte neuve, due tout de suite. Elle n'a ni stabilité ni difficulté : elle n'a
 *  encore rien appris d'elle-même. */
export const carteNeuve = (du: Date): Carte => ({
  state: "learning", step: 0, stability: null, difficulty: null,
  due_at: du, reviewed_at: null,
});

/** LA fonction. Elle ne lit pas l'horloge — la date de révision est toujours donnée, ce
 *  qui la rend éprouvable et laisse à l'appelant le soin du fuseau. Elle ne modifie pas
 *  la carte reçue : elle en rend une neuve. */
export function reviser(carte: Carte, note: Note, maintenant: Date,
                        reglage: Reglage = REGLAGE_DEFAUT): Carte {
  if (note !== ENCORE && note !== DIFFICILE && note !== BIEN && note !== FACILE)
    throw new NoteInconnue(`note inconnue : ${note} (attendu 1 à 4)`);
  verifierReglage(reglage);
  const m = machine(reglage);
  const c: Carte = { ...carte };
  const memeJour = c.reviewed_at !== null && joursEcoules(c.reviewed_at, maintenant) < 1;

  // L'état d'abord, l'intervalle ensuite : la stabilité qui sert à calculer l'intervalle
  // est celle d'APRÈS la réponse.
  if (c.stability === null || c.difficulty === null) {
    c.stability = stabiliteInitiale(m, note);
    c.difficulty = difficulteInitiale(m, note, true);
  } else if (memeJour) {
    c.stability = stabiliteCourtTerme(m, c.stability, note);
    c.difficulty = difficulteSuivante(m, c.difficulty, note);
  } else {
    c.stability = stabiliteSuivante(m, c.difficulty, c.stability,
                                    rappel(carte, maintenant, reglage), note);
    c.difficulty = difficulteSuivante(m, c.difficulty, note);
  }

  const paliers = c.state === "relearning" ? m.r.paliersReapprentissage : m.r.paliers;
  let minutes: number;

  const passerEnRevision = (): number => {
    c.state = "review"; c.step = null;
    return intervalle(m, c.stability!) * 24 * 60;
  };

  if (c.state === "review") {
    if (note === ENCORE && m.r.paliersReapprentissage.length) {
      c.state = "relearning"; c.step = 0;
      minutes = m.r.paliersReapprentissage[0]!;
    } else {
      minutes = passerEnRevision();
    }
  } else {
    const palier = c.step ?? 0;
    // Le cas de bord de l'original : une carte programmée par un réglage qui avait plus
    // de paliers que celui d'aujourd'hui. Sans cette clause, l'index sort de la liste.
    if (!paliers.length || (palier >= paliers.length && note !== ENCORE)) {
      minutes = passerEnRevision();
    } else if (note === ENCORE) {
      c.step = 0;
      minutes = paliers[0]!;
    } else if (note === DIFFICILE) {
      // « Difficile » ne fait pas avancer : on reste au même palier, un peu plus tard.
      minutes = palier === 0
        ? (paliers.length >= 2 ? (paliers[0]! + paliers[1]!) / 2 : paliers[0]! * 1.5)
        : paliers[palier]!;
    } else if (note === BIEN && palier + 1 < paliers.length) {
      c.step = palier + 1;
      minutes = paliers[c.step]!;
    } else {
      minutes = passerEnRevision();
    }
  }

  if (c.state === "review") minutes = brouiller(m, minutes / (24 * 60)) * 24 * 60;

  c.due_at = new Date(maintenant.getTime() + minutes * MINUTE);
  c.reviewed_at = maintenant;
  return c;
}
