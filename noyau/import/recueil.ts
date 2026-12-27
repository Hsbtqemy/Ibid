// IMP-1 — recueillir un fichier de liseuse, d'où que vienne la demande.
//
// La commande et l'écran font le MÊME geste : lire le fichier, annoncer ce qui entrerait,
// écrire si on le demande. Ce module le porte une fois. Avant lui, tout vivait dans la
// commande, et l'écran aurait dû en refaire une copie — la faute que ce dépôt a réparée
// plus de fois qu'aucune autre.
//
// Ce qui reste à chaque porte, c'est la FORME du compte rendu : la commande nomme ses
// options (« relancer avec --ecrire »), l'écran ne nomme jamais une option de ligne de
// commande. Le compte rendu est donc rendu en données, et chacun l'écrit dans sa langue.

import type { DatabaseSync } from "node:sqlite";
import { lireKindle } from "./kindle.ts";
import { ouvrirKobo, ouvrirCopieKobo, lireSurlignagesKobo, BaseKoboIllisible } from "./kobo.ts";
import { lireCarnetKindle, formeDuCarnet, type LectureCarnet } from "./carnet-kindle.ts";
import { lireAppleBooksDuDisque, estAppleBooks, type LectureAppleBooks } from "./apple-books.ts";
import { lireOctets } from "./clippings.ts";
import { ecrireSurlignages, dejaEnBase, portee, type Surlignage, type Appareil, type RapportLiseuse, type ChoixDuRecueil }
  from "./liseuse.ts";
import { Refusable } from "../refus.ts";
import { plainteDeLangue } from "../typo/langue.ts";

export class RecueilRefuse extends Refusable {}

/** Ce que la lecture d'un fichier rend, quel que soit l'appareil.
 *
 *  `appareil` dit sous quelle portée les surlignages entrent ; `format` dit ce qu'on a lu.
 *  Le carnet de l'appli Kindle entre sous `kindle`, comme le `My Clippings.txt` : c'est le
 *  même compte Amazon, et les deux se reconnaissent quand ils disent la même chose. */
export type Lecture =
  | {
      appareil: "kindle";
      format: "clippings";
      surlignages: Surlignage[];
      /** Les clés des anciennes formes d'un surlignage étendu depuis. */
      remplaces: string[];
      entrees: number;
      encodage: string;
      signets: number;
      limites: string[];
      notesSansSurlignage: number;
      nonReconnues: Array<{ rang: number; meta: string; pourquoi: string }>;
      malformees: number;
    }
  | {
      appareil: "kobo";
      format: "kobo";
      surlignages: Surlignage[];
      remplaces: string[];
      lignes: number;
      sansTexte: number;
      caches: number;
      absentes: string[];
    }
  | ({
      appareil: "kindle";
      format: "carnet";
      remplaces: string[];
      /** html ou csv : la forme du carnet exporté. */
      forme: LectureCarnet["format"];
    } & Omit<LectureCarnet, "format">)
  | ({
      appareil: "apple_books";
      format: "apple_books";
      remplaces: string[];
    } & LectureAppleBooks);

/** Les seize premiers octets de toute base SQLite. Ce n'est pas deviner : c'est la
 *  signature du format, que SQLite écrit lui-même en tête de chaque fichier. Un Kindle ne
 *  donne que du texte, un Kobo ne donne qu'une base ; le fichier dit lequel il est. */
const SIGNATURE_SQLITE = "SQLite format 3\u0000";

export function appareilDuFichier(octets: Uint8Array): Appareil {
  const tete = Buffer.from(octets.subarray(0, 16)).toString("latin1");
  return tete === SIGNATURE_SQLITE ? "kobo" : "kindle";
}

