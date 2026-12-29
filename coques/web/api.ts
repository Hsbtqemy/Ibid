// IHM-1 — la couture.
//
// Ce que l'écran a le droit de demander, et rien de plus. Aucune requête SQL ne part
// d'ici : chaque route appelle une fonction du noyau, qui reste le seul écrivain et le
// seul à décider. L'écran affiche ce qu'on lui rend.
//
// Testable sans navigateur, et c'est une exigence de la fiche plutôt qu'un confort : ce
// qui ne vit qu'à l'écran n'est couvert par rien. La couture est donc une fonction pure
// de (requête → réponse), et le service HTTP qui l'enveloppe ne fait que du transport.
//
// Les refus nommés du noyau deviennent des réponses lisibles ; ce qui n'est pas nommé
// remonte, parce qu'une erreur inconnue déguisée en message d'utilisateur est un défaut
// qu'on ne retrouve plus.

import { reporter, type Marque } from "../../noyau/modele/mise-en-forme.ts";
import type { DatabaseSync } from "node:sqlite";
import { auteursCites } from "../../noyau/recherche/auteurs.ts";
import { chercher, conceptsPortes, manques, RechercheVide, AdresseIndicible, type Sens } from "../../noyau/recherche/chercher.ts";
import { champsDe } from "../../noyau/recherche/colonnes.ts";
import { apercus, livreAPreciser } from "../../noyau/recherche/apercu.ts";
import { voir } from "../../noyau/modele/voir.ts";
import { accepter, marquerAVerifier } from "../../noyau/modele/ocr.ts";
import {
  etatDuLot, classerLot, declasserLot, rangerLot, sortirLot, travailLot, aVerifierLot, supprimerLot, corrigerLot,
  type Cochee,
} from "../../noyau/modele/lot.ts";
import { aModifier, modifier, type ModifVersion } from "../../noyau/modele/modifier.ts";
import { ficheDOeuvre, decrireOeuvre, diviser, retirerDivision } from "../../noyau/modele/fiche-oeuvre.ts";
import { defautsDeCopie, reparer, langueProposee, GENRES, type Genre } from "../../noyau/typo/defauts.ts";
import { doublonsProbables, tagsQuiSeRessemblent } from "../../noyau/recherche/approchant.ts";
import { base } from "../../noyau/typo/langue.ts";
import { recherches, recherche as rechercheSauvee } from "../../noyau/recherche/sauvegardees.ts";
import { TexteIndicible, type Predicat } from "../../noyau/recherche/predicat.ts";
import {
  tous as tousLesConcepts, passages, ancetres as ancetresDuConcept, concept as leConcept, fusionner, declarerDistincts,
  liberer, promouvoir as rangerLeConcept, renommer as renommerConcept, supprimer as supprimerConcept,
} from "../../noyau/modele/concepts.ts";
import {
  collections, contenu, citer as citerDans, creerCollection, renommerCollection, noterCollection, usagesDe, retirerUsage,
  collection as collectionDe, ecarterUsage, noterLaCopie, ordonnerUsages, travaux, poserClaim,
  arbreDesTravaux, sousTravaux, deplacerCollection, ordonnerSousTravaux, cheminDuTravail,
} from "../../noyau/modele/collections.ts";
import { versionDeRepli } from "../../noyau/modele/travail.ts";
import {
  relireLeTravail, garderLaRelecture, relectureGardee, trancherLApprochant, oublierLaRelecture,
} from "../../noyau/rendu/relecture.ts";
import { ArchiveIllisible } from "../../noyau/rendu/zip.ts";
import { exporterLeTravail } from "../../noyau/rendu/exporter.ts";
import {
  creer as creerConcept, affecter, retirer, conceptsDe,
} from "../../noyau/modele/concepts.ts";
import { designer } from "../../noyau/modele/designer.ts";
import {
  arbre, creer as creerDossier, renommer as renommerDossier, deplacer as deplacerDossier,
  supprimer as supprimerDossier, ranger as rangerDansDossier, sortir as sortirDuDossier,
  dossiersDe, dossier as dossierDe, total as totalDeLaBase, nonClasses,
} from "../../noyau/modele/dossiers.ts";
import {
  versionner, versionsDe,
  type Role,
} from "../../noyau/modele/versionner.ts";
import { perimees, muettes, indexer, AVIS_MUETTE } from "../../noyau/modele/indexer.ts";
import {
  parVersion, saisir, derniereSaisie, systemes, recu, ROLES, AUTORITES, RoleInconnue, AutoriteInconnue,
  type Trouvee,
} from "../../noyau/modele/saisie.ts";
import { auteurDuLivre, editions, nommerEdition } from "../../noyau/modele/editions.ts";
import {
  CHAMPS_DU_LIVRE, publicationDe, decrireLeLivre, type Publication,
} from "../../noyau/modele/publication.ts";
import { Refusable } from "../../noyau/refus.ts";
import { commencer } from "../../noyau/modele/transaction.ts";
import {
  oeuvreDeTitre, auteurDeNom, nomEtPrenom, nomDeListe, reconnaitreLAuteur, oeuvres as toutesLesOeuvres, personnes as toutesLesPersonnes,
  citationsParOeuvre, citationsParTraducteur,
} from "../../noyau/modele/oeuvres.ts";
import { adresseDemandee, OPTIONS_DE_L_ADRESSE, rangs }
  from "../../noyau/modele/entree.ts";
import {
  lire as lireLaPage, passageRetenu, joindre, type Attente,
} from "../../noyau/modele/oceriser.ts";
import { lireDesOctets, lireAppleBooks, recueillir, type Lecture } from "../../noyau/import/recueil.ts";
import type { ChoixDuRecueil } from "../../noyau/import/liseuse.ts";
import { AppleBooksProtege } from "../../noyau/import/apple-books.ts";
import { ouvrirLeReglage, quiLit } from "./acces.ts";
import { suggererGraphie } from "../../noyau/recherche/graphie.ts";
import { type Executant } from "../../outils/ocr/contrat.ts";
import { profil, livres, ProfilIllisible } from "../../noyau/rendu/profils.ts";
import { monter } from "../../noyau/rendu/sortie.ts";
import { estDroiteAGauche } from "../../noyau/rendu/typographie.ts";
import { annoncerLocator } from "../../noyau/rendu/formes.ts";
import { notesDeLecture } from "../../noyau/zotero/notes.ts";
import { chercherNotices, noticeChoisie, bibliothequeDeLaBase, bibliothequeEtProvenance } from "../../noyau/zotero/notices.ts";
import {
  reglages, poserBibliothequeZotero, dossierDeSauvegarde, sauvegardesFaites, sauvegarderMaintenant,
  restaurerDansUneBaseNeuve, comptesDeLaBase,
} from "../../noyau/modele/reglages.ts";
import { cheminDemande, fichierPourLeNom } from "./bases.ts";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { rapatrier } from "../../noyau/zotero/cache.ts";
import {
  compterDues, repondre, suspendre, reprendre, Introuvable as CarteIntrouvable, type Mode, type Trou,
} from "../../noyau/memo/cartes.ts";
import { prochaine, echeanceSuivante, MODES as LIBELLES, TOUS_LES_MODES, type Bloc }
  from "../../noyau/memo/seance.ts";
import { exercices, apprendre, apprendreLot } from "../../noyau/memo/apprendre.ts";
import { motsDe, proposerMasque } from "../../noyau/memo/creation.ts";
import { sansTerminal } from "./gestes.ts";
import { reglage, ReglageIllisible } from "../../noyau/memo/reglage.ts";
import { ENCORE, DIFFICILE, BIEN, FACILE, type Note } from "../../noyau/memo/fsrs.ts";

/** Le sens d'écriture vient du noyau, comme pour les résultats de recherche : le
 *  navigateur devinerait d'après les caractères, et une citation hébraïque peut commencer
 *  par un chiffre. */
const enFace = (blocs: readonly Bloc[]) => blocs.map((b) =>
  (b.quoi === "citation" ? { ...b, sens: estDroiteAGauche(b.langue) ? "rtl" : "ltr" } : b));

export type Requete = {
  methode: string;
  chemin: string;
  parametres: URLSearchParams;
  corps?: unknown;
};

export type Reponse = { statut: number; corps: unknown };

/** Ce que le SERVICE apporte et que la requête ne dit pas : l'exécutant choisi au
 *  lancement, et les lectures en attente entre les deux temps du geste d'océrisation.
 *
 *  Un paramètre et non un module d'état : la couture reste une fonction de ses entrées,
 *  et les essais peuvent lui donner un exécutant de leur fabrication. */
/** Où en est une mise à jour de l'appli de bureau. Le bandeau la dit sur chaque écran. */
export type MiseAJour = {
  etape: "proposee" | "sans-installeur" | "telechargement" | "prete" | "installation" | "a-la-main" | "echec";
  numero: string; actuelle: string;
  /** Le téléchargement, en octets, et la part déjà reçue, de 0 à 1. */
  taille?: number; part?: number;
  message?: string;
};
export const GESTES_DE_MISE_A_JOUR = ["telecharger", "installer", "ouvrir", "nouveautes", "plus-tard"] as const;
export type GesteDeMiseAJour = typeof GESTES_DE_MISE_A_JOUR[number];

export type Contexte = {
  executant?: Executant | null; attente?: Attente;
  /** Vrai dans l'appli de bureau, qui ne se relance pas avec un moteur d'océrisation. */
  appli?: boolean;
  /** Les mises à jour, que seule l'appli de bureau sait trouver et installer. */
  miseAJour?: { etat(): MiseAJour | null; faire(geste: GesteDeMiseAJour): void };
  /** Le dossier `Documents` d'Apple Books. Absent : celui du Mac où tourne le service. */
  appleBooks?: string;
  /** Ouvre « Accès complet au disque ». Absent : le vrai réglage de ce Mac. */
  ouvrirReglage?: () => Promise<void>;
  /** La base tenue, les récentes, et le changement sur place. Absent : un appel sans
   *  service — un essai, une commande —, qui ne sait pas changer de base. */
  bases?: {
    ouverte(): { chemin: string; nom: string };
    recentes(): Array<{ chemin: string; nom: string; ouverteLe: string; existe: boolean }>;
    changer(chemin: string, creer: boolean): void;
    oublier(chemin: string): void;
    /** Vrai quand il n'y en a qu'une et qu'il n'y en aura pas d'autre : l'essai en ligne.
     *  Le bandeau la nomme alors sans ouvrir de menu. */
    seule?: boolean;
  };
  /** Ce que seule l'appli de bureau sait faire : la fenêtre « Ouvrir » du système, et
   *  montrer la base ouverte dans le Finder ou l'Explorateur. */
  bureau?: { choisirUneBase(): Promise<string | null>; montrerLaBase(): void };
  /** Où joindre Zotero pour la recherche de notice. Absent : l'API locale à son adresse
   *  ordinaire, et la bibliothèque que la base connaît. Les essais y mettent un faux. */
  zotero?: { baseLocale?: string; bibliotheque?: string | null };
};

/** Les notices déjà demandées à Zotero pendant ce service, par clé. L'aperçu de la
 *  saisie se recalcule à chaque frappe : sans ce relais, chaque lettre retournait
 *  chercher la même notice. Borné, et vidé avec le service. */
const NOTICES_VUES = new Map<string, unknown>();
async function laNotice(
  type: "users" | "groups", bibliotheque: string, cle: string, ctx: Contexte,
): Promise<unknown> {
  const k = `${type}/${bibliotheque}/${cle}`;
  if (NOTICES_VUES.has(k)) return NOTICES_VUES.get(k);
  const item = await noticeChoisie(bibliotheque, cle,
    { type, ...(ctx.zotero?.baseLocale ? { baseLocale: ctx.zotero.baseLocale } : {}) });
  if (NOTICES_VUES.size >= 32) NOTICES_VUES.delete(NOTICES_VUES.keys().next().value!);
  NOTICES_VUES.set(k, item);
  return item;
}


/** Un objet JSON de chaînes, tel qu'un paramètre de requête le porte : « par ouvrage ».
 *  Tout le reste est refusé en le nommant — une valeur qui n'est pas une chaîne ne se
 *  devine pas plus qu'un booléen. */
function tableDeChaines(brut: string, nom: string): Record<string, string> {
  let lu: unknown;
  try { lu = JSON.parse(brut); } catch { throw new Refus(`« ${nom} » n'est pas du JSON lisible.`); }
  if (!lu || typeof lu !== "object" || Array.isArray(lu))
    throw new Refus(`« ${nom} » attend un objet, ouvrage par ouvrage.`);
  for (const [k, v] of Object.entries(lu))
    if (typeof v !== "string") throw new Refus(`« ${nom} » : la valeur de « ${k} » n'est pas une chaîne.`);
  return lu as Record<string, string>;
}

/** Ce qu'on n'importe pas : « tout l'ouvrage », ou une liste de clés. */
function laisserDit(v: unknown): Record<string, true | string[]> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Refus("« laisser » attend un objet, ouvrage par ouvrage.");
  for (const [k, x] of Object.entries(v))
    if (x !== true && !(Array.isArray(x) && x.every((c) => typeof c === "string")))
      throw new Refus(`« laisser » : « ${k} » vaut true, ou une liste de clés.`);
  return v as Record<string, true | string[]>;
}

/** Les choix de l'annonce, en tête du corps de `/api/recueillir`.
 *
 *  Ils n'ont pas de borne — un livre porte des centaines de surlignages —, et une adresse en
 *  a une. Le corps est donc « les choix, puis le fichier », et `choix` dit combien d'octets
 *  prennent les premiers. */
function choixEtFichier(octets: Uint8Array, longueur: string | null): { choix: ChoixDuRecueil; fichier: Uint8Array } {
  if (longueur === null) return { choix: {}, fichier: octets };
  const n = Number(longueur);
  if (!Number.isInteger(n) || n <= 0 || n > octets.length) throw new Refus("« choix » dit une longueur que le corps n'a pas.");
  let lu: unknown;
  try { lu = JSON.parse(Buffer.from(octets.subarray(0, n)).toString("utf8")); }
  catch { throw new Refus("les choix, en tête du corps, ne sont pas du JSON lisible."); }
  const dit = seulement(lu, ["laisser", "corriger"]);
  const corriger: Record<string, { titre?: string; auteurs?: string }> = {};
  if (dit.corriger !== undefined) {
    if (!dit.corriger || typeof dit.corriger !== "object" || Array.isArray(dit.corriger))
      throw new Refus("« corriger » attend un objet, ouvrage par ouvrage.");
    for (const [k, v] of Object.entries(dit.corriger)) corriger[k] = titreEtAuteursDits(seulement(v, ["titre", "auteurs"]));
  }
  return { choix: { ...(dit.laisser !== undefined ? { laisser: laisserDit(dit.laisser) } : {}), corriger },
           fichier: octets.subarray(n) };
}

