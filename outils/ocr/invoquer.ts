// OCR-1 — invoquer un exécutant, et rendre compte de ce qu'il a fait.
//
// Le noyau n'appelle aucun moteur en propre. Il écrit un travail, lance une commande, lit
// un résultat. Tout ce qui est propre à un moteur — un binaire, un conteneur, l'API d'un
// téléphone — vit dans l'exécutant, hors de ce processus et hors de ce dépôt.
//
// ─── Ce que ce module refuse AVANT de dépenser une seconde ───────────────────
//
// Trois refus, et aucun n'est une précaution timide :
//
//   · une langue que l'exécutant ne déclare pas savoir lire. Un moteur qui reçoit du grec
//     polytonique en croyant lire de l'anglais ne renvoie pas d'erreur : il renvoie du
//     texte latin plausible, et la faute se découvre au moment de citer ;
//
//   · un exécutant DISTANT qu'on n'a pas explicitement accepté. « Une page part de la
//     machine, et ce n'est pas rien » — un ouvrage sous droits, un manuscrit photographié
//     sous condition. Ce chemin est toujours un geste nommé, jamais un repli automatique
//     quand le moteur local manque ;
//
//   · un exécutant absent. Il se dit, et il nomme la manœuvre — jamais une trace
//     d'exception, qui n'apprend rien à qui s'en sert.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dansUnAtelier, type Atelier } from "./atelier.ts";
import {
  FORMAT, validerResultat, ContratRompu,
  type Executant, type Page, type PageRendue, type Resultat, type Travail,
} from "./contrat.ts";
import { memeLangue } from "../../noyau/typo/langue.ts";
import { Refusable } from "../../noyau/refus.ts";

export class ExecutantAbsent extends Refusable {}
export class LangueNonPrise extends Refusable {}
export class SortieNonConsentie extends Refusable {}
export class ExecutantEnPanne extends Refusable {}

/** Une page à océriser, du côté de l'appelant : soit des octets qu'on vient de
 *  photographier, soit un fichier qu'on désigne. */
export type Demande =
  | { id: string; nom: string; contenu: Uint8Array }
  | { id: string; chemin: string };

export type Options = {
  /** Accepter que les pages sortent de la machine. Obligatoire pour un exécutant
   *  `distant`, et sans valeur par défaut : un défaut se prendrait sans y penser. */
  jAccepteQueCaSorte?: boolean;
  /** En millisecondes. Un exécutant qui ne rend pas la main bloquerait la séance. */
  patience?: number;
  /** Où vivent les ateliers. Paramétrable pour les essais, et pour une machine dont le
   *  dossier temporaire n'est pas au bon endroit. */
  racine?: string;
  /** Un atelier DÉJÀ ouvert, dont l'appelant garde la charge.
   *
   *  Le geste d'un seul tenant en a besoin : la page doit rester sous les yeux pendant
   *  qu'on corrige le texte proposé, et un atelier ouvert puis refermé par l'océrisation
   *  seule aurait emporté l'image avant qu'on ait choisi le passage. Quand il est donné,
   *  ce module n'ouvre rien et ne ferme rien — celui qui a ouvert ferme. */
  dans?: Atelier;
  /** Les images déjà posées dans l'atelier, par identifiant de page. Une reprise page par
   *  page s'en sert pour ne pas recopier ce qui y est déjà. */
  images?: Map<string, string>;
};

const PATIENCE_DEFAUT = 5 * 60 * 1000;

/** Océrise, et rend ce que l'exécutant a rendu — validé contre ce qu'on avait demandé.
 *
 *  Rien n'est écrit en base : le noyau reste le seul écrivain, et l'exécutant ne le
 *  devient pas parce qu'il a rendu du texte. */