export function lireClippings(octets: Buffer | string): Lecture {
  const k = lireKindle(octets);
  return {
    appareil: "kindle",
    format: "clippings",
    surlignages: k.surlignages.map((s) => ({
      cle: s.cle, ouvrage: s.ouvrage, texte: s.texte, note: s.note, langue: null,
      page: s.page, emplacement: s.emplacement, position: null, ajouteLe: s.ajouteLe,
    })),
    remplaces: k.remplaces.map((r) => r.cle),
    entrees: k.entrees,
    encodage: k.encodage,
    signets: k.signets,
    limites: [...new Set(k.limites.map((l) => l.ouvrage))],
    notesSansSurlignage: k.notesSansSurlignage.length,
    nonReconnues: k.nonReconnues,
    malformees: k.malformees,
  };
}

const deKobo = (lu: ReturnType<typeof lireSurlignagesKobo>): Lecture => ({
  appareil: "kobo", format: "kobo", surlignages: lu.surlignages, remplaces: [],
  lignes: lu.lignes, sansTexte: lu.sansTexte, caches: lu.caches, absentes: lu.absentes,
});

/** Une base Kobo NOMMÉE sur le disque : copiée avant d'être ouverte, parce que même en
 *  lecture seule SQLite peut écrire à côté d'elle. */
export async function lireKoboDuDisque(chemin: string): Promise<Lecture> {
  const { db, fermer } = await ouvrirCopieKobo(chemin);
  try { return deKobo(lireSurlignagesKobo(db)); } finally { fermer(); }
}

/** Une base Kobo REÇUE en octets — depuis l'écran. Elle est déjà une copie : on la pose
 *  dans un dossier temporaire le temps de la lire, et rien n'en reste ensuite. */