/** Le titre et les auteurs d'un livre, tels qu'un écran les envoie : absents, ou des textes. */
function titreEtAuteursDits(d: Record<string, unknown>): { titre?: string; auteurs?: string } {
  const r: { titre?: string; auteurs?: string } = {};
  for (const n of ["titre", "auteurs"] as const) {
    if (d[n] === undefined) continue;
    if (typeof d[n] !== "string") throw new Refus(`« ${n} » est un texte`);
    r[n] = d[n];
  }
  return r;
}

/** Ce que la couture sait rendre lisible : tout refus que le noyau NOMME.
 *
 *  ÉNUMÉRÉ AUPARAVANT, route par route, et la liste manquait. Le 22 septembre,
 *  le refus du locator étiqueté puis celui de la langue ont été ajoutés à la liste de
 *  `/api/citer`
 *  et pas à celle de `/api/versionner` : une langue mal écrite envoyée depuis l'écran ne
 *  rendait pas un refus, elle SORTAIT du service avec sa pile. Une liste vieillit à
 *  chaque erreur ajoutée et son défaut ne se voit qu'en tombant sur le cas.
 *
 *  `RangeError` en plus du type : elle vient de la lecture des rangs d'une adresse, où
 *  elle est le refus normal d'un intervalle impossible. C'est la seule exception, et
 *  elle est nommée ici plutôt que répétée cinq fois. */
const estUnRefus = (e: unknown): boolean =>
  e instanceof Refusable || e instanceof RangeError;

export class Refus extends Error {}

/** Pourquoi rien ne peut océriser, et ce qu'on y peut. Le seul endroit où une commande
 *  reste à l'écran : brancher un moteur ne se fait encore qu'au lancement du service. */
const sansMoteur = (ctx: Contexte): string => ctx.appli
  ? "L'appli ne sait pas encore lire une photo de page. En attendant, recopier le passage " +
    "dans « + Ajouter »."
  : "Aucun moteur d'océrisation n'a été donné au service.\n" +
    "Le relancer avec : npm run coque -- --executant outils/ocr/moteurs/ibid-ocr.json";

/** Le profil demandé, ou un refus lisible. Deux routes le veulent — le rendu et la
 *  révision —, et une carte doit porter la typographie du rendu, jamais une forme à
 *  elle. Une seule lecture, donc une seule façon de se tromper. */
function leProfil(nom: string | null) {
  try { return profil(nom ?? "francais"); }
  catch (e) {
    if (e instanceof ProfilIllisible) throw new Refus(e.message);
    throw e;
  }
}

/** Le style CSL, lu une fois par nom. Relire un fichier de style à chaque rendu coûte
 *  plus que tout le reste de la requête, et un style ne change pas pendant une séance. */
const styles = new Map<string, string>();

async function styleXml(nom: string | null, dossier: string | null): Promise<string | null> {
  if (!nom) return null;
  const cle = `${dossier ?? ""}::${nom}`;
  const deja = styles.get(cle);
  if (deja !== undefined) return deja;

  const { installation, lireStyle, recenser, StyleIntrouvable } =
    await import("../../noyau/rendu/styles.ts");
  const chez = dossier ? recenser(dossier) : installation();
  if (!chez)
    throw new Refus("aucun dossier de données Zotero trouvé : les références sortent dans la forme minimale.");
  try {
    const xml = lireStyle(nom, chez);
    styles.set(cle, xml);
    return xml;
  } catch (e) {
    if (e instanceof StyleIntrouvable) throw new Refus(e.message);
    throw e;
  }
}

/** Le prédicat, construit à partir de ce que l'écran envoie.
 *
 *  Des IDENTIFIANTS, jamais des libellés : c'est la règle de MOD-2, et elle vaut ici
 *  autant qu'ailleurs — un écran qui enverrait « mimèsis » ferait de la recherche une
 *  chaîne, donc une chose qui meurt au premier renommage. */
function predicat(p: URLSearchParams): Predicat {
  return {
    texte: p.get("texte") ?? undefined,
    accentsExacts: p.get("accents") === "1",
    concepts: p.getAll("tag"),
    conceptsStricts: p.get("strict") === "1",
    conceptsTous: p.get("tous-les-tags") === "1",
    collections: p.getAll("collection"),
    // Les dossiers, sous-dossiers compris sauf demande contraire : la case « avec les
    // sous-dossiers » est cochée d'office, et c'est sa forme décochée qui voyage.
    dossiers: p.getAll("dossier"),
    dossiersStricts: p.get("sous-dossiers") === "0",
    nonClasses: p.get("non-classees") === "1",
    sans: p.getAll("sans"),
    // « Toute la base », demandée en toutes lettres : la Bibliothèque s'ouvre dessus.
    tout: p.get("tout") === "1",
    langues: p.getAll("langue"),
    editions: p.getAll("edition"),
    oeuvres: p.getAll("oeuvre"),
    auteurs: p.getAll("auteur"),
    traducteurs: p.getAll("traducteur"),
    aVerifier: p.get("a-verifier") === "1",
    moteur: p.get("moteur") ?? undefined,
    claim: p.get("claim") ?? undefined,
    roles: p.getAll("role"),
    autorites: p.getAll("autorite"),
    // Les mêmes noms de champs qu'au formulaire de saisie, lus par la même fonction
    // que la commande : « 514 a » veut dire la même chose partout.
    ...(p.get("systeme")
      ? { adresse: {
          systeme: p.get("systeme")!,
          ...(rangs(p.get("composantes") ?? undefined).length ? { debut: rangs(p.get("composantes")!) } : {}),
          ...(rangs(p.get("jusqu-a") ?? undefined).length ? { fin: rangs(p.get("jusqu-a")!) } : {}),
          ...(p.get("libelle") ? { libelle: p.get("libelle")! } : {}),
        } }
      : {}),
  };
}

/** Les champs qu'une route LIT, et le refus de tout autre.
 *
 *  Les commandes refusent une option inconnue depuis ce matin, parce qu'une option
 *  ignorée fait entrer la citation sans ce qu'elle portait en annonçant que tout va bien.
 *  La couture, elle, acceptait n'importe quel champ et n'en lisait que les siens — même
 *  défaut, quatrième fois dans la journée, et de l'autre côté du même noyau.
 *
 *  Ce n'est pas de la rigueur pour la rigueur : un écran qui envoie `autorite` à une route
 *  qui ne la lit pas croit avoir posé une autorité. Le silence est ici, pas dans le
 *  noyau. */
// La MÊME liste que les commandes : elle vit dans `entree.ts`, à côté de la fonction qui
// la lit. Deux copies, et le jour où l'adresse gagne une option, une porte sur deux la
// refuse — ce qui est la forme exacte des six fautes réparées cette semaine.
const CHAMPS_ADRESSE = OPTIONS_DE_L_ADRESSE;

function seulement(corps: unknown, lus: readonly string[]): Record<string, unknown> {
  const dit = (corps ?? {}) as Record<string, unknown>;
  const hors = Object.keys(dit).filter((k) => !lus.includes(k));
  if (hors.length)
    throw new Refus(
      `champ inconnu : ${hors.join(", ")}\n` +
      "Ignoré, il aurait laissé croire qu'il portait quelque chose.\n" +
      `Ceux que cette demande lit : ${lus.join(", ")}`);
  return dit;
}

/** Un OUI qui n'accepte que `true` ou `false`.
 *
 *  `dit.tout === true` traitait « oui », `1` et `"true"` comme un non, donc faisait le
 *  contraire de ce qu'on demandait, en silence. Un écran qui se tromperait de forme
 *  verrait sa citation entrer entière quand il voulait un fragment, ou son thème posé
 *  quand il voulait le retirer. */
function oui(dit: Record<string, unknown>, nom: string): boolean {
  const v = dit[nom];
  if (v === undefined || v === false) return false;
  if (v === true) return true;
  throw new Refus(
    `« ${nom} » se dit par oui ou par non, et vaut ${JSON.stringify(v)}.\n` +
    "Tout le reste ferait le contraire de ce qui est demandé, sans le dire.");
}

const entier = (v: string | null, defaut: number): number => {
  if (v === null) return defaut;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Refus(`« ${v} » n'est pas un nombre`);
  return Math.trunc(n);
};

/** Les citations à rendre, lues PAR IDENTIFIANT.
 *
 *  Et non par l'index de repli, comme c'était le cas : une clé périmée exclut une
 *  citation des recherches par le texte, mais pas de celles par tag ou par collection.
 *  L'écran pouvait donc lister une citation et refuser ensuite de la copier. Rendre une
 *  citation n'a aucune raison de dépendre de l'index de recherche. */
function versions(db: DatabaseSync, ids: readonly string[]): Trouvee[] {
  return ids.map((id) => {
    const t = parVersion(db, id);
    if (!t) throw new Refus(`aucune citation ${id}`);
    return t;
  });
}

/** Ce que la saisie pose AUTOUR du texte, dans la transaction de `/api/citer` : la
 *  traduction tout de suite, les tags, les dossiers, l'usage dans un travail. Un refus de
 *  l'un d'eux annule tout — une citation n'entre pas à moitié classée. */
/** La mise en forme que l'écran envoie avec un texte. Sa FORME se contrôle ici ; ses bornes
 *  et ses genres, le noyau les juge contre le texte. */
function marquesDites(v: unknown): Marque[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) throw new Refus("« marques » est une liste");
  return v.map((x) => {
    const m = seulement(x, ["kind", "debut", "fin"]);
    return { kind: m.kind as Marque["kind"], debut: Number(m.debut), fin: Number(m.fin) };
  });
}

/** Ce que l'écran dit d'un livre. Refuse un champ inconnu ; rend ceux qui sont là. */
function publicationDite(x: unknown): Partial<Publication> {
  const d = seulement(x, CHAMPS_DU_LIVRE);
  for (const [n, v] of Object.entries(d))
    if (v !== null && typeof v !== "string") throw new Refus(`« ${n} » est un texte`);
  return d as Partial<Publication>;
}

function poserLaSuite(
  db: DatabaseSync, pose: { passage: string; version: string }, dit: Record<string, unknown>,
  livreDuTexte: string | null = null,
): { traduction: string | null; tags: string[]; dossiers: string[]; usage: string | null } {
  const chaines = (nom: string): string[] => {
    const v = dit[nom];
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string"))
      throw new Refus(`« ${nom} » est une liste de mots, et vaut ${JSON.stringify(v)}.`);
    return (v as string[]).map((x) => x.trim()).filter(Boolean);
  };
  let traduction: string | null = null;
  if (dit.traduction !== undefined && dit.traduction !== null) {
    const t = seulement(dit.traduction, ["texte", "marques", "langue", "page", "edition", "meme-livre", "traducteur", "traducteur-tri"]);
    const mot = (n: string) => (typeof t[n] === "string" ? (t[n] as string).trim() : "");
    // « le même livre » (édition bilingue) se dit par un drapeau, et non en recopiant
    // l'identifiant du livre du texte : quand ce livre est une notice de Zotero ou un nom
    // donné à la main, il n'a pas encore d'identifiant au moment où l'écran envoie.
    const memeLivre = oui(t, "meme-livre") && livreDuTexte ? livreDuTexte : "";
    // Une traduction vide est une case dépliée et laissée blanche : rien à poser.
    if (mot("texte")) {
      traduction = versionner(db, {
        passage: pose.passage, texte: String(t.texte), langue: mot("langue"),
        marques: marquesDites(t.marques) ?? [],
        ...(mot("edition") || memeLivre ? { edition: mot("edition") || memeLivre } : {}),
        ...(mot("page") ? { locator: mot("page"), typeLocator: "page" as const } : {}),
        ...(mot("traducteur") ? { traducteur: mot("traducteur"), traducteurTri: mot("traducteur-tri") || null } : {}),
        derivedeDe: pose.version,
      });
    }
  }
  const tags = chaines("tags");
  for (const tag of tags) affecter(db, pose.passage, creerConcept(db, tag).id);
  const dossiers = chaines("dossiers");
  for (const d of dossiers) rangerDansDossier(db, pose.passage, d);
  let usage: string | null = null;
  const travail = typeof dit.travail === "string" ? dit.travail.trim() : "";
  const claim = typeof dit.claim === "string" ? dit.claim.trim() : "";
  if (travail) {
    const col = creerCollection(db, travail);
    usage = citerDans(db, { passage: pose.passage, collection: col.id, ...(claim ? { claim } : {}),
                            versions: [pose.version] }).id;
  } else if (claim) {
    throw new Refus("ce que la citation établit se dit dans un chantier : nommer aussi le chantier.");
  }
  return { traduction, tags, dossiers, usage };
}

/** La couture : ce que `repondreA` rend, sans aucune commande de terminal dans ce qui se lit. */
export async function traiter(db: DatabaseSync, r: Requete, ctx: Contexte = {}): Promise<Reponse> {
  const { statut, corps } = await repondreA(db, r, ctx);
  return { statut, corps: sansTerminal(corps) };
}