export function oceriser(exe: Executant, langue: string, pages: readonly Demande[],
                         options: Options = {}): Resultat {
  if (!pages.length) throw new ContratRompu("aucune page à océriser");

  const ids = new Set<string>();
  for (const p of pages) {
    if (ids.has(p.id)) throw new ContratRompu(`deux pages portent le même identifiant : ${p.id}`);
    ids.add(p.id);
  }

  if (exe.langues && !exe.langues.some((l) => memeLangue(l, langue)))
    throw new LangueNonPrise(
      `${exe.nom} ne déclare pas savoir lire ${langue}.\n` +
      `Il déclare : ${exe.langues.join(", ")}.\n` +
      "Un moteur qui lit une langue qu'il ne connaît pas ne se plaint pas : il rend du\n" +
      "texte plausible, et la faute se découvre au moment de citer.\n\n" +
      "Si l'exécutant déclare les codes de son moteur — « fra », « deu », « lat » —, c'est\n" +
      "là qu'est la faute : `langues` s'écrit en étiquettes BCP 47, comme le reste de la\n" +
      "base — « fr », « de », « la ». C'est à l'exécutant de traduire vers son moteur.");

  if (exe.distant && !options.jAccepteQueCaSorte)
    throw new SortieNonConsentie(
      `${exe.nom} fait sortir les pages de cette machine.\n` +
      "Ce chemin ne se prend jamais tout seul : une page d'ouvrage sous droits, un\n" +
      "manuscrit photographié sous condition ne partent que si on le dit.\n" +
      "Le dire explicitement pour cette océrisation, ou choisir un exécutant local.");

  const images = options.images ?? new Map<string, string>();
  const faire = (atelier: Atelier): Resultat => {
    const travail = preparer(atelier, langue, pages, images);
    lancer(exe, travail.chemin, options.patience ?? PATIENCE_DEFAUT);
    return relire(travail);
  };
  return options.dans ? faire(options.dans) : dansUnAtelier(faire, options.racine);
}

/** Océrise un lot, et REPREND là où il s'est arrêté.
 *
 *  Un moteur meurt sur une page — un JPEG tronqué, une image trop grande pour sa mémoire,
 *  un modèle de langue manquant — et l'invocation entière ne rend rien. Sur quarante
 *  pages photographiées en salle de lecture, c'est trente-neuf pages perdues pour une.
 *
 *  Alors : une invocation pour tout, ce qui est le cas normal et le moins cher ; et si
 *  elle tombe, une invocation par page. Ce qui se lit se lit, ce qui tue le moteur devient
 *  un échec NOMMÉ sur sa page, et le reste passe. « Reprendre là où il s'est arrêté » est
 *  alors automatique, et ne demande aucun état gardé d'un lancement à l'autre — ce dépôt
 *  ne garde pas les pages, il n'allait pas se mettre à garder un journal de lot.
 *
 *  Si RIEN ne passe, l'erreur d'origine remonte entière : quarante échecs identiques
 *  apprennent moins qu'une panne nommée une fois. */