export async function lireKoboDesOctets(octets: Uint8Array): Promise<Lecture> {
  const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dossier = mkdtempSync(join(tmpdir(), "ibid-kobo-"));
  try {
    const fichier = join(dossier, "KoboReader.sqlite");
    writeFileSync(fichier, octets);
    // Le refus d'ouverture nommerait le fichier TEMPORAIRE, qui ne dit rien à celui qui
    // a choisi le sien : on le redit sans chemin.
    const db = await ouvrirKobo(fichier).catch((e: unknown) => {
      if (!(e instanceof BaseKoboIllisible)) throw e;
      throw new BaseKoboIllisible(
        "ce fichier porte la signature d'une base SQLite, mais ne s'ouvre pas comme telle.\n" +
        "Il est peut-être tronqué : le reprendre sur la liseuse, éjectée proprement.");
    });
    try {
      // La base d'annotations d'Apple Books est aussi une base SQLite. Seule, elle ne
      // nomme pas ses livres : on renvoie vers la lecture sur le Mac, qui prend les deux.
      if (estAppleBooks(db))
        throw new RecueilRefuse(
          "ce fichier est la base d'annotations d'Apple Books. Elle ne se lit pas seule — les\n" +
          "titres des livres sont dans une autre base. Utiliser « Lire Apple Books sur ce Mac ».");
      return deKobo(lireSurlignagesKobo(db));
    } finally { db.close(); }
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

export function lireCarnet(octets: Buffer | string): Lecture {
  const { format: forme, ...c } = lireCarnetKindle(octets);
  return { appareil: "kindle", format: "carnet", forme, remplaces: [], ...c };
}

/** Apple Books, lu sur le disque de CE Mac (ou sous le dossier `Documents` nommé). */
export async function lireAppleBooks(dossier?: string): Promise<Lecture> {
  const lu = await lireAppleBooksDuDisque(dossier);
  return { appareil: "apple_books", format: "apple_books", remplaces: [], ...lu };
}

/** Ce qu'un fichier reçu en octets contient, lu à sa forme : une base SQLite est un Kobo,
 *  un HTML ou un CSV de carnet vient de l'appli Kindle, le reste est un `My Clippings.txt`. */
export async function lireDesOctets(octets: Uint8Array): Promise<Lecture> {
  if (!octets.length) throw new RecueilRefuse("le fichier reçu est vide.");
  if (appareilDuFichier(octets) === "kobo") return lireKoboDesOctets(octets);
  const brut = Buffer.from(octets);
  const { texte } = lireOctets(brut);
  if (formeDuCarnet(texte)) return lireCarnet(brut);
  // Une image donnerait une annonce vide, qui se lirait « rien à prendre » au lieu de
  // « pas le bon fichier ». Le séparateur suffit à reconnaître un « My Clippings », même
  // dans une langue que le lecteur ne sait pas : celui-là doit continuer à s'annoncer.
  if (!/^={5,}\s*$/m.test(texte))
    throw new RecueilRefuse("aucune entrée de liseuse dans ce fichier : ce n'est ni un « My Clippings.txt », " +
                            "ni une base Kobo, ni un carnet exporté.");
  return lireClippings(brut);
}

export type Recueil = {
  portee: string;
  langue: string;
  rapport: RapportLiseuse;
  /** Les citations déjà en base sous l'ancienne forme d'un surlignage étendu depuis. */
  anciens: number;
};

/** Annoncer, ou écrire. Le défaut n'écrit rien : c'est la demande qui le dit. */
export function recueillir(
  db: DatabaseSync, lu: Lecture,
  o: {
    nom?: string; langue?: string; ecrire: boolean;
    /** Une langue par ouvrage, choisie dans l'annonce. */
    langues?: Readonly<Record<string, string>>;
    /** Une édition par ouvrage : « Rattacher » à la notice que l'annonce suggère. */
    rattacher?: Readonly<Record<string, string>>;
    /** L'ouvrage dont on veut voir les surlignages avant d'écrire. */
    extraits?: string;
  } & ChoixDuRecueil,
): Recueil {
  // La langue « und », non déterminée, est le défaut honnête : un Kindle ne la dit jamais,
  // et en mettre une au hasard ferait plier le texte selon des règles qui ne sont pas
  // les siennes.
  const langue = o.langue?.trim() || "und";
  const plainte = plainteDeLangue(langue);
  if (plainte) throw new RecueilRefuse(plainte);
  const ouvrages = new Set(lu.surlignages.map((s) => s.ouvrage));
  const langues: Record<string, string> = {};
  for (const [ouv, l] of Object.entries(o.langues ?? {})) {
    if (!ouvrages.has(ouv)) throw new RecueilRefuse(`aucun ouvrage « ${ouv} » dans ce fichier.`);
    const propre = l.trim();
    if (!propre) continue;
    const p = plainteDeLangue(propre);
    if (p) throw new RecueilRefuse(`${ouv} : ${p}`);
    langues[ouv] = propre;
  }
  const existe = db.prepare("SELECT 1 FROM edition WHERE id = ?");
  for (const [ouv, e] of Object.entries(o.rattacher ?? {})) {
    if (!ouvrages.has(ouv)) throw new RecueilRefuse(`aucun ouvrage « ${ouv} » dans ce fichier.`);
    if (!existe.get(e)) throw new RecueilRefuse(`aucune édition ${e} dans cette base, pour « ${ouv} ».`);
  }
  for (const ouv of [...Object.keys(o.laisser ?? {}), ...Object.keys(o.corriger ?? {})])
    if (!ouvrages.has(ouv)) throw new RecueilRefuse(`aucun ouvrage « ${ouv} » dans ce fichier.`);
  if (o.extraits !== undefined && !ouvrages.has(o.extraits))
    throw new RecueilRefuse(`aucun ouvrage « ${o.extraits} » dans ce fichier.`);
  const laPortee = portee(lu.appareil, o.nom ?? lu.appareil);
  const rapport = ecrireSurlignages(db, lu.appareil, laPortee, lu.surlignages, {
    ecrire: o.ecrire, langueParDefaut: langue, langues,
    ...(o.laisser ? { laisser: o.laisser } : {}),
    ...(o.corriger ? { corriger: o.corriger } : {}),
    ...(o.rattacher ? { rattacher: o.rattacher } : {}),
    ...(o.extraits !== undefined ? { extraits: o.extraits } : {}),
  });
  return { portee: laPortee, langue, rapport, anciens: dejaEnBase(db, laPortee, lu.remplaces) };
}
