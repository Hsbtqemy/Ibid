// OCR-1 — le contrat, et rien d'autre.
//
// L'ARBITRAGE, tranché le 19 septembre 2026 : un contrat, pas un moteur. La question
// « d'où vient le moteur » était mal posée — ça dépend d'où l'on est. Un binaire installé
// sur la machine, un conteneur sur un serveur à soi, l'océrisation intégrée d'un
// téléphone : trois exécutants pour le même besoin, et aucun n'a vocation à être LE bon.
//
// Le noyau ne choisit donc pas. Il DÉCRIT : voici des pages, voici la langue attendue,
// rends-moi du texte et dis-moi qui tu es.
//
// ─── Ce qui part, ce qui revient ─────────────────────────────────────────────
//
// Deux fichiers JSON et un argument. Le noyau écrit un TRAVAIL, invoque l'exécutant avec
// le chemin de ce travail pour seul argument, et lit le RÉSULTAT que celui-ci a écrit.
//
// Deux fichiers plutôt qu'un flux sur l'entrée standard : un exécutant écrit en Python,
// en Rust ou en script shell sait lire un fichier JSON, et n'a pas à se soucier de ce que
// son propre runtime imprime sur la sortie standard. Une bibliothèque bavarde suffirait
// sinon à rendre un résultat illisible, et la panne serait incompréhensible.
//
// Pas de shell, jamais : la commande est une LISTE d'arguments, pas une ligne à
// découper. Un chemin avec une espace, une apostrophe dans un nom de dossier, et une
// ligne découpée sur les blancs invoque autre chose que ce qu'on croyait.
//
// ─── Ce que le contrat EXIGE, et pourquoi ────────────────────────────────────
//
// L'exécutant doit SE NOMMER, avec sa version. Ce n'est pas une politesse : sans l'image,
// une océrisation ne se refait pas, et le seul recours le jour où un moteur se révèle
// confondre deux caractères du grec polytonique est de RETROUVER les citations qu'il a
// produites pour les relire. Sans le nom du moteur, on n'a même pas la liste. Un résultat
// anonyme est donc refusé, pas accepté avec un avertissement.
//
// Et la validation est STRICTE — clés inconnues refusées, pages non réclamées refusées.
// C'est la leçon des profils de rendu, payée une fois : le module refusait les VALEURS
// fausses et acceptait les NOMS faux, de sorte qu'une faute de frappe dans une clé
// laissait le défaut s'appliquer pendant que le fichier déclarait autre chose.

import { readFileSync } from "node:fs";
import { Refusable } from "../../noyau/refus.ts";

/** Le numéro de format, des deux côtés. Un exécutant écrit pour une version future doit
 *  être refusé en bloc plutôt qu'interprété à moitié. */
export const FORMAT = 1;

export class ContratRompu extends Refusable {}
export class ExecutantIllisible extends Refusable {}

/** Comment invoquer un exécutant. Un fichier JSON, comme un profil de rendu : un
 *  exécutant se reçoit, se range où l'on veut, et se désigne par le chemin de son
 *  fichier. */
export type Executant = {
  nom: string;
  /** La commande, en LISTE. Le chemin du travail est ajouté en dernier argument. */
  commande: string[];
  note?: string;
  /** Les langues que ce moteur sait lire, quand il le déclare. Facultatif, et utile :
   *  océriser du grec polytonique avec un moteur qui ne connaît que l'anglais ne produit
   *  pas une erreur, ça produit du bruit plausible.
   *
   *  EN ÉTIQUETTES BCP 47, comme partout ailleurs dans la base — `fr`, `grc`, `la`, `he`.
   *  Pas dans les codes du moteur : `tesseract` dit `fra`, `lat`, `deu`, et une citation
   *  en `fr` ne correspondrait à aucun d'eux. C'est à l'exécutant de traduire vers son
   *  propre vocabulaire ; le noyau n'en tient qu'un, et n'a pas de table de conversion à
   *  entretenir. Un `grc` qui est le même des deux côtés ne doit pas faire croire que les
   *  deux vocabulaires coïncident : ils coïncident parfois, c'est tout. */
  langues?: string[];
  /** Un exécutant qui fait sortir les pages de la machine le DÉCLARE. Le noyau ne peut
   *  pas le deviner, et ce chemin ne doit jamais être pris sans qu'on le sache : une page
   *  d'un ouvrage sous droits, un manuscrit photographié sous condition. */
  distant?: boolean;
};