async function repondreA(db: DatabaseSync, r: Requete, ctx: Contexte): Promise<Reponse> {
  const { chemin, parametres: p } = r;

  try {
    if (r.methode === "GET" && chemin === "/api/etat") {
      return {
        statut: 200,
        corps: {
          profils: livres(),
          // Le nombre de clés périmées est un fait d'invariant 7, pas une statistique :
          // tant qu'il n'est pas nul, aucune liste de cette base n'est entière.
          perimees: perimees(db),
          // Une clé vide n'est pas un index en retard : elle est à jour et muette. Le
          // compte est ici parce que l'écran doit le porter aussi visiblement que la
          // console, et parce qu'il ne se déduit d'aucun autre chiffre.
          muettes: muettes(db),
          concepts: tousLesConcepts(db).length,
          collections: collections(db).length,
          dossiers: arbre(db).length,
        },
      };
    }

    if (r.methode === "GET" && chemin === "/api/chercher") {
      let reponse;
      let demande: Predicat;
      try {
        // Une recherche sauvegardée se REJOUE : son prédicat, tel qu'enregistré, et rien
        // d'autre — y mêler les champs de l'écran en ferait une autre recherche sous le
        // même nom. Seuls l'ordre et la page s'y ajoutent, qui ne changent pas la liste.
        const sauvee = p.get("recherche");
        demande = sauvee ? rechercheSauvee(db, sauvee).predicat : predicat(p);
        reponse = chercher(db, demande, {
          page: entier(p.get("page"), 20),
          depuis: entier(p.get("depuis"), 0),
          // Le noyau refuse un ordre qu'il ne connaît pas, nommément.
          ...(p.get("ordre") ? { ordre: p.get("ordre")! } : {}),
          ...(p.get("sens") ? { sens: p.get("sens") as Sens } : {}),
        });
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
      // Le sens d'écriture se décide PAR L'ÉTIQUETTE DE LANGUE, et cette règle vit dans
      // le noyau — « une citation hébraïque peut commencer par un chiffre », dit-il.
      // L'écran ne doit ni la redécider ni s'en remettre à l'heuristique du navigateur,
      // qui regarde les caractères. La couture la transporte, c'est tout.
      // Les notes de lecture en une requête, et non une par ligne.
      const notes = notesDeLecture(db, reponse.trouvailles.map((t) => t.version));
      // Ce que les colonnes de la Bibliothèque montrent d'un passage — langues, tags,
      // œuvre, la traduction sous l'original —, pour toute la page en une fois.
      const vus = apercus(db, reponse.trouvailles.map((t) => t.passage));
      const champs = champsDe(db, reponse.trouvailles.map((t) => t.version));
      // Rien ne répond : la graphie grecque de ce qu'on a tapé en lettres latines, si elle
      // rendrait quelque chose ici. APPROCHANTE, hors de la liste — un bouton, jamais un
      // résultat mêlé aux autres (invariant 7).
      const suggestion = reponse.total === 0 ? suggererGraphie(db, demande!) : null;
      return {
        statut: 200,
        corps: {
          ...reponse,
          suggestion,
          trouvailles: reponse.trouvailles.map((t) => ({
            ...t,
            sens: estDroiteAGauche(t.langue) ? "rtl" : "ltr",
            // Le texte de base, avec SON sens : une traduction française d'un psaume
            // hébreu se lit de gauche à droite, et le psaume sous elle de droite à gauche.
            base: t.base ? { ...t.base, sens: estDroiteAGauche(t.base.langue) ? "rtl" : "ltr" } : null,
            // Et de même pour le locator : « p. » devant n'importe quoi ferait sortir
            // une position EPUB en fausse page. C'est le noyau qui sait le dire.
            annonce: t.locator ? annoncerLocator(t.locator, t.typeLocator) : null,
            // Ce que le LECTEUR avait noté en marge. Il s'affiche à côté de la citation
            // et ne part jamais dans un rendu : on colle la citation et sa référence,
            // pas ce qu'on avait griffonné.
            note: notes.get(t.version) ?? null,
            ...(() => {
              const a = vus.get(t.passage)!;
              // Quand c'est une traduction qui a répondu, elle EST la traduction de la
              // ligne, et l'original est `base`. Sinon, la première traduction du passage.
              const traduction = t.base ? null : a.traduction;
              return {
                champs: champs.get(t.version)!, precision: livreAPreciser(a, t),
                oeuvre: a.oeuvre, auteurs: a.auteurs, langues: a.langues, tags: a.tags,
                traduction: traduction
                  ? { ...traduction, sens: estDroiteAGauche(traduction.langue) ? "rtl" : "ltr" }
                  : null,
              };
            })(),
          })),
        },
      };
    }

    // Les tags du lieu : ceux que portent les citations de la liste, toutes pages
    // confondues. Les mêmes paramètres que la liste, donc le même prédicat. Et combien n'en
    // portent aucun : sans ce compte, rien ne dirait qu'il en reste à classer.
    if (r.methode === "GET" && chemin === "/api/tags-du-lieu") {
      try {
        const lieu = predicat(p);
        return { statut: 200, corps: {
          tags: conceptsPortes(db, lieu),
          sansTag: chercher(db, { ...lieu, sans: [...(lieu.sans ?? []), "tag"] }, { page: 1 }).total,
        } };
      }
      catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // LA FICHE : une citation, toutes ses versions avec CHACUNE son livre et sa page
    // (invariant 3 : la page appartient à la version), ses dossiers, ses tags, ses usages
    // et la note du lecteur. Tout vient de `voir`, la lecture qui dit « tout ce qui pend
    // d'une citation » ; la couture n'ajoute que le sens d'écriture et l'annonce du
    // locator, que le noyau sait dire.
    // « À vérifier » posé ou levé à la main, depuis la fiche. La lecture de machine non
    // relue n'est pas touchée : elle se lève à l'écran d'océrisation, en relisant.
    if (r.methode === "POST" && chemin === "/api/a-verifier") {
      const dit = seulement(r.corps, ["version", "oui"]);
      try {
        const d = designer(db, { version: typeof dit.version === "string" ? dit.version : "" });
        const change = marquerAVerifier(db, d.version, oui(dit, "oui"));
        return { statut: 200, corps: { version: d.version, change, aVerifier: parVersion(db, d.version)!.aVerifier } };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // AGIR SUR PLUSIEURS CITATIONS (§12). Une route par geste, une transaction par
    // appel : tout ou rien. Les citations se désignent par la version de leur ligne.
    if (r.methode === "POST" && chemin.startsWith("/api/lot/")) {
      const geste = chemin.slice("/api/lot/".length);
      const champs: Record<string, string[]> = {
        etat: [], classer: ["tag"], declasser: ["tag"], ranger: ["dossier"], sortir: ["dossier"],
        travail: ["travail", "claim"], "a-verifier": ["oui"], supprimer: ["ecrire"],
        apprendre: ["modes", "ecrire"], corriger: ["livre", "titre", "auteurs", "publication", "langue"],
      };
      if (!(geste in champs)) return { statut: 404, corps: { erreur: `aucun geste en lot « ${geste} »` } };
      const dit = seulement(r.corps, ["versions", ...champs[geste]!]);
      const ids = dit.versions;
      if (!Array.isArray(ids) || ids.some((x) => typeof x !== "string"))
        throw new Refus("« versions » est la liste des citations cochées.");
      const mot = (n: string) => (typeof dit[n] === "string" ? (dit[n] as string).trim() : "");
      try {
        const cochees: Cochee[] = (ids as string[]).map((v) => {
          const d = designer(db, { version: v });
          return { passage: d.passage, version: d.version };
        });
        const exiger = (n: string) => { if (!mot(n)) throw new Refus(`il faut « ${n} » pour ce geste`); return mot(n); };
        let corps: unknown;
        switch (geste) {
          case "etat": corps = etatDuLot(db, cochees, p.get("langue") || "fr"); break;
          case "classer": corps = { changees: classerLot(db, cochees, exiger("tag")) }; break;
          case "declasser": corps = { changees: declasserLot(db, cochees, exiger("tag")) }; break;
          case "ranger": corps = { changees: rangerLot(db, cochees, exiger("dossier")) }; break;
          case "sortir": corps = { changees: sortirLot(db, cochees, exiger("dossier")) }; break;
          case "travail": corps = travailLot(db, cochees, exiger("travail"), mot("claim") || undefined); break;
          case "a-verifier": corps = { changees: aVerifierLot(db, cochees, oui(dit, "oui")) }; break;
          case "apprendre": {
            const modes = dit.modes;
            if (!Array.isArray(modes) || modes.some((m) => !TOUS_LES_MODES.includes(m as Mode)))
              throw new Refus(`« modes » est une liste prise dans : ${TOUS_LES_MODES.join(", ")}.`);
            corps = apprendreLot(db, cochees.map((c) => c.version), modes as Mode[], { ecrire: oui(dit, "ecrire") });
            break;
          }
          case "corriger":
            corps = corrigerLot(db, cochees, {
              ...titreEtAuteursDits(dit),
              ...(dit.publication !== undefined ? { publication: publicationDite(dit.publication) } : {}),
              ...(mot("livre") ? { livre: mot("livre") } : {}), ...(mot("langue") ? { langue: mot("langue") } : {}),
            });
            break;
          case "supprimer": corps = supprimerLot(db, cochees, { ecrire: oui(dit, "ecrire") }); break;
        }
        return { statut: 200, corps };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // MODIFIER UNE CITATION (§13). La lecture dit ce qu'une correction toucherait — ce
    // que Zotero avait donné, les cartes dont le masque deviendrait faux ; l'écriture
    // est une transaction.
    if (r.methode === "GET" && chemin === "/api/modifier") {
      try {
        const c = aModifier(db, designer(db, { version: p.get("version") ?? "" }).version, p.get("langue") || "fr");
        return { statut: 200, corps: {
          ...c,
          // Un livre de Zotero n'a pas d'auteur à nous : la notice en donne, et l'écran ne doit
          // pas le montrer sans auteur quand la Bibliothèque en montre un.
          auteurs: c.auteurs.length ? c.auteurs : champsDe(db, [c.version]).get(c.version)?.auteur?.split(" ; ") ?? [],
          origine: voir(db, c.version).origine.de, versions: c.versions.map((v) => ({ ...v, sens: estDroiteAGauche(v.langue) ? "rtl" : "ltr",
            lecture: v.lecture ? { ...v.lecture, annonce: annoncerLocator(v.lecture.valeur, v.lecture.type) } : null })),
        } };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }
    if (r.methode === "POST" && chemin === "/api/modifier") {
      const dit = seulement(r.corps, ["version", "versions", "tags-ajoutes", "tags-retires",
        "dossiers-ajoutes", "dossiers-retires", "note", "livres", "adresses"]);
      const liste = (n: string): string[] | undefined => {
        if (dit[n] === undefined) return undefined;
        if (!Array.isArray(dit[n]) || (dit[n] as unknown[]).some((x) => typeof x !== "string"))
          throw new Refus(`« ${n} » est une liste de mots`);
        return dit[n] as string[];
      };
      if (dit.versions !== undefined && !Array.isArray(dit.versions)) throw new Refus("« versions » est une liste");
      const versions = ((dit.versions ?? []) as unknown[]).map((x): ModifVersion => {
        const v = seulement(x, ["version", "texte", "marques", "langue", "role", "traducteur", "page", "emplacement", "livre", "a-verifier", "fige"]);
        if (typeof v.version !== "string") throw new Refus("chaque version se désigne par « version »");
        const mot = (n: string) => {
          if (v[n] === undefined) return undefined;
          if (typeof v[n] !== "string") throw new Refus(`« ${n} » est un texte`);
          return v[n] as string;
        };
        const texte = mot("texte"), langue = mot("langue"), role = mot("role"), page = mot("page"), livre = mot("livre"),
          traducteur = mot("traducteur"), emplacement = mot("emplacement");
        return {
          version: v.version,
          ...(texte !== undefined ? { texte } : {}),
          ...(v.marques !== undefined ? { marques: marquesDites(v.marques)! } : {}), ...(langue !== undefined ? { langue: langue.trim() } : {}),
          ...(role !== undefined ? { role } : {}), ...(page !== undefined ? { page } : {}),
          ...(emplacement !== undefined ? { emplacement } : {}),
          ...(livre !== undefined ? { livre } : {}), ...(traducteur !== undefined ? { traducteur } : {}),
          ...(v["a-verifier"] !== undefined ? { aVerifier: oui(v, "a-verifier") } : {}),
          ...(v.fige !== undefined ? { fige: oui(v, "fige") } : {}),
        };
      });
      if (dit.livres !== undefined && !Array.isArray(dit.livres)) throw new Refus("« livres » est une liste");
      const livres = ((dit.livres ?? []) as unknown[]).map((x) => {
        const l = seulement(x, ["edition", "titre", "auteurs", "publication"]);
        if (typeof l.edition !== "string") throw new Refus("chaque livre se désigne par « edition »");
        return { edition: l.edition, ...titreEtAuteursDits(l),
                 ...(l.publication !== undefined ? { publication: publicationDite(l.publication) } : {}) };
      });
      if (dit.adresses !== undefined && !Array.isArray(dit.adresses)) throw new Refus("« adresses » est une liste");
      if (dit.note !== undefined && dit.note !== null && typeof dit.note !== "string") throw new Refus("« note » est un texte");
      try {
        const d = designer(db, { version: typeof dit.version === "string" ? dit.version : "" });
        const tagsAjoutes = liste("tags-ajoutes"), tagsRetires = liste("tags-retires");
        const dossiersAjoutes = liste("dossiers-ajoutes"), dossiersRetires = liste("dossiers-retires");
        // Lus comme à la saisie, par la même fonction : « 514 a » veut dire la même chose.
        const adresses = (dit.adresses as unknown[] | undefined)?.map((x) => {
          const a = seulement(x, ["id", "systeme", "composantes", "jusqu-a", "libelle", "preferee"]);
          const { adresse } = adresseDemandee((n) => (typeof a[n] === "string" ? (a[n] as string).trim() : undefined));
          if (!adresse) throw new Refus("un repère demande un système et ses rangs.");
          return { ...adresse, ...(typeof a.id === "string" ? { id: a.id } : {}), preferee: oui(a, "preferee") };
        });
        const fait = modifier(db, d.version, {
          versions, livres, ...(adresses ? { adresses } : {}),
          ...(tagsAjoutes ? { tagsAjoutes } : {}), ...(tagsRetires ? { tagsRetires } : {}),
          ...(dossiersAjoutes ? { dossiersAjoutes } : {}), ...(dossiersRetires ? { dossiersRetires } : {}),
          ...(dit.note !== undefined ? { note: dit.note as string | null } : {}),
        });
        return { statut: 200, corps: fait };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    if (r.methode === "GET" && chemin === "/api/fiche") {
      try {
        const d = designer(db, { version: p.get("version") ?? "" });
        const v = voir(db, d.version);
        const sens = (langue: string) => (estDroiteAGauche(langue) ? "rtl" : "ltr");
        return {
          statut: 200,
          corps: {
            version: d.version,
            passage: v.passage.id,
            oeuvre: v.passage.oeuvre,
            auteurs: v.passage.auteurs,
            adresse: v.citation.adresse,
            adresses: v.passage.adresses,
            versions: v.passage.versions.map((x) => {
              const t = parVersion(db, x.id)!;
              return {
                version: x.id, role: x.role, base: x.base, langue: x.langue, sens: sens(x.langue),
                texte: x.texte, marques: t.marques, traducteurs: x.traducteurs, source: t.source,
                publication: t.publication,
                annonce: t.locator ? annoncerLocator(t.locator, t.typeLocator) : null,
                lecture: t.lecture ? annoncerLocator(t.lecture.locator, t.lecture.type) : null,
                aVerifier: t.aVerifier,
              };
            }),
            dossiers: dossiersDe(db, v.passage.id),
            tags: v.tags,
            usages: v.usages,
            note: v.note,
            maNote: v.passage.note,
            origine: v.origine.de,
            lien: v.origine.annotation?.lien ?? null,
          },
        };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // LA PAGE DES TAGS (§14). Le thésaurus et les tags libres, chacun avec son compte —
    // hérité pour un nœud, comme la recherche le rend —, et à part, APPROCHANT, les
    // paires qui se ressemblent (invariant 7).
    if (r.methode === "GET" && chemin === "/api/tags") {
      const langue = p.get("langue") || "fr";
      const directes = new Map((db.prepare("SELECT concept_id AS c, count(*) AS n FROM passage_concept GROUP BY concept_id")
        .all() as Array<{ c: string; n: number }>).map((l) => [String(l.c), Number(l.n)]));
      return {
        statut: 200,
        corps: {
          tags: tousLesConcepts(db, langue).map((c) => ({
            id: c.id, label: c.label, nature: c.nature, parent: c.parent,
            citations: passages(db, c.id).length, directes: directes.get(c.id) ?? 0,
            ancetres: ancetresDuConcept(db, c.id).map((a) => leConcept(db, a).label),
          })),
          approchant: { paires: tagsQuiSeRessemblent(db) },
        },
      };
    }
    if (r.methode === "POST" && chemin.startsWith("/api/tags/")) {
      const geste = chemin.slice("/api/tags/".length);
      const champs: Record<string, string[]> = {
        fusionner: ["garde", "absorbe"], distincts: ["a", "b"], renommer: ["tag", "nom"],
        ranger: ["tag", "parent"], liberer: ["tag"], supprimer: ["tag", "ecrire"], creer: ["nom", "parent"],
      };
      if (!(geste in champs)) return { statut: 404, corps: { erreur: `aucun geste sur les tags « ${geste} »` } };
      const dit = seulement(r.corps, champs[geste]!);
      const mot = (n: string) => (typeof dit[n] === "string" ? (dit[n] as string).trim() : "");
      const exiger = (n: string) => { if (!mot(n)) throw new Refus(`il faut « ${n} » pour ce geste`); return mot(n); };
      try {
        let corps: unknown;
        switch (geste) {
          case "fusionner": corps = fusionner(db, exiger("garde"), exiger("absorbe")); break;
          case "distincts": declarerDistincts(db, exiger("a"), exiger("b")); corps = { fait: true }; break;
          case "renommer": corps = renommerConcept(db, exiger("tag"), exiger("nom")); break;
          case "ranger": corps = rangerLeConcept(db, exiger("tag"), mot("parent") || null); break;
          case "liberer": corps = liberer(db, exiger("tag")); break;
          case "creer": corps = creerConcept(db, exiger("nom"), { nature: "thesaurus", parent: mot("parent") || null }); break;
          case "supprimer": {
            const id = exiger("tag");
            const n = Number((db.prepare("SELECT count(*) AS n FROM passage_concept WHERE concept_id = ?").get(id) as { n: number }).n);
            leConcept(db, id);
            corps = oui(dit, "ecrire") ? { citations: supprimerConcept(db, id), ecrit: true } : { citations: n, ecrit: false };
            break;
          }
        }
        return { statut: 200, corps };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // LA PAGE D'UNE ŒUVRE (§15). Les comptes, la frise, les groupes par livre ; la table
    // elle-même vient de `/api/chercher`, dans l'ordre du texte.
    if (r.methode === "GET" && chemin === "/api/oeuvre") {
      try { return { statut: 200, corps: ficheDOeuvre(db, p.get("id") ?? "") }; }
      catch (e) { if (estUnRefus(e)) throw new Refus((e as Error).message); throw e; }
    }
    if (r.methode === "POST" && chemin.startsWith("/api/oeuvre/")) {
      const geste = chemin.slice("/api/oeuvre/".length);
      const champs: Record<string, string[]> = {
        decrire: ["oeuvre", "abreviation", "autres-noms", "systeme"],
        diviser: ["oeuvre", "systeme", "libelle", "de", "a"],
        "retirer-division": ["oeuvre", "division"],
      };
      if (!(geste in champs)) return { statut: 404, corps: { erreur: `aucun geste sur l'œuvre « ${geste} »` } };
      const dit = seulement(r.corps, champs[geste]!);
      const mot = (n: string) => (typeof dit[n] === "string" ? (dit[n] as string).trim() : "");
      const exiger = (n: string) => { if (!mot(n)) throw new Refus(`il faut « ${n} » pour ce geste`); return mot(n); };
      try {
        switch (geste) {
          case "decrire": {
            const noms = dit["autres-noms"];
            if (noms !== undefined && (!Array.isArray(noms) || noms.some((x) => typeof x !== "string")))
              throw new Refus("« autres-noms » est une liste de noms");
            decrireOeuvre(db, exiger("oeuvre"), {
              ...(dit.abreviation !== undefined ? { abreviation: mot("abreviation") || null } : {}),
              ...(noms !== undefined ? { autresNoms: noms as string[] } : {}),
              ...(dit.systeme !== undefined ? { systeme: mot("systeme") || null } : {}),
            });
            break;
          }
          case "diviser": {
            const de = rangs(exiger("de"));
            diviser(db, exiger("oeuvre"), { systeme: exiger("systeme"), libelle: exiger("libelle"), debut: de,
              fin: mot("a") ? rangs(mot("a")) : de });
            break;
          }
          case "retirer-division": retirerDivision(db, exiger("division")); break;
        }
        return { statut: 200, corps: ficheDOeuvre(db, exiger("oeuvre")) };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    if (r.methode === "GET" && chemin === "/api/concepts") {
      return {
        statut: 200,
        corps: tousLesConcepts(db, p.get("langue") || "fr").map((c) => ({
          ...c, citations: passages(db, c.id).length,
        })),
      };
    }

    // L'ŒUVRE ET L'AUTEUR, deux facettes et non une. Elles n'existaient pas : on
    // entrait l'œuvre et son auteur ensemble, on les lisait ensemble dans l'index
    // locorum, et on ne pouvait interroger ni l'un ni l'autre.
    if (r.methode === "GET" && chemin === "/api/oeuvres") {
      const comptes = citationsParOeuvre(db);
      return {
        statut: 200,
        corps: toutesLesOeuvres(db, p.get("langue") || "fr").map((o) => ({
          ...o, citations: comptes.get(o.id) ?? 0,
        })),
      };
    }
    if (r.methode === "GET" && chemin === "/api/auteurs") {
      // Les personnes qui sont AUTEURS d'au moins une œuvre citée, notices Zotero comprises :
      // un traducteur seul n'a rien à filtrer ici, et une facette qui ne rend rien est une
      // facette qui ment.
      return {
        statut: 200,
        corps: auteursCites(db, p.get("langue") || "fr")
          .map((x) => ({ ...x, enListe: nomDeListe(x.nom, x.tri) })),
      };
    }
    // Ce qui n'est sous aucun auteur, ni sous aucun titre : la première ligne de ces listes.
    if (r.methode === "GET" && chemin === "/api/manques") return { statut: 200, corps: manques(db) };
    if (r.methode === "GET" && chemin === "/api/traducteurs") {
      // Les personnes qui ont FAIT une version : la même liste de personnes, un autre
      // rôle, une autre question — et la version qui répond est la leur.
      const comptes = citationsParTraducteur(db);
      return {
        statut: 200,
        corps: toutesLesPersonnes(db, p.get("langue") || "fr")
          .filter((x) => comptes.has(x.id))
          .map((x) => ({ ...x, citations: comptes.get(x.id)! })),
      };
    }
    if (r.methode === "GET" && chemin === "/api/collections") {
      return {
        statut: 200,
        // Dans l'ordre de l'arbre, avec la profondeur : la barre latérale dessine la thèse
        // puis ses chapitres (migration 035).
        corps: arbreDesTravaux(db, p.get("langue") || "fr").map((c) => ({
          ...c, usages: contenu(db, c.id).length,
          // Le compte qu'un clic dans la barre latérale rend : des citations, pas des
          // usages — une citation employée deux fois dans le chapitre y est une ligne.
          citations: chercher(db, { collections: [c.id] }, { page: 1 }).total,
        })),
      };
    }

    // Les recherches sauvegardées, pour la rubrique « Vues » : le libellé et l'identifiant,
    // le prédicat reste au noyau, qui le rejoue.
    if (r.methode === "GET" && chemin === "/api/recherches") {
      return {
        statut: 200,
        corps: recherches(db, p.get("langue") || "fr").map((x) => ({ id: x.id, label: x.label, note: x.note })),
      };
    }

    if (r.methode === "GET" && chemin === "/api/styles") {
      // Les styles INSTALLÉS dans Zotero, pas une liste que nous tiendrions : c'est
      // l'invariant 4 dans son esprit — Zotero fait foi pour ce qui est à lui, et
      // l'utilisateur ne doit pas réinstaller ailleurs ce qu'il a déjà.
      const { installation, recenser } = await import("../../noyau/rendu/styles.ts");
      const dossier = p.get("dossier");
      const chez = dossier ? recenser(dossier) : installation();
      return {
        statut: 200,
        corps: chez
          ? {
              dossier: chez.dossier,
              styles: chez.styles
                .filter((x) => x.titre)
                .map((x) => ({ titre: x.titre, format: x.format, locale: x.locale }))
                .sort((a, b) => String(a.titre).localeCompare(String(b.titre), "fr")),
            }
          // Pas de dossier trouvé n'est pas une panne : on cite alors dans la forme
          // minimale, et l'écran doit pouvoir le dire plutôt que de rester muet.
          : { dossier: null, styles: [] },
      };
    }

    if (r.methode === "GET" && chemin === "/api/rendu") {
      const ids = p.getAll("version");
      if (!ids.length) throw new Refus("aucune citation à rendre");
      const regles = leProfil(p.get("profil"));
      const xml = await styleXml(p.get("style"), p.get("dossier"));
      const { StyleIllisible } = xml
        ? await import("../../noyau/rendu/reference.ts")
        : { StyleIllisible: null };
      try {
        return { statut: 200, corps: await monter(db, versions(db, ids), { profil: regles, styleXml: xml }) };
      } catch (e) {
        if (StyleIllisible && e instanceof StyleIllisible) throw new Refus(e.message);
        throw e;
      }
    }

    // ─── les dossiers ────────────────────────────────────────────────────────
    //
    // Le contenant qui manquait pour naviguer dans une base comme dans une bibliothèque.
    // Un dossier range des PASSAGES ; un travail range des USAGES. L'écran ne les confond
    // pas, et la couture non plus : deux familles de routes, deux noyaux.
    //
    // Les dossiers se désignent par IDENTIFIANT, comme les tags dans une recherche : le
    // libellé n'est unique qu'entre frères, et l'écran a l'identifiant sous la main.

    if (r.methode === "GET" && chemin === "/api/dossiers") {
      return {
        statut: 200,
        corps: {
          // Les deux entrées fixes de la barre latérale, comptées dans la même unité que
          // l'arbre : la citation, c'est-à-dire ce qu'une recherche rend.
          total: totalDeLaBase(db),
          nonClasses: nonClasses(db),
          dossiers: arbre(db, p.get("langue") || "fr"),
        },
      };
    }

    if (r.methode === "GET" && chemin === "/api/dossiers/de") {
      const version = p.get("version") ?? "";
      try {
        const d = designer(db, { version });
        return { statut: 200, corps: { dossiers: dossiersDe(db, d.passage) } };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    if (r.methode === "POST" && chemin.startsWith("/api/dossiers/")) {
      const geste = chemin.slice("/api/dossiers/".length);
      const lus: Record<string, readonly string[]> = {
        creer: ["label", "parent", "tri"],
        renommer: ["dossier", "label", "tri"],
        deplacer: ["dossier", "parent"],
        supprimer: ["dossier", "ecrire"],
        ranger: ["version", "dossier", "retirer"],
      };
      if (!Object.hasOwn(lus, geste))
        return { statut: 404, corps: { erreur: `rien à cette adresse : ${chemin}` } };
      const dit = seulement(r.corps, lus[geste]!);
      const mot = (n: string): string => (typeof dit[n] === "string" ? (dit[n] as string).trim() : "");
      // `parent` vide ou nul : la racine. C'est la seule valeur que l'écran n'a pas à
      // inventer — « aucun parent » se dit par l'absence.
      const parent = (): string | null => {
        const v = dit.parent;
        if (v === undefined || v === null || v === "") return null;
        if (typeof v !== "string") throw new Refus("« parent » est l'identifiant d'un dossier, ou rien");
        return v;
      };
      try {
        if (geste === "creer") {
          const d = creerDossier(db, mot("label"),
            { parent: parent(), ...(mot("tri") ? { sortLabel: mot("tri") } : {}) });
          return { statut: 200, corps: { dossier: d } };
        }
        if (geste === "renommer") {
          if (!mot("dossier")) throw new Refus("il faut dire quel dossier renommer");
          const d = renommerDossier(db, mot("dossier"), mot("label"), mot("tri") || undefined);
          return { statut: 200, corps: { dossier: d } };
        }
        if (geste === "deplacer") {
          if (!mot("dossier")) throw new Refus("il faut dire quel dossier déplacer");
          return { statut: 200, corps: { dossier: deplacerDossier(db, mot("dossier"), parent()) } };
        }
        if (geste === "supprimer") {
          if (!mot("dossier")) throw new Refus("il faut dire quel dossier supprimer");
          // ANNONCER D'ABORD, comme pour un usage : sans `ecrire`, la route dit ce qui
          // partirait et ne touche à rien. Le second appel est la confirmation.
          return { statut: 200, corps: supprimerDossier(db, mot("dossier"), { ecrire: oui(dit, "ecrire") }) };
        }
        // ranger, ou sortir avec `retirer`.
        if (!mot("dossier")) throw new Refus("il faut un dossier où ranger la citation");
        const d = designer(db, { version: mot("version") });
        const retire = oui(dit, "retirer");
        const change = retire
          ? sortirDuDossier(db, d.passage, mot("dossier"))
          : rangerDansDossier(db, d.passage, mot("dossier"));
        return {
          statut: 200,
          corps: {
            dossier: dossierDe(db, mot("dossier")).label, retire, change,
            dossiers: dossiersDe(db, d.passage),
          },
        };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // ─── la base, depuis le bandeau ──────────────────────────────────────────
    //
    // Tranché le 15 décembre : le service change de base sur place. La couture ne fait
    // que transmettre ; le verrou, l'ouverture et la migration se font dans le service,
    // qui seul sait quelle base il tient.

    if (chemin === "/api/mise-a-jour") {
      if (r.methode === "GET") return { statut: 200, corps: { etat: ctx.miseAJour?.etat() ?? null } };
      if (r.methode === "POST") {
        const { geste } = seulement(r.corps, ["geste"]);
        const connu = GESTES_DE_MISE_A_JOUR.find((g) => g === geste);
        if (!ctx.miseAJour || !connu) throw new Refus("Ce geste n'existe que dans l'appli.");
        ctx.miseAJour.faire(connu);
        return { statut: 200, corps: { etat: ctx.miseAJour.etat() } };
      }
    }

    if (chemin === "/api/bases" || chemin.startsWith("/api/bases/")) {
      const b = ctx.bases;
      if (!b) throw new Refus("ce service ne sait pas changer de base");
      if (r.methode === "GET" && chemin === "/api/bases") {
        const ouverte = b.ouverte();
        return {
          statut: 200,
          corps: {
            ouverte,
            // La base ouverte n'est pas répétée dans la liste : elle est en tête du menu,
            // à part.
            recentes: b.recentes().filter((x) => x.chemin !== ouverte.chemin),
            seule: !!b.seule, bureau: !!ctx.bureau,
          },
        };
      }
      if (r.methode === "POST" && ["/api/bases/ouvrir", "/api/bases/creer", "/api/bases/oublier"].includes(chemin)) {
        const creer = chemin === "/api/bases/creer";
        const dit = seulement(r.corps, creer ? ["nom", "chemin"] : ["chemin"]);
        const demande = typeof dit.chemin === "string" ? dit.chemin : "";
        try {
          if (chemin === "/api/bases/oublier") b.oublier(demande);
          // L'écran donne un nom ; le menu de l'appli, un chemin choisi dans la fenêtre du système.
          else b.changer(typeof dit.nom === "string" ? fichierPourLeNom(dit.nom) : demande, creer);
          return { statut: 200, corps: { ouverte: b.ouverte() } };
        } catch (e) {
          if (estUnRefus(e)) throw new Refus((e as Error).message);
          throw e;
        }
      }
      if (r.methode === "POST" && ["/api/bases/choisir", "/api/bases/montrer"].includes(chemin)) {
        seulement(r.corps, []);
        if (!ctx.bureau) throw new Refus("Ce geste n'existe que dans l'appli.");
        if (chemin === "/api/bases/montrer") {
          ctx.bureau.montrerLaBase();
          return { statut: 200, corps: {} };
        }
        const choisie = await ctx.bureau.choisirUneBase();
        if (!choisie) return { statut: 200, corps: { annule: true } };
        try { b.changer(choisie, false); }
        catch (e) {
          if (estUnRefus(e)) throw new Refus((e as Error).message);
          throw e;
        }
        return { statut: 200, corps: { ouverte: b.ouverte() } };
      }
      return { statut: 404, corps: { erreur: `rien à cette adresse : ${chemin}` } };
    }

    // ─── l'écran Chantiers (spécification des écrans, §7) ────────────────────────
    //
    // Un travail est une collection : ses usages, dans l'ordre qu'on leur donne, en jeu ou
    // écartés. Les travaux s'emboîtent (migration 035, tranché le 16 décembre) : la liste
    // vient dans l'ordre de l'arbre, avec la profondeur et le chemin de chacun.
    if (r.methode === "GET" && chemin === "/api/travaux")
      return { statut: 200, corps: { travaux: travaux(db) } };

    if (chemin === "/api/travail" || chemin.startsWith("/api/travail/")) {
      try {
        if (r.methode === "GET" && chemin === "/api/travail") {
          const c = collectionDe(db, p.get("id") ?? "");
          const usages = contenu(db, c.id).map((u) => {
            // La version que le document rendra : la première choisie, sinon le texte de
            // base du passage — la même règle que `parCollection`.
            const v = u.versions[0] ?? versionDeRepli(db, u.passage);
            const t = v ? parVersion(db, v) : null;
            return {
              id: u.id, claim: u.claim, contexte: u.contexte, ecarteLe: u.ecarteLe, copieeLe: u.copieeLe,
              version: t?.version ?? null, texte: t?.texte ?? null, marques: t?.marques ?? [], langue: t?.langue ?? null,
              sens: t && estDroiteAGauche(t.langue) ? "rtl" : "ltr",
              source: t?.source ?? null, oeuvre: t?.titreOeuvre ?? null, adresse: t?.adresse ?? null,
              annonce: t?.locator ? annoncerLocator(t.locator, t.typeLocator) : null, aVerifier: t?.aVerifier ?? false,
              versions: u.versions.length,
            };
          });
          const compte = new Map(travaux(db).map((t) => [t.id, t]));
          return { statut: 200, corps: { id: c.id, libelle: c.label, note: c.note, usages,
                                        parent: c.parent, chemin: cheminDuTravail(db, c.id),
                                        sousTravaux: sousTravaux(db, c.id).map((x) => ({
                                          id: x.id, libelle: x.label,
                                          enJeu: compte.get(x.id)?.enJeu ?? 0,
                                          sousTravaux: sousTravaux(db, x.id).length,
                                        })),
                                        relecture: relectureGardee(db, c.id) } };
        }
        if (r.methode === "POST" && chemin === "/api/travail/creer") {
          const dit = seulement(r.corps, ["libelle", "parent"]);
          const libelle = typeof dit.libelle === "string" ? dit.libelle.trim() : "";
          if (!libelle) throw new Refus("un chantier a besoin d'un nom.");
          if (dit.parent !== undefined && dit.parent !== null && typeof dit.parent !== "string")
            throw new Refus("« parent » est l'identifiant d'un chantier, ou null pour la racine.");
          // Depuis l'écran, un nouveau travail sans parent naît À LA RACINE : le nom tapé
          // dans « + Nouveau chantier » ne doit pas rendre un chapitre homonyme d'une thèse.
          const c = creerCollection(db, libelle, { parent: typeof dit.parent === "string" && dit.parent ? dit.parent : null });
          return { statut: 200, corps: { id: c.id, libelle: c.label, parent: c.parent } };
        }
        if (r.methode === "POST" && chemin === "/api/travail/deplacer") {
          const dit = seulement(r.corps, ["travail", "parent"]);
          if (dit.parent !== null && typeof dit.parent !== "string")
            throw new Refus("« parent » est l'identifiant d'un chantier, ou null pour la racine.");
          const c = deplacerCollection(db, typeof dit.travail === "string" ? dit.travail : "",
            typeof dit.parent === "string" && dit.parent ? dit.parent : null);
          return { statut: 200, corps: { id: c.id, parent: c.parent, chemin: cheminDuTravail(db, c.id) } };
        }
        if (r.methode === "POST" && chemin === "/api/travail/ordonner-sous-travaux") {
          const dit = seulement(r.corps, ["travail", "ordre"]);
          const ordre = dit.ordre;
          if (!Array.isArray(ordre) || ordre.some((x) => typeof x !== "string"))
            throw new Refus("« ordre » est la liste des sous-chantiers, dans l'ordre voulu.");
          const s = ordonnerSousTravaux(db, typeof dit.travail === "string" ? dit.travail : "", ordre as string[]);
          return { statut: 200, corps: { ordre: s.map((c) => c.id) } };
        }
        if (r.methode === "POST" && chemin === "/api/travail/renommer") {
          const dit = seulement(r.corps, ["travail", "libelle"]);
          const c = renommerCollection(db, typeof dit.travail === "string" ? dit.travail : "",
                                       typeof dit.libelle === "string" ? dit.libelle : "");
          return { statut: 200, corps: { id: c.id, libelle: c.label } };
        }
        if (r.methode === "POST" && chemin === "/api/travail/note") {
          const dit = seulement(r.corps, ["travail", "note"]);
          if (dit.note !== null && typeof dit.note !== "string")
            throw new Refus("« note » est un texte, ou null pour la retirer.");
          const c = noterCollection(db, typeof dit.travail === "string" ? dit.travail : "",
                                    dit.note as string | null);
          return { statut: 200, corps: { id: c.id, note: c.note } };
        }
        if (r.methode === "POST" && chemin === "/api/travail/ecarter") {
          const dit = seulement(r.corps, ["usage", "ecarter"]);
          const u = ecarterUsage(db, typeof dit.usage === "string" ? dit.usage : "", oui(dit, "ecarter"));
          return { statut: 200, corps: { usage: u.id, ecarteLe: u.ecarteLe } };
        }
        if (r.methode === "POST" && chemin === "/api/travail/ordonner") {
          const dit = seulement(r.corps, ["travail", "ordre"]);
          const ordre = dit.ordre;
          if (!Array.isArray(ordre) || ordre.some((x) => typeof x !== "string"))
            throw new Refus("« ordre » est la liste des usages du chantier, dans l'ordre voulu.");
          const u = ordonnerUsages(db, typeof dit.travail === "string" ? dit.travail : "", ordre as string[]);
          return { statut: 200, corps: { ordre: u.map((x) => x.id) } };
        }
        // La copie se note APRÈS le presse-papier, par l'écran : `/api/rendu` est un GET, et
        // un GET qui écrit serait une surprise pour tout ce qui le rejoue.
        if (r.methode === "POST" && chemin === "/api/travail/copiee") {
          const dit = seulement(r.corps, ["usage"]);
          const u = noterLaCopie(db, typeof dit.usage === "string" ? dit.usage : "");
          return { statut: 200, corps: { usage: u.id, copieeLe: u.copieeLe } };
        }
        if (r.methode === "POST" && chemin === "/api/travail/trancher") {
          const dit = seulement(r.corps, ["travail", "usage", "citee"]);
          const c = collectionDe(db, typeof dit.travail === "string" ? dit.travail : "");
          // Ni oui ni non par défaut : un verdict absent ne vaut pas « ce n'est pas elle ».
          if (typeof dit.citee !== "boolean")
            throw new Refus("« citee » se dit par oui (true) ou par non (false) : c'est elle, ou ce n'est pas elle.");
          return { statut: 200, corps: trancherLApprochant(db, c.id,
            typeof dit.usage === "string" ? dit.usage : "", dit.citee) };
        }
        if (r.methode === "POST" && chemin === "/api/travail/oublier-relecture") {
          const dit = seulement(r.corps, ["travail"]);
          const c = collectionDe(db, typeof dit.travail === "string" ? dit.travail : "");
          oublierLaRelecture(db, c.id);
          return { statut: 200, corps: { travail: c.id, relecture: null } };
        }
        if (r.methode === "POST" && chemin === "/api/travail/claim") {
          // Ce que la citation établit dans CE travail : le titre de sa carte.
          const dit = seulement(r.corps, ["usage", "claim"]);
          const u = poserClaim(db, typeof dit.usage === "string" ? dit.usage : "",
                               typeof dit.claim === "string" ? dit.claim : null);
          return { statut: 200, corps: { usage: u.id, claim: u.claim } };
        }
        // Le document du travail, envoyé tel quel (comme une photo à océriser) : relu,
        // jamais gardé. Ce qui est cité, ce qui l'est peut-être, ce qui manque à Ibid.
        if (r.methode === "POST" && chemin === "/api/travail/relire") {
          const hors = [...new Set(p.keys())].filter((k) => k !== "travail" && k !== "nom");
          if (hors.length) throw new Refus(`champ inconnu : ${hors.join(", ")}\nCeux que cette demande lit : travail, nom`);
          const c = collectionDe(db, p.get("travail") ?? "");
          const octets = r.corps;
          if (!(octets instanceof Uint8Array) || octets.length === 0)
            throw new Refus("aucun document reçu : choisir le .docx du chantier.");
          try {
            // Relue, puis gardée : la relecture remplace la précédente et ses verdicts.
            const r = relireLeTravail(db, c.id, octets);
            return { statut: 200, corps: garderLaRelecture(db, c.id, p.get("nom") ?? "document", r) };
          } catch (e) {
            if (e instanceof ArchiveIllisible)
              throw new Refus(`ce fichier ne se lit pas comme un document Word (.docx) — ${(e as Error).message}`);
            throw e;
          }
        }
        if (r.methode === "POST" && chemin === "/api/travail/exporter") {
          const dit = seulement(r.corps, ["travail", "format", "style", "profil", "suite", "bibliographie", "index", "sousTravaux"]);
          const format = dit.format === "latex" ? "latex" : dit.format === "docx" || dit.format === undefined ? "docx" : null;
          if (!format) throw new Refus("« format » vaut docx ou latex.");
          const nomStyle = typeof dit.style === "string" && dit.style ? dit.style : null;
          const e = await exporterLeTravail(db, typeof dit.travail === "string" ? dit.travail : "", {
            format, profil: leProfil(typeof dit.profil === "string" ? dit.profil : null),
            styleXml: await styleXml(nomStyle, null),
            suite: oui(dit, "suite"), bibliographie: oui(dit, "bibliographie"), index: oui(dit, "index"),
            sousTravaux: oui(dit, "sousTravaux"),
          });
          // Le fichier part en base64 dans la réponse : la couture parle JSON, et un
          // chapitre exporté pèse quelques dizaines de kilooctets.
          return { statut: 200, corps: {
            nom: e.nom, type: e.type, base64: Buffer.from(e.octets).toString("base64"),
            phrase: e.phrase, avis: e.avis, sansTexte: e.sansTexte,
            sansStyle: !nomStyle && (oui(dit, "suite") || oui(dit, "bibliographie")),
          } };
        }
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
      return { statut: 404, corps: { erreur: `rien à cette adresse : ${chemin}` } };
    }

    // ─── l'écran Base et sauvegarde (spécification des écrans, §9) ─────────────
    //
    // Des gestes qui existaient au terminal — sauvegarder, restaurer, réindexer — et ce
    // qu'il faut voir pour s'y fier : où est la base, quand elle a été sauvegardée pour la
    // dernière fois, ce que l'index ne retrouve pas, quelle bibliothèque Zotero elle lit.
    if (chemin === "/api/base" || chemin.startsWith("/api/base/")) {
      const b = ctx.bases;
      if (!b) throw new Refus("ce service ne sait pas où est sa base");
      const ouverte = b.ouverte();
      try {
        if (r.methode === "GET" && chemin === "/api/base") {
          const { dossier, parDefaut } = ouverte.chemin === ":memory:"
            ? { dossier: null, parDefaut: true } : dossierDeSauvegarde(db, ouverte.chemin);
          const faites = dossier ? sauvegardesFaites(dossier, ouverte.nom) : [];
          const comptes = comptesDeLaBase(db);
          const z = bibliothequeEtProvenance(db);
          const { installation } = await import("../../noyau/rendu/styles.ts");
          const styles = installation();
          const e = ctx.executant;
          return { statut: 200, corps: {
            base: ouverte,
            sauvegarde: { dossier, parDefaut, derniere: faites[0] ?? null, nombre: faites.length },
            recherche: { versions: comptes.versions,
                         perimees: perimees(db), muettes: muettes(db) },
            zotero: {
              bibliotheque: z?.bibliotheque ?? null, provenance: z?.provenance ?? null,
              reglee: reglages(db).bibliothequeZotero,
              editions: comptes.editionsZotero, annotations: comptes.annotations, lectures: comptes.lectures,
            },
            lecture: e ? { nom: e.nom, langues: e.langues ?? [] } : null,
            sansMoteur: e ? null : sansMoteur(ctx),
            styles: { dossier: styles?.dossier ?? null, nombre: styles?.styles.filter((x) => x.titre).length ?? 0 },
            profils: livres(),
          } };
        }
        if (r.methode === "POST" && chemin === "/api/base/sauvegarder") {
          const dit = seulement(r.corps ?? {}, ["dossier"]);
          const dossier = typeof dit.dossier === "string" ? dit.dossier : undefined;
          return { statut: 200, corps: sauvegarderMaintenant(db, ouverte.chemin, ouverte.nom, dossier ? { dossier } : {}) };
        }
        if (r.methode === "POST" && chemin === "/api/base/restaurer") {
          const dit = seulement(r.corps, ["depuis", "vers"]);
          const depuis = typeof dit.depuis === "string" ? dit.depuis.trim() : "";
          if (!depuis) throw new Refus("aucune sauvegarde n'est désignée.");
          // Le même contrôle que « Nouvelle base » : le nom se pose à côté de la base
          // ouverte, reçoit `.ibid.db`, et ne doit désigner aucun fichier existant.
          const vers = cheminDemande(typeof dit.vers === "string" ? dit.vers : "", { creer: true, aCoteDe: ouverte.chemin });
          const deplie = depuis.replace(/^["']|["']$/g, "");
          const source = deplie.startsWith("~/") ? join(homedir(), deplie.slice(2))
            : isAbsolute(deplie) ? deplie
            : resolve(ouverte.chemin === ":memory:" ? process.cwd() : dirname(ouverte.chemin), deplie);
          const comptes = restaurerDansUneBaseNeuve(source, vers);
          // Puis on l'ouvre : c'est ce qu'on voulait voir. La page se recharge, comme
          // après tout changement de base.
          b.changer(vers, false);
          return { statut: 200, corps: { ouverte: b.ouverte(), passages: comptes.passage ?? 0 } };
        }
        if (r.methode === "POST" && chemin === "/api/base/indexer") {
          seulement(r.corps ?? {}, []);
          const ecrites = indexer(db);
          return { statut: 200, corps: { ecrites, perimees: perimees(db), muettes: muettes(db) } };
        }
        if (r.methode === "POST" && chemin === "/api/base/zotero") {
          const dit = seulement(r.corps, ["bibliotheque"]);
          const id = typeof dit.bibliotheque === "string" ? dit.bibliotheque : null;
          poserBibliothequeZotero(db, id);
          const z = bibliothequeEtProvenance(db);
          return { statut: 200, corps: { bibliotheque: z?.bibliotheque ?? null, provenance: z?.provenance ?? null,
                                         reglee: reglages(db).bibliothequeZotero } };
        }
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
      return { statut: 404, corps: { erreur: `rien à cette adresse : ${chemin}` } };
    }

    // ─── mémoriser ───────────────────────────────────────────────────────────
    //
    // Le second verbe du produit, et le premier écran qui ÉCRIT. Tout ce qui décide vit
    // dans `noyau/memo/` : la coque demande la carte suivante, la retourne, et rapporte
    // la note. Elle ne choisit ni l'ordre, ni le moment, ni ce qui s'affiche au recto.

    // Le travail restreint la séance aux passages qu'il cite (écran 5, filtre « chantier »).
    // Un identifiant qui ne désigne aucun travail est refusé : ignoré, il rendrait la
    // séance entière en laissant croire qu'elle est filtrée.
    const travailDeLaSeance = (): string | undefined => {
      const t = p.get("travail")?.trim();
      if (!t) return undefined;
      if (!db.prepare("SELECT 1 FROM collection WHERE id = ?").get(t))
        throw new Refus(`aucun chantier ne porte l'identifiant ${t}`);
      return t;
    };

    if (r.methode === "GET" && chemin === "/api/memo/etat") {
      const maintenant = new Date();
      const travail = travailDeLaSeance();
      const mode = p.get("mode");
      if (mode && !Object.hasOwn(LIBELLES, mode))
        throw new Refus(`mode inconnu : ${mode}. Attendu : ${TOUS_LES_MODES.join(" · ")}`);
      const filtre = { ...(travail ? { travail } : {}), ...(mode ? { mode: mode as Mode } : {}) };
      const total = compterDues(db, maintenant, filtre);
      return {
        statut: 200,
        corps: {
          total,
          // Le compte par mode suit le travail, pas le mode : c'est lui qui garnit le menu.
          parMode: TOUS_LES_MODES
            .map((m) => ({ mode: m, libelle: LIBELLES[m],
                           dues: compterDues(db, maintenant, { ...(travail ? { travail } : {}), mode: m }) }))
            .filter((x) => x.dues > 0),
          // Les travaux qui ont quelque chose de dû, pour le menu « chantier ».
          travaux: collections(db)
            .map((c) => ({ id: c.id, libelle: c.label, dues: compterDues(db, maintenant, { travail: c.id }) }))
            .filter((c) => c.dues > 0 || c.id === travail),
          // Rien n'est dû : quand tombe la suivante, et où (« Rien n'est dû », écran 8).
          prochaine: total ? null : echeanceSuivante(db, maintenant, filtre),
        },
      };
    }

    if (r.methode === "GET" && chemin === "/api/memo/carte") {
      const regles = leProfil(p.get("profil"));
      const mode = p.get("mode");
      if (mode && !Object.hasOwn(LIBELLES, mode))
        throw new Refus(`mode inconnu : ${mode}. Attendu : ${TOUS_LES_MODES.join(" · ")}`);
      // `prochaine` enjambe ce qui ne se présente pas et le NOMME : une carte cassée ne
      // doit pas éteindre la séance, et l'écran doit pouvoir dire laquelle.
      const travail = travailDeLaSeance();
      const { presentation, ecartees } = prochaine(db, new Date(), regles,
        { ...(mode ? { mode: mode as Mode } : {}), ...(travail ? { travail } : {}) });
      return {
        statut: 200,
        corps: {
          carte: presentation
            ? {
                id: presentation.carte, mode: presentation.mode,
                libelle: LIBELLES[presentation.mode],
                recto: enFace(presentation.recto), verso: enFace(presentation.verso),
              }
            : null,
          ecartees: ecartees.map((e) => ({ ...e, libelle: LIBELLES[e.mode] })),
        },
      };
    }

    if (r.methode === "POST" && chemin === "/api/memo/repondre") {
      const dit = seulement(r.corps, ["carte", "note"]);
      const carte = typeof dit.carte === "string" ? dit.carte : "";
      const note = Number(dit.note);
      if (!carte) throw new Refus("aucune carte à noter");
      if (![ENCORE, DIFFICILE, BIEN, FACILE].includes(note as Note))
        throw new Refus(`note inconnue : ${String(dit.note)}. Attendu 1 à 4.`);
      try {
        const apres = repondre(db, carte, note as Note, new Date(), reglage(db));
        return {
          statut: 200,
          corps: {
            due: apres.etat.due_at.toISOString(),
            etat: apres.etat.state,
            total: compterDues(db, new Date()),
          },
        };
      } catch (e) {
        if (e instanceof CarteIntrouvable) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // CRÉER DES CARTES (« Apprendre », sur la fiche et au reçu de la saisie). La lecture dit
    // ce qui a un sens pour cette version et ce qui existe déjà ; les mots qu'on peut
    // masquer et ceux qu'on propose viennent du noyau, en points de code.
    if (r.methode === "GET" && chemin === "/api/memo/exercices") {
      try {
        const { version } = designer(db, { version: p.get("version") ?? "" });
        const t = parVersion(db, version)!;
        return { statut: 200, corps: {
          version, texte: t.texte, langue: t.langue, sens: estDroiteAGauche(t.langue) ? "rtl" : "ltr",
          exercices: exercices(db, version), mots: motsDe(t.texte), proposes: proposerMasque(t.texte),
        } };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    if (r.methode === "POST" && chemin === "/api/memo/apprendre") {
      const dit = seulement(r.corps, ["version", "exercices", "trous"]);
      const cles = dit.exercices;
      if (!Array.isArray(cles) || !cles.length || cles.some((c) => typeof c !== "string"))
        throw new Refus("choisir au moins un exercice.");
      const trous = dit.trous ?? [];
      if (!Array.isArray(trous) || trous.some((t) => typeof t?.debut !== "number" || typeof t?.fin !== "number"))
        throw new Refus("« trous » est une liste d'intervalles, chacun avec « debut » et « fin ».");
      try {
        const { version } = designer(db, { version: typeof dit.version === "string" ? dit.version : "" });
        const fait = apprendre(db, version, cles as string[], { trous: trous as Trou[] });
        return { statut: 200, corps: {
          creees: fait.creees.length, deja: fait.deja, refaites: fait.refaites, total: compterDues(db, new Date()),
        } };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // Mettre une carte de côté, ou la reprendre : défaire une carte posée par erreur sans
    // rien perdre de son histoire.
    if (r.methode === "POST" && chemin === "/api/memo/cote") {
      const dit = seulement(r.corps, ["carte", "oui"]);
      const carte = typeof dit.carte === "string" ? dit.carte : "";
      try {
        const changee = oui(dit, "oui") ? suspendre(db, carte) : reprendre(db, carte);
        return { statut: 200, corps: { changee, total: compterDues(db, new Date()) } };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // ─── saisir une citation depuis l'écran ──────────────────────────────────

    // CE QUE LA SAISIE PROPOSE SANS L'APPLIQUER : les défauts d'un copier-coller depuis un
    // PDF, la langue que l'écriture ou les mots désignent, et le doublon probable. Rien
    // n'est écrit ; le doublon est APPROCHANT et se dit tel (invariant 7).
    if (r.methode === "POST" && chemin === "/api/saisie/proposer") {
      const dit = seulement(r.corps, ["texte", "langue"]);
      const texte = typeof dit.texte === "string" ? dit.texte : "";
      const langue = typeof dit.langue === "string" ? dit.langue.trim() : "";
      const proposee = langueProposee(texte);
      return {
        statut: 200,
        corps: {
          defauts: defautsDeCopie(texte),
          // Proposée seulement quand elle diffère de celle qu'on a choisie : une
          // proposition qui répète le champ n'apprend rien.
          langue: proposee && base(proposee.etiquette) !== base(langue) ? proposee : null,
          approchant: { doublons: doublonsProbables(db, texte).map((d) => ({
            ...d, sens: estDroiteAGauche(d.langue) ? "rtl" : "ltr",
          })) },
        },
      };
    }

    // Réparer ce qu'on a demandé, et seulement ça, AVANT l'enregistrement.
    if (r.methode === "POST" && chemin === "/api/saisie/reparer") {
      const dit = seulement(r.corps, ["texte", "genres", "marques"]);
      if (typeof dit.texte !== "string") throw new Refus("aucun texte à réparer");
      const genres = dit.genres;
      if (!Array.isArray(genres) || genres.some((g) => !GENRES.includes(g as Genre)))
        throw new Refus(`« genres » est une liste prise dans : ${GENRES.join(", ")}.`);
      const repare = reparer(dit.texte, genres as Genre[]);
      return { statut: 200, corps: { texte: repare, marques: reporter(dit.texte, repare, marquesDites(dit.marques) ?? []) } };
    }

    if (r.methode === "GET" && chemin === "/api/saisie") {
      // CE QUI A DÉJÀ ÉTÉ RAPATRIÉ, et ce que nous avons nommé nous-mêmes — rien
      // d'autre. Cette route ne va jamais chez Zotero : l'écran s'ouvre et fonctionne
      // sans aucun accès au réseau. La recherche de notice, seule à s'en servir quand il
      // répond, a sa route à part (`/api/zotero/notices`, tranché le 14 décembre).
      //
      // La liste ne sort que ce que le formulaire lit : une réponse qui porte plus que
      // ce qu'on lui demande finit par être lue pour autre chose.
      return { statut: 200, corps: {
        systemes: systemes(db),
        // Le nombre de citations, que la liste des livres montre à côté de chacun.
        editions: editions(db).map((e) => ({ id: e.id, libelle: e.libelle, citations: e.versions,
          deZotero: e.deZotero, publication: publicationDe(db, e.id) })),
        // Les rôles viennent du noyau, comme les systèmes : l'écran qui les réécrirait
        // en ferait une seconde liste, et le schéma en a déjà une sous forme de CHECK.
        roles: [...ROLES],
        // Les autorités, pour l'écran de recherche qui lit aussi cette liste : « mes
        // traductions personnelles » est un rôle ET une autorité.
        autorites: [...AUTORITES],
      } };
    }

    // LA SAISIE RAPIDE reprend le livre et la langue de la dernière citation entrée À LA
    // MAIN : on recopie rarement une seule phrase d'un livre. Un import ne compte pas — il
    // proposerait un livre qu'on n'a pas sous les yeux.
    if (r.methode === "GET" && chemin === "/api/saisie/derniere") {
      const d = derniereSaisie(db);
      const e = d?.edition ? editions(db).find((x) => x.id === d.edition) : undefined;
      return { statut: 200, corps: {
        langue: d?.langue ?? "fr",
        livre: e ? { edition: e.id, libelle: e.libelle, citations: e.versions } : null,
      } };
    }

    // LA RECHERCHE DE NOTICE, sur une route à part (tranché le 14 décembre) : `/api/saisie`
    // reste lisible hors ligne, et c'est ici seulement que l'écran attend Zotero. Elle
    // répond toujours 200 : Zotero fermé n'est pas une erreur, c'est un état qui se dit.
    if (r.methode === "GET" && chemin === "/api/zotero/notices") {
      const z = ctx.zotero ?? {};
      return { statut: 200, corps: await chercherNotices(db, p.get("q") ?? "", {
        ...(z.baseLocale ? { baseLocale: z.baseLocale } : {}),
        ...("bibliotheque" in z ? { bibliotheque: z.bibliotheque ?? null } : {}),
      }) };
    }

    if (r.methode === "POST" && chemin === "/api/citer") {
      const dit = seulement(r.corps, ["texte", "marques", "langue", "edition", "role",
                                      "oeuvre", "oeuvre-tri", "auteur", "auteur-tri",
                                      "traducteur", "traducteur-tri",
                                      // Nom et prénom donnés à part, un ou plusieurs.
                                      "auteurs", "traducteur-prenom",
                                      // La saisie refaite (écran 3) : tout ce qui se
                                      // décide en saisissant entre dans la MÊME
                                      // transaction que le texte.
                                      "a-verifier", "note", "tags", "dossiers",
                                      "travail", "claim", "traduction",
                                      "apercu", "profil", "style",
                                      // Le livre, quand il n'est pas encore dans la
                                      // base : une notice de Zotero à rapatrier, ou un
                                      // nom donné à la main.
                                      "zotero", "zotero-bibliotheque", "zotero-type", "livre-nomme",
                                      // Éditeur, lieu, date et le reste.
                                      "publication",
                                      // Une page scannée : le jeton de la lecture, et
                                      // « la page EST le passage ».
                                      "lecture", "tout",
                                      ...CHAMPS_ADRESSE]);
      // Le formulaire passe par la MÊME lecture d'adresse que les deux commandes, et
      // c'est tout l'intérêt de lui donner cette forme : `adresseDemandee` prend un
      // « comment s'appelle ce champ ? », pas une ligne de commande. Une troisième copie
      // de la règle des rangs aurait divergé comme les deux premières — celle
      // d'`oceriser` avait divergé le jour de son écriture.
      const champ = (n: string): string | undefined => {
        const v = dit[n];
        return typeof v === "string" ? v : undefined;
      };
      // UNE PAGE SCANNÉE passe par le même formulaire que le texte tapé. L'écran ne donne
      // qu'un jeton : le moteur enregistré est celui de la lecture gardée. L'aperçu
      // n'enregistre rien, et ne demande donc pas encore d'avoir coupé la page.
      const jetonLu = champ("lecture") || undefined;
      if (jetonLu && !ctx.attente) throw new Refus("ce service ne retient pas de lecture");
      let retenu: ReturnType<typeof passageRetenu> | null = null;
      if (jetonLu) {
        try {
          retenu = passageRetenu(ctx.attente!, jetonLu, champ("texte") ?? "",
                                 marquesDites(dit.marques) ?? [], oui(dit, "tout") || oui(dit, "apercu"));
        } catch (e) { if (estUnRefus(e)) throw new Refus((e as Error).message); throw e; }
      }
      const texte = retenu?.texte ?? champ("texte") ?? "";
      const cleZotero = champ("zotero")?.trim() || undefined;
      const livreNomme = champ("livre-nomme")?.trim() || undefined;
      if ([champ("edition"), cleZotero, livreNomme].filter(Boolean).length > 1)
        throw new Refus("un seul livre à la fois : un livre de la base, une notice de " +
                        "Zotero, ou un nom donné à la main.");
      // LE RÉSEAU AVANT L'ÉCRITURE : la notice se demande ici, hors de toute transaction.
      // Si Zotero s'est fermé entre la recherche et l'enregistrement, rien n'est écrit
      // et la phrase dit quoi faire — jamais une citation à moitié posée.
      const bibliothequeZotero = cleZotero
        ? (champ("zotero-bibliotheque")?.trim() || ctx.zotero?.bibliotheque || bibliothequeDeLaBase(db))
        : null;
      if (cleZotero && !bibliothequeZotero)
        throw new Refus("cette notice ne dit pas de quelle bibliothèque Zotero elle vient.");
      // Personnelle par défaut : c'est la seule qu'on cherchait avant les groupes.
      const typeZotero = champ("zotero-type") ?? "users";
      if (typeZotero !== "users" && typeZotero !== "groups")
        throw new Refus(`type de bibliothèque Zotero inconnu : « ${typeZotero} » (users ou groups).`);
      let notice: unknown = null;
      if (cleZotero) {
        try { notice = await laNotice(typeZotero, bibliothequeZotero!, cleZotero, ctx); }
        catch (e) { if (estUnRefus(e)) throw new Refus((e as Error).message); throw e; }
      }
      let edition = champ("edition") || undefined;
      const titre = champ("oeuvre")?.trim() || undefined;
      // Qui a écrit : `auteur` et sa forme à trier, ou `auteurs`, nom et prénom à part. Le
      // noyau compose les deux formes, pour que l'écran n'ait pas à savoir laquelle est où.
      const personnesDites = dit.auteurs ?? [];
      if (!Array.isArray(personnesDites) || personnesDites.some((a) =>
        typeof a?.nom !== "string" || (a.prenom !== undefined && typeof a.prenom !== "string")))
        throw new Refus("« auteurs » est une liste de noms, chacun avec « nom » et « prenom ».");
      const sansNom = (personnesDites as Array<{ nom: string; prenom?: string }>)
        .find((a) => !a.nom.trim() && a.prenom?.trim());
      if (sansNom) throw new Refus(`« ${sansNom.prenom!.trim()} » est un prénom sans nom : remplir aussi le nom de l'auteur.`);
      const auteurs: Array<{ nom: string; tri?: string }> = [
        ...(champ("auteur")?.trim()
          ? [{ nom: champ("auteur")!.trim(), ...(champ("auteur-tri")?.trim() ? { tri: champ("auteur-tri")!.trim() } : {}) }] : []),
        ...(personnesDites as Array<{ nom: string; prenom?: string }>).filter((a) => a.nom.trim())
          .map((a) => { const c = nomEtPrenom(a.nom, a.prenom); return c.tri === c.nom ? { nom: c.nom } : c; }),
      ];
      const traducteur = champ("traducteur-prenom")?.trim() && champ("traducteur")?.trim()
        ? nomEtPrenom(champ("traducteur")!, champ("traducteur-prenom"))
        : { nom: champ("traducteur")?.trim() ?? "", tri: champ("traducteur-tri")?.trim() ?? "" };
      // L'ÉCRAN NE DEMANDAIT NI L'ŒUVRE NI L'AUTEUR, que la ligne de commande demande
      // depuis toujours. Une citation saisie à l'écran ne pouvait donc jamais paraître
      // sous les niveaux « auteur » et « œuvre » de l'index locorum — celui que tout
      // REN-2 a construit. Il fallait repasser par le terminal pour un geste que le
      // formulaire avait sous la main.
      //
      // L'ŒUVRE NE SE DEMANDE PLUS POUR UN LIVRE COURANT : le livre suffit à porter son
      // auteur (`auteurDuLivre`). Sans livre ni œuvre, il n'y a rien à quoi l'attacher.
      if (auteurs.length && !titre && !edition && !cleZotero && !livreNomme)
        throw new Refus("un auteur s'attache à une œuvre ou à un livre, pas à un passage : " +
                        "choisir le livre dans la liste, ou le nommer à la main.");
      // TOUT OU RIEN, comme à la ligne de commande : une citation refusée ne doit pas
      // laisser derrière elle une œuvre et une personne sans passage.
      const transaction = commencer(db);
      try {
        const oeuvre = titre
          ? oeuvreDeTitre(db, titre, champ("oeuvre-tri")?.trim() || undefined)
          : undefined;
        // Rapatriée DANS la transaction : une citation refusée ne laisse pas derrière
        // elle une édition sans passage. Le cache, l'édition et la citation entrent
        // ensemble, ou rien.
        if (notice) edition = rapatrier(db, bibliothequeZotero!, "local", notice, typeZotero).edition;
        else if (livreNomme) edition = nommerEdition(db, livreNomme, oeuvre ?? null);
        if (dit.publication !== undefined) {
          const pub = publicationDite(dit.publication);
          if (!edition && CHAMPS_DU_LIVRE.some((c) => pub[c]?.trim()))
            throw new Refus("l'éditeur, le lieu et la date sont ceux d'un livre : choisir le livre, ou le nommer.");
          // Un livre nommé peut porter le nom d'un livre déjà là, dont l'écran n'a pas
          // montré les champs : un vide n'y efface rien.
          if (edition) decrireLeLivre(db, edition, livreNomme
            ? Object.fromEntries(Object.entries(pub).filter(([, v]) => v?.trim())) : pub);
        }
        if (oeuvre) {
          for (const a of auteurs) if (!reconnaitreLAuteur(db, oeuvre, a)) auteurDeNom(db, oeuvre, a.nom, a.tri);
        } else if (edition && auteurs.length) auteurDuLivre(db, edition, auteurs);
        const pose = saisir(db, {
          ...(oeuvre ? { oeuvre } : {}),
          ...(champ("role") ? { role: champ("role") as Role } : {}),
          // QUI A FAIT CETTE VERSION, comme aux deux commandes : le noyau refuse un
          // original qui en nommerait un, et le refus arrive en phrase.
          ...(traducteur.nom
            ? { traducteur: traducteur.nom, ...(traducteur.tri ? { traducteurTri: traducteur.tri } : {}) }
            : {}),
          texte,
          marques: retenu?.marques ?? marquesDites(dit.marques) ?? [],
          ...(retenu ? { ocr: retenu.ocr } : {}),
          // PRÉSENTE MAIS VIDE n'est pas ABSENTE. Le champ vidé par qui saisit
          // devenait « fr » en silence, et une citation grecque entrait en français.
          // Absent, le défaut s'applique ; vidé, `saisir` refuse et le dit.
          langue: "langue" in dit ? (champ("langue") ?? "") : (retenu?.langue ?? "fr"),
          ...(edition ? { edition } : {}),
          ...adresseDemandee(champ),
          // Une lecture de machine porte déjà sa marque : une seconde, posée à la main,
          // survivrait à la correction du texte.
          ...(!retenu && oui(dit, "a-verifier") ? { aVerifier: true } : {}),
          ...(champ("note")?.trim() ? { note: champ("note")!.trim() } : {}),
        });
        // Décocher « à vérifier » devant la page, c'est dire qu'on l'a relue. Ne rien en
        // dire ne lève rien.
        if (retenu && "a-verifier" in dit && !oui(dit, "a-verifier")) accepter(db, pose.version);
        const suite = poserLaSuite(db, pose, dit, edition ?? null);
        // L'APERÇU : tout est écrit, rendu, puis annulé. Le rendu voit donc exactement ce
        // que l'enregistrement donnerait — l'œuvre, l'adresse, la page —, sans qu'une
        // seule ligne reste. Une seconde façon de composer la référence sans écrire aurait
        // divergé de la vraie.
        if (oui(dit, "apercu")) {
          const regles = leProfil(champ("profil") ?? null);
          const xml = await styleXml(champ("style") ?? null, null);
          const rendu = await monter(db, versions(db, [pose.version, ...(suite.traduction ? [suite.traduction] : [])]),
                                     { profil: regles, styleXml: xml });
          transaction.annuler();
          return { statut: 200, corps: { apercu: true, ...rendu } };
        }
        transaction.valider();
        if (jetonLu) ctx.attente!.rendre(jetonLu);
        const ecrit = recu(db, pose);
        return {
          statut: 200,
          corps: {
            ...ecrit,
            // Le SENS D'ÉCRITURE vient du noyau, comme pour les résultats de recherche et
            // pour les cartes : le navigateur devinerait d'après les caractères, et une
            // citation hébraïque peut commencer par un chiffre. Sans lui, le reçu montrait
            // à l'envers le texte qu'on venait d'entrer — au seul instant où l'on regarde
            // justement s'il est entré comme il faut.
            sens: estDroiteAGauche(ecrit.langue) ? "rtl" : "ltr",
            // La phrase vient d'ici et non de l'écran : une citation qu'aucun mot ne
            // retrouve doit s'annoncer dans les mêmes termes au terminal et à l'écran,
            // et deux formulations d'une même règle finissent par ne plus dire la même
            // chose.
            avisMuette: ecrit.repli === "" ? AVIS_MUETTE : null,
            ...suite,
          },
        };
      } catch (e) {
        transaction.annuler();
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // ─── les deux gestes qui restaient au terminal ───────────────────────────
    //
    // Ranger une citation dans un travail, la classer sous un thème, lui ajouter une
    // version : trois gestes que le noyau savait faire et que l'écran ne savait pas
    // demander. La fiche IHM-1 les portait en cases ouvertes, et la dernière n'était même
    // pas faisable avant `versionner`, écrit le 21 septembre.
    //
    // La citation visée se désigne par SON IDENTIFIANT DE VERSION — l'écran l'a, il vient
    // de la lister. On passe quand même par `designer`, pour que le refus se lise pareil
    // qu'au terminal et pour que le passage ne se déduise pas ici d'une requête écrite
    // une seconde fois.

    if (r.methode === "POST" && chemin === "/api/ranger") {
      const dit = seulement(r.corps, ["version", "collection", "tri", "claim"]);
      const version = typeof dit.version === "string" ? dit.version : "";
      const libelle = typeof dit.collection === "string" ? dit.collection.trim() : "";
      const claim = typeof dit.claim === "string" ? dit.claim.trim() : "";
      const tri = typeof dit.tri === "string" ? dit.tri.trim() : "";
      if (!libelle) throw new Refus("il faut un chantier où ranger la citation");
      try {
        const d = designer(db, { version });
        // Le travail naît s'il n'existe pas : c'est le geste de l'écran — on range dans
        // le chapitre qu'on écrit, et exiger de l'avoir créé d'abord ferait un
        // aller-retour pour rien. La commande `ranger` fait déjà ainsi.
        // La forme à trier passe aussi ici, comme pour un thème : un travail « La
        // Cité antique » se rangerait sous L, et c'est la seule occasion de le dire.
        const col = creerCollection(db, libelle, ...(tri ? [{ sortLabel: tri }] : []));
        const u = citerDans(db, {
          passage: d.passage, collection: col.id,
          ...(claim ? { claim } : {}),
          versions: [d.version],
        });
        return {
          statut: 200,
          corps: {
            usage: u.id, collection: col.label, claim: u.claim,
            usages: contenu(db, col.id).length,
          },
        };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // ─── les usages d'une citation, et en retirer un ─────────────────────────
    //
    // L'écran savait RANGER une citation et ne savait pas montrer où elle l'était déjà,
    // ni défaire un rangement : le geste `ranger --retirer` existait au terminal seul.
    // Une citation citée depuis l'écran y était donc ineffaçable, et le refus de
    // `supprimer` renvoyait vers une commande.

    if (r.methode === "GET" && chemin === "/api/usages") {
      const version = p.get("version") ?? "";
      try {
        const d = designer(db, { version });
        return {
          statut: 200,
          corps: {
            usages: usagesDe(db, d.passage).map((u) => ({
              id: u.id, claim: u.claim, contexte: u.contexte,
              collection: u.collection ? collectionDe(db, u.collection).label : null,
            })),
          },
        };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    if (r.methode === "POST" && chemin === "/api/retirer") {
      const dit = seulement(r.corps, ["usage", "ecrire"]);
      const usage = typeof dit.usage === "string" ? dit.usage : "";
      if (!usage) throw new Refus("il faut dire quel usage retirer");
      try {
        // ANNONCER D'ABORD, comme au terminal : sans `ecrire`, la route dit ce qui
        // partirait et ne touche à rien. L'écran fait deux appels, et c'est voulu — le
        // second est la confirmation, avec l'annonce sous les yeux.
        return { statut: 200, corps: retirerUsage(db, usage, { ecrire: oui(dit, "ecrire") }) };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    if (r.methode === "POST" && chemin === "/api/classer") {
      const dit = seulement(r.corps, ["version", "tag", "tri", "retirer"]);
      const version = typeof dit.version === "string" ? dit.version : "";
      const tag = typeof dit.tag === "string" ? dit.tag.trim() : "";
      const tri = typeof dit.tri === "string" ? dit.tri.trim() : "";
      if (!tag) throw new Refus("il faut un thème à poser");
      try {
        const d = designer(db, { version });
        // La forme à trier passe si l'écran la donne : c'est elle qui décide de la place
        // dans un index, et la refuser ici obligerait à repasser par le terminal pour
        // ranger « La Rhétorique » sous R.
        const c = creerConcept(db, tag, ...(tri ? [{ sortLabel: tri }] : []));
        if (oui(dit, "retirer")) retirer(db, d.passage, c.id);
        else affecter(db, d.passage, c.id);
        return {
          statut: 200,
          corps: {
            tag: c.label, tri: c.sortLabel, retire: oui(dit, "retirer"),
            themes: conceptsDe(db, d.passage).map((x) => x.label),
          },
        };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    if (r.methode === "POST" && chemin === "/api/versionner") {
      const dit = seulement(r.corps,
                            ["version", "texte", "marques", "langue", "role", "edition", "page",
                             "traducteur", "traducteur-tri"]);
      const mot = (n: string) => (typeof dit[n] === "string" ? (dit[n] as string) : undefined);
      const version = mot("version") ?? "";
      // Pas de contrôle de langue ICI : `versionner` le fait, et son message est le même
      // des deux côtés. Celui qui vivait à cette place nommait `--langue`, une option de
      // ligne de commande, dans une réponse que l'écran affiche.
      const langue = (mot("langue") ?? "").trim();
      try {
        const d = designer(db, { version });
        const ajoutee = versionner(db, {
          passage: d.passage, texte: mot("texte") ?? "", langue,
          marques: marquesDites(dit.marques) ?? [],
          ...(mot("role") ? { role: mot("role") as Role } : {}),
          ...(mot("edition") ? { edition: mot("edition") } : {}),
          ...(mot("page") ? { locator: mot("page"), typeLocator: "page" as const } : {}),
          ...(mot("traducteur")?.trim()
            ? { traducteur: mot("traducteur")!.trim(), traducteurTri: mot("traducteur-tri")?.trim() || null }
            : {}),
          // Tirée de la version DÉSIGNÉE, comme au terminal : « la traduction de ce
          // texte-là », et non une supposition.
          derivedeDe: d.version,
        });
        return {
          statut: 200,
          corps: {
            version: ajoutee,
            versions: versionsDe(db, d.passage).map((v) => ({
              ...v, sens: estDroiteAGauche(v.langue) ? "rtl" : "ltr",
            })),
          },
        };
      } catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // ─── océriser depuis l'écran ─────────────────────────────────────────────
    //
    // Le geste en deux temps. Le premier prend l'image et rend ce que la machine a lu ;
    // l'image ne lui survit pas. Le second prend le passage qu'un humain a retenu, et la
    // PROVENANCE vient de la lecture gardée, jamais de ce que l'écran raconte.

    if (r.methode === "GET" && chemin === "/api/ocr") {
      const e = ctx.executant;
      return {
        statut: 200,
        corps: {
          executant: e ? { nom: e.nom, langues: e.langues, distant: e.distant } : null,
          // Le dire ICI plutôt que de laisser l'écran deviner : un service lancé sans
          // exécutant n'est pas en panne, il n'en a pas reçu, et la manœuvre se nomme.
          sansMoteur: e ? null : sansMoteur(ctx),
        },
      };
    }

    if (r.methode === "POST" && chemin === "/api/ocr/lire") {
      const exe = ctx.executant;
      if (!exe) throw new Refus(ctx.appli ? sansMoteur(ctx)
        : "aucun exécutant n'a été donné au service : rien ne peut océriser.");
      if (!ctx.attente) throw new Refus("ce service ne retient pas de lecture");
      const image = r.corps;
      if (!(image instanceof Uint8Array) || image.length === 0)
        throw new Refus("aucune image reçue : le corps de la requête est vide.");
      // La langue est OBLIGATOIRE et sans défaut, ici comme en ligne de commande. Une
      // page de grec lue en croyant lire du français ne rend pas d'erreur : elle rend du
      // latin plausible, et la faute se découvre au moment de citer.
      const langue = p.get("langue") || "";
      if (!langue) throw new Refus(
        "la langue attendue n'est pas dite. Aucun moteur ne la devine, et une page de " +
        "grec lue en croyant lire du français rend du texte plausible et faux.");
      // Le nom sert à l'extension, dont un moteur peut avoir besoin. Ce qui vient de
      // l'écran ne devient jamais un chemin : `deposer` refuse tout ce qui sort de
      // l'atelier, et on ne lui donne ici qu'un nom sans dossier.
      const nom = (p.get("nom") || "page").replace(/[^\w.-]/g, "_").slice(0, 60);
      try {
        const proposition = lireLaPage(exe, langue, [{ id: "p1", nom, contenu: image }],
          p.get("jAccepteQueCaSorte") === "oui" ? { jAccepteQueCaSorte: true } : {});
        const { jeton } = ctx.attente.retenir(proposition, langue);
        return {
          statut: 200,
          corps: {
            lecture: jeton, ...proposition,
            // LES DEUX FORMES de la page entière. L'écran présente `texte` — les lignes,
            // parce que c'est ainsi qu'on repère l'en-tête et la note pour les couper — et
            // `prose` est ce que le même texte devient joint.
            //
            // Elle n'est pas là pour être affichée : elle est la SECONDE FORME QUE LE GARDE
            // DOIT CONNAÎTRE. « Écrire exige de choisir » refuse le texte qu'on n'a pas
            // touché ; il refusait une seule forme, et la page entière est passée par
            // l'autre. Un essai attache cette liste à ce que la couture rend ici : ajouter
            // une troisième forme sans l'ajouter au garde fera tomber la suite.
            prose: joindre(proposition.lignes),
          },
        };
      } catch (e) {
        // Y COMPRIS CELLES DE L'EXÉCUTANT : une panne de l'outil d'océrisation est un
        // refus nommé comme un autre, et le public de son message est celui qui a lancé
        // la commande.
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    if (r.methode === "POST" && chemin === "/api/ocr/joindre") {
      // Joindre les lignes d'un texte que l'écran a déjà coupé. Une route pour une
      // fonction de trois lignes, oui — parce que la règle qu'elle porte n'est pas
      // évidente : le tiret de fin de ligne se garde, le blanc de paragraphe sépare. En
      // la réécrivant à l'écran on en ferait une seconde copie, et ce dépôt a passé la
      // journée à réparer des secondes copies.
      const dit = seulement(r.corps, ["texte", "marques"]);
      if (typeof dit.texte !== "string") throw new Refus("aucun texte à joindre");
      const prose = joindre(dit.texte.split("\n"));
      return { statut: 200, corps: { prose, marques: reporter(dit.texte, prose, marquesDites(dit.marques) ?? []) } };
    }

    // ─── relire les annotations de Zotero depuis l'écran ─────────────────────
    //
    // Le geste de `npm run importer`, sur la bibliothèque que la base connaît, et le
    // même défaut : la première demande annonce, la seconde écrit. La lecture est
    // INTÉGRALE — c'est elle qui voit ce qui a disparu de Zotero ; l'écran n'offre pas
    // `--rapide`, dont le prix ne se lit pas sur un bouton.
    //
    // Zotero fermé n'est pas une panne : la route le dit en toutes lettres, avec la date
    // de la dernière lecture, et l'écran garde tout lisible (invariant 5, écran 8).

    if (r.methode === "GET" && chemin === "/api/importer") {
      const z = bibliothequeEtProvenance(db);
      const comptes = comptesDeLaBase(db);
      return { statut: 200, corps: { zotero: {
        bibliotheque: z?.bibliotheque ?? null, provenance: z?.provenance ?? null,
        derniere: z ? comptes.lectures.find((l) => l.bibliotheque === z.bibliotheque)?.le ?? null : null,
        annotations: comptes.annotations,
      } } };
    }

    if (r.methode === "POST" && chemin === "/api/zotero/importer") {
      const dit = seulement(r.corps ?? {}, ["ecrire", "laisser"]);
      const laisser = dit.laisser === undefined ? {} : laisserDit(dit.laisser);
      const ecrire = oui(dit, "ecrire");
      const bibliotheque = ctx.zotero?.bibliotheque ?? bibliothequeDeLaBase(db);
      if (!bibliotheque)
        throw new Refus("cette base ne connaît pas encore sa bibliothèque Zotero : " +
                        "son numéro se pose à l'écran Base, carte Zotero.");
      const { ClientZotero, cleZotero, CleAbsente } = await import("../../noyau/zotero/client.ts");
      const { importer, autresBibliotheques } = await import("../../noyau/zotero/importer.ts");
      const { lirePortee } = await import("../../noyau/zotero/cache.ts");
      const portee = lirePortee(bibliotheque);
      const cle = cleZotero();
      const client = new ClientZotero({
        bibliotheque: portee.id, type: portee.type,
        ...(cle ? { cle } : {}),
        ...(ctx.zotero?.baseLocale ? { baseLocale: ctx.zotero.baseLocale } : {}),
      });
      try {
        const rapport = await importer(db, client, bibliotheque, { ecrire, laisser });
        return { statut: 200, corps: {
          bibliotheque, source: await client.source(), rapport,
          anciennes: autresBibliotheques(db, bibliotheque),
        } };
      } catch (e) {
        if (e instanceof CleAbsente) {
          const le = comptesDeLaBase(db).lectures.find((l) => l.bibliotheque === bibliotheque)?.le ?? null;
          return { statut: 200, corps: { bibliotheque, injoignable: { constat: e.message.split("\n")[0], derniere: le } } };
        }
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    // ─── recueillir une liseuse depuis l'écran ───────────────────────────────
    //
    // Le geste de la commande, en deux appels et sans rien retenir entre eux : le
    // premier annonce, le second écrit — et c'est le même fichier qui est renvoyé, pas un
    // jeton. Un fichier de liseuse se relit en une fraction de seconde, et le garder
    // côté service ferait vivre une copie des surlignages de quelqu'un plus longtemps
    // que le geste. L'appareil se lit à la signature du fichier : une base Kobo commence
    // par celle de SQLite, un Kindle ne donne que du texte.

    // Le réglage de macOS qui laisse lire Apple Books. L'adresse ouverte est FIXE : rien de
    // la demande n'arrive jusqu'au système.
    if (r.methode === "POST" && chemin === "/api/apple-books/reglage") {
      try { await (ctx.ouvrirReglage ?? ouvrirLeReglage)(); }
      catch (e) {
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
      return { statut: 200, corps: { ouvert: true } };
    }

    if (r.methode === "POST" && chemin === "/api/recueillir") {
      const lus = ["nom", "langue", "ecrire", "source", "langues", "rattacher", "extraits", "choix"];
      const hors = [...new Set(p.keys())].filter((k) => !lus.includes(k));
      if (hors.length)
        throw new Refus(`champ inconnu : ${hors.join(", ")}\n` +
                        `Ceux que cette demande lit : ${lus.join(", ")}`);
      const ecrire = p.get("ecrire");
      if (ecrire !== null && ecrire !== "oui")
        throw new Refus(`« ecrire » se dit « oui » ou ne se dit pas, et vaut « ${ecrire} ».`);
      // Apple Books n'a pas de fichier à envoyer : ses bases sont dans le conteneur de
      // l'appli, sur le Mac où tourne CE service, et un navigateur ne sait pas les choisir
      // dans un dossier caché de la bibliothèque. Le service les lit lui-même — copiées.
      const source = p.get("source");
      if (source !== null && source !== "apple-books")
        throw new Refus(`« source » se dit « apple-books » ou ne se dit pas, et vaut « ${source} ».`);
      const { choix, fichier: octets } = choixEtFichier(r.corps instanceof Uint8Array ? r.corps : new Uint8Array(0), p.get("choix"));
      if (source === null && octets.length === 0)
        throw new Refus("aucun fichier reçu : le corps de la requête est vide.");
      try {
        const lu: Lecture = source === "apple-books"
          ? await lireAppleBooks(ctx.appleBooks)
          : await lireDesOctets(octets);
        const fait = recueillir(db, lu, {
          ...choix,
          ...(p.get("nom")?.trim() ? { nom: p.get("nom")!.trim() } : {}),
          ...(p.get("langue") !== null ? { langue: p.get("langue")! } : {}),
          ...(p.get("langues") !== null ? { langues: tableDeChaines(p.get("langues")!, "langues") } : {}),
          ...(p.get("rattacher") !== null ? { rattacher: tableDeChaines(p.get("rattacher")!, "rattacher") } : {}),
          ...(p.get("extraits") !== null ? { extraits: p.get("extraits")! } : {}),
          ecrire: ecrire === "oui",
        });
        // Les surlignages eux-mêmes ne repartent pas : l'écran n'en a pas besoin pour
        // décider, et un fichier de plusieurs milliers d'entrées ferait une réponse du
        // poids du fichier.
        const { surlignages: _s, remplaces, ...lecture } = lu;
        return { statut: 200, corps: { ...fait, lecture: { ...lecture, remplaces: remplaces.length } } };
      } catch (e) {
        // Un état de ce Mac, comme Zotero fermé, et non une demande mal faite.
        if (e instanceof AppleBooksProtege)
          return { statut: 200, corps: { protege: { appli: quiLit(ctx.appli === true) } } };
        if (estUnRefus(e)) throw new Refus((e as Error).message);
        throw e;
      }
    }

    return { statut: 404, corps: { erreur: `rien à cette adresse : ${chemin}` } };
  } catch (e) {
    // Les refus que le noyau nomme deviennent des réponses : ils sont destinés à être
    // lus. Le reste remonte — une erreur inconnue déguisée en message d'utilisateur est
    // un défaut qu'on ne retrouve plus.
    if (e instanceof Refus || e instanceof RechercheVide || e instanceof TexteIndicible
        || e instanceof AdresseIndicible || e instanceof RoleInconnue || e instanceof AutoriteInconnue
        || e instanceof ReglageIllisible)
      return { statut: 400, corps: { erreur: (e as Error).message } };
    throw e;
  }
}