export function parLot(exe: Executant, langue: string, pages: readonly Demande[],
                       options: Options = {}): Resultat {
  // La carte des images est créée ICI et passée aux deux tentatives. Créée seulement au
  // moment de la reprise, elle laissait la première tentative recopier les pages dans son
  // coin : chaque image était alors copiée DEUX fois dans l'atelier, sous deux noms
  // numérotés, et la garde « une image déjà posée ne s'y recopie pas » ne gardait rien.
  // Vu en conduisant la commande — les noms affichés sautaient de 003 à 004.
  const images = options.images ?? new Map<string, string>();
  const avecImages = { ...options, images };
  try {
    return oceriser(exe, langue, pages, avecImages);
  } catch (e) {
    // Ce qui est refusé AVANT l'invocation ne se rattrape pas page par page : la langue,
    // la sortie non consentie, l'exécutant absent valent pour toutes les pages.
    if (pages.length < 2
        || e instanceof LangueNonPrise || e instanceof SortieNonConsentie
        || e instanceof ExecutantAbsent) throw e;

    // Les images sont déjà dans l'atelier : la reprise ne les recopie pas.
    const rendues: PageRendue[] = [];
    let moteur: Resultat["moteur"] | null = null;

    for (const page of pages) {
      try {
        const seule = oceriser(exe, langue, [page], avecImages);
        const rendue = seule.pages[0]!;
        if (moteur && (moteur.nom !== seule.moteur.nom
                       || moteur.version !== seule.moteur.version))
          throw new ContratRompu(
            `${exe.nom} a changé d'identité au milieu du lot : ` +
            `${moteur.nom} ${moteur.version}, puis ${seule.moteur.nom} ${seule.moteur.version}.\n` +
            "Un texte océrisé sans savoir par quoi est un texte qu'on ne saura jamais " +
            "réexaminer.");
        moteur = seule.moteur;
        rendues.push(rendue);
      } catch (ePage) {
        if (ePage instanceof ContratRompu && /changé d'identité/.test(ePage.message)) throw ePage;
        // Le message ENTIER, replié sur une ligne — et non sa première ligne, qui était
        // le premier réflexe et qui jetait le plus utile : « fragile s'est arrêté (code
        // 9) » tient sur la première, et « JPEG tronqué », ce que le moteur a dit de sa
        // propre panne, sur la seconde. Un échec de page se range à côté d'une citation ;
        // il doit tenir sur une ligne, pas perdre la moitié de ce qu'il sait.
        rendues.push({
          id: page.id,
          echec: (ePage as Error).message.split("\n").map((l) => l.trim())
            .filter(Boolean).join(" — "),
        });
      }
    }

    if (!moteur) throw e;
    return { format: FORMAT, moteur, pages: rendues };
  }
}

type TravailPose = { travail: Travail; chemin: string; resultat: string };

/** Le rang de l'invocation donne son nom à ses fichiers, et ce n'est pas de la coquetterie.
 *
 *  Un lot fait plusieurs invocations dans le MÊME atelier. Avec un nom fixe, une invocation
 *  qui meurt sans rien écrire laisse le `resultat.json` de la précédente en place — et la
 *  relecture le prend pour le sien. Une page recevrait le texte d'une autre, sans erreur et
 *  sans rien qui le dise. C'est la panne que le recollement par identifiant existe pour
 *  fermer, et elle serait rentrée par la porte du lot. */
let rang = 0;

function preparer(atelier: Atelier, langue: string, pages: readonly Demande[],
                  images: Map<string, string>): TravailPose {
  const n = ++rang;
  const posees: Page[] = pages.map((p) => {
    // Une image déjà posée dans l'atelier ne s'y recopie pas : un lot qui retombe page par
    // page repasserait sinon sur les mêmes fichiers, sous des noms numérotés différents.
    const dejaLa = images.get(p.id);
    const image = dejaLa
      ?? ("contenu" in p ? atelier.deposer(p.nom, p.contenu) : atelier.copier(p.chemin));
    images.set(p.id, image);
    return { id: p.id, image };
  });
  const resultat = atelier.fichier(`resultat-${n}.json`);
  const travail: Travail = { format: FORMAT, langue, pages: posees, resultat };
  const chemin = atelier.fichier(`travail-${n}.json`);
  writeFileSync(chemin, `${JSON.stringify(travail, null, 1)}\n`, "utf8");
  return { travail, chemin, resultat };
}

function lancer(exe: Executant, travail: string, patience: number): void {
  const [programme, ...avant] = exe.commande as [string, ...string[]];
  try {
    execFileSync(programme, [...avant, travail],
                 { timeout: patience, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
  } catch (e) {
    const x = e as NodeJS.ErrnoException & { status?: number; signal?: string; stderr?: string };
    if (x.code === "ENOENT")
      throw new ExecutantAbsent(
        `exécutant introuvable : ${programme}\n` +
        `C'est la commande que déclare ${exe.nom}. Vérifier qu'il est installé et dans le\n` +
        "chemin, ou corriger le fichier de l'exécutant.");
    if (x.code === "ETIMEDOUT" || x.signal === "SIGTERM")
      throw new ExecutantEnPanne(
        `${exe.nom} n'a pas rendu la main en ${Math.round(patience / 1000)} s.\n` +
        "Il a été arrêté ; aucune page n'est enregistrée.");
    // La sortie d'erreur de l'exécutant EST le message utile : la recopier plutôt que de
    // la remplacer par « code de retour 1 », qui n'apprend rien.
    const dit = (x.stderr ?? "").trim();
    throw new ExecutantEnPanne(
      `${exe.nom} s'est arrêté${x.status !== undefined ? ` (code ${x.status})` : ""}.` +
      (dit ? `\n${dit}` : ""));
  }
}

function relire({ travail, resultat }: TravailPose): Resultat {
  let brut: string;
  try { brut = readFileSync(resultat, "utf8"); }
  catch {
    throw new ContratRompu(
      "l'exécutant s'est terminé sans écrire son résultat.\n" +
      `Il devait écrire dans le fichier que le travail lui nommait : ${resultat}`);
  }
  try { return validerResultat(JSON.parse(brut), travail, "le résultat de l'exécutant"); }
  catch (e) {
    if (e instanceof ContratRompu) throw e;
    throw new ContratRompu(`le résultat de l'exécutant n'est pas du JSON — ${(e as Error).message}`);
  }
}