/** Une page à océriser. L'identifiant est celui du noyau, et c'est par lui que le
 *  résultat se recolle : l'ordre d'un tableau ne se vérifie pas, un identifiant si. */
export type Page = { id: string; image: string };

export type Travail = {
  format: number;
  /** L'étiquette de langue attendue. Transmise toujours : aucun moteur ne devine le grec
   *  polytonique, et celui qui suppose l'anglais rend du latin approximatif. */
  langue: string;
  pages: Page[];
  /** Où l'exécutant doit écrire son résultat. Nommé par le noyau, jamais deviné. */
  resultat: string;
};

/** Ce qu'une page rend : du texte, ou un échec nommé. Jamais les deux, jamais ni l'un ni
 *  l'autre — une page vide qui passerait pour du texte deviendrait une citation vide. */
export type PageRendue =
  | { id: string; texte: string; confiance?: number }
  | { id: string; echec: string };

export type Resultat = {
  format: number;
  moteur: { nom: string; version: string };
  pages: PageRendue[];
};

// ─── la validation ───────────────────────────────────────────────────────────

const CLES_EXECUTANT = ["nom", "commande", "note", "langues", "distant"];
const CLES_RESULTAT = ["format", "moteur", "pages"];
const CLES_MOTEUR = ["nom", "version"];
const CLES_PAGE = ["id", "texte", "confiance", "echec"];

const objet = (v: unknown, quoi: string, provenance: string): Record<string, unknown> => {
  if (typeof v !== "object" || v === null || Array.isArray(v))
    throw new ContratRompu(`${provenance} : ${quoi} doit être un objet`);
  return v as Record<string, unknown>;
};

const clesConnues = (o: Record<string, unknown>, connues: readonly string[],
                     quoi: string, provenance: string, classe: typeof ContratRompu) => {
  const inconnues = Object.keys(o).filter((k) => !connues.includes(k));
  if (inconnues.length)
    throw new classe(
      `${provenance} : ${quoi} porte ${inconnues.length > 1 ? "des clés inconnues" : "une clé inconnue"} — ` +
      `${inconnues.join(", ")}.\nConnues : ${connues.join(", ")}.`);
};

const texteNonVide = (v: unknown, quoi: string, provenance: string,
                      classe: typeof ContratRompu): string => {
  if (typeof v !== "string" || !v.trim())
    throw new classe(`${provenance} : ${quoi} doit être un texte non vide`);
  return v;
};

/** Vérifie et complète la déclaration d'un exécutant. Ce qu'elle déclare de faux doit se
 *  dire, et non produire une invocation silencieusement différente. */
export function validerExecutant(brut: unknown, provenance: string): Executant {
  const o = objet(brut, "un exécutant", provenance);
  clesConnues(o, CLES_EXECUTANT, "l'exécutant", provenance, ExecutantIllisible);
  const nom = texteNonVide(o.nom, "nom", provenance, ExecutantIllisible);
  if (!Array.isArray(o.commande) || !o.commande.length
      || o.commande.some((x) => typeof x !== "string" || !x))
    throw new ExecutantIllisible(
      `${provenance} : commande doit être une LISTE d'arguments non vides, ` +
      `par exemple [\"python3\", \"/chemin/ocr.py\"].\n` +
      "Une ligne à découper sur les blancs invoquerait autre chose dès qu'un chemin " +
      "contient une espace.");
  if (o.langues !== undefined
      && (!Array.isArray(o.langues) || o.langues.some((x) => typeof x !== "string" || !x)))
    throw new ExecutantIllisible(`${provenance} : langues doit être une liste d'étiquettes`);
  if (o.distant !== undefined && typeof o.distant !== "boolean")
    throw new ExecutantIllisible(`${provenance} : distant vaut true ou false`);
  if (o.note !== undefined && typeof o.note !== "string")
    throw new ExecutantIllisible(`${provenance} : note doit être un texte`);
  return {
    nom,
    commande: o.commande as string[],
    ...(o.note !== undefined ? { note: o.note as string } : {}),
    ...(o.langues !== undefined ? { langues: o.langues as string[] } : {}),
    ...(o.distant !== undefined ? { distant: o.distant as boolean } : {}),
  };
}

/** Un exécutant, par le chemin de son fichier. */
export function executant(chemin: string): Executant {
  let texte: string;
  try { texte = readFileSync(chemin, "utf8"); }
  catch {
    throw new ExecutantIllisible(
      `exécutant introuvable : ${chemin}\n` +
      "Un exécutant est un fichier JSON qui dit comment l'invoquer :\n" +
      '  { "nom": "tesseract-local", "commande": ["ocr-ibid"], "langues": ["grc", "fra"] }');
  }
  try { return validerExecutant(JSON.parse(texte), chemin); }
  catch (e) {
    if (e instanceof ExecutantIllisible) throw e;
    throw new ExecutantIllisible(`${chemin} : JSON illisible — ${(e as Error).message}`);
  }
}

/** Vérifie le résultat CONTRE le travail qui l'a demandé.
 *
 *  Le recollement par identifiant est ce qui compte : un exécutant qui rend ses pages
 *  dans un autre ordre, qui en oublie une ou qui en invente une doit être refusé. Recoller
 *  sur la position produirait des citations attribuées à la mauvaise page, ce qui ne se
 *  voit pas — la pire des pannes pour un outil dont la raison d'être est la référence. */
export function validerResultat(brut: unknown, travail: Travail, provenance: string): Resultat {
  const o = objet(brut, "un résultat", provenance);
  clesConnues(o, CLES_RESULTAT, "le résultat", provenance, ContratRompu);

  if (o.format !== FORMAT)
    throw new ContratRompu(
      `${provenance} : résultat au format ${String(o.format)}, ce noyau lit le format ${FORMAT}`);

  const moteur = objet(o.moteur, "moteur", provenance);
  clesConnues(moteur, CLES_MOTEUR, "moteur", provenance, ContratRompu);
  const nom = texteNonVide(moteur.nom, "moteur.nom", provenance, ContratRompu);
  const version = texteNonVide(moteur.version, "moteur.version", provenance, ContratRompu);

  if (!Array.isArray(o.pages))
    throw new ContratRompu(`${provenance} : pages doit être une liste`);

  const attendues = new Map(travail.pages.map((p) => [p.id, p]));
  const vues = new Set<string>();
  const pages: PageRendue[] = [];

  for (const brute of o.pages) {
    const p = objet(brute, "une page", provenance);
    clesConnues(p, CLES_PAGE, "une page", provenance, ContratRompu);
    const id = texteNonVide(p.id, "page.id", provenance, ContratRompu);
    if (!attendues.has(id))
      throw new ContratRompu(
        `${provenance} : le résultat rend une page qui n'était pas demandée — ${id}`);
    if (vues.has(id))
      throw new ContratRompu(`${provenance} : la page ${id} est rendue deux fois`);
    vues.add(id);

    if (p.echec !== undefined) {
      if (p.texte !== undefined)
        throw new ContratRompu(
          `${provenance} : la page ${id} rend à la fois un texte et un échec`);
      pages.push({ id, echec: texteNonVide(p.echec, `page ${id} : echec`, provenance, ContratRompu) });
      continue;
    }

    // Un texte vide n'est pas une océrisation, c'est un échec — et le dire ici évite
    // qu'une version vide entre en base et passe pour une citation.
    if (typeof p.texte !== "string")
      throw new ContratRompu(`${provenance} : la page ${id} ne rend ni texte ni échec`);
    if (!p.texte.trim()) {
      pages.push({ id, echec: "le moteur n'a rien lu sur cette page" });
      continue;
    }

    if (p.confiance !== undefined) {
      // Bornée, et refusée hors bornes : deux moteurs qui rendent l'un 0,87 et l'autre 87
      // se mélangeraient sans que rien ne le dise, et « confiance basse » cesserait de
      // vouloir dire quelque chose.
      if (typeof p.confiance !== "number" || !Number.isFinite(p.confiance)
          || p.confiance < 0 || p.confiance > 1)
        throw new ContratRompu(
          `${provenance} : la page ${id} rend une confiance de ${String(p.confiance)} — ` +
          "attendu un nombre entre 0 et 1.\nUn moteur qui compte en pourcentage doit diviser.");
    }

    pages.push({
      id, texte: p.texte,
      ...(p.confiance !== undefined ? { confiance: p.confiance as number } : {}),
    });
  }

  const manquantes = [...attendues.keys()].filter((id) => !vues.has(id));
  if (manquantes.length)
    throw new ContratRompu(
      `${provenance} : ${manquantes.length} page(s) demandée(s) sans réponse — ` +
      `${manquantes.join(", ")}.\nUn exécutant doit répondre à chaque page, par un texte ` +
      "ou par un échec nommé.");

  return { format: FORMAT, moteur: { nom, version }, pages };
}
