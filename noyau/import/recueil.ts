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
import { ecrireSurlignages, dejaEnBase, portee, type Surlignage, type Appareil, type RapportLiseuse }
  from "./liseuse.ts";
import { Refusable } from "../refus.ts";
import { plainteDeLangue } from "../typo/langue.ts";

export class RecueilRefuse extends Refusable {}

/** Ce que la lecture d'un fichier rend, quel que soit l'appareil. */
export type Lecture =
  | {
      appareil: "kindle";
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
      surlignages: Surlignage[];
      remplaces: string[];
      lignes: number;
      sansTexte: number;
      caches: number;
      absentes: string[];
    };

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
  appareil: "kobo", surlignages: lu.surlignages, remplaces: [],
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
    try { return deKobo(lireSurlignagesKobo(db)); } finally { db.close(); }
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Ce qu'un fichier reçu en octets contient, l'appareil lu à sa signature. */
export async function lireDesOctets(octets: Uint8Array): Promise<Lecture> {
  if (!octets.length) throw new RecueilRefuse("le fichier reçu est vide.");
  return appareilDuFichier(octets) === "kobo"
    ? lireKoboDesOctets(octets)
    : lireClippings(Buffer.from(octets));
}

export type Recueil = {
  portee: string;
  langue: string;
  rapport: RapportLiseuse;
  /** Les citations déjà en base sous l'ancienne forme d'un surlignage étendu depuis. */
  anciens: number;
  /** Combien de surlignages par ouvrage, dans l'ordre du fichier. */
  parOuvrage: Array<{ ouvrage: string; surlignages: number }>;
};

/** Annoncer, ou écrire. Le défaut n'écrit rien : c'est la demande qui le dit. */
export function recueillir(
  db: DatabaseSync, lu: Lecture,
  o: { nom?: string; langue?: string; ecrire: boolean },
): Recueil {
  // La langue « und », non déterminée, est le défaut honnête : un Kindle ne la dit jamais,
  // et en mettre une au hasard ferait plier le texte selon des règles qui ne sont pas
  // les siennes.
  const langue = o.langue?.trim() || "und";
  const plainte = plainteDeLangue(langue);
  if (plainte) throw new RecueilRefuse(plainte);
  const laPortee = portee(lu.appareil, o.nom ?? lu.appareil);
  const rapport = ecrireSurlignages(db, lu.appareil, laPortee, lu.surlignages,
    { ecrire: o.ecrire, langueParDefaut: langue });
  const parOuvrage = new Map<string, number>();
  for (const x of lu.surlignages) parOuvrage.set(x.ouvrage, (parOuvrage.get(x.ouvrage) ?? 0) + 1);
  return {
    portee: laPortee, langue, rapport, anciens: dejaEnBase(db, laPortee, lu.remplaces),
    parOuvrage: [...parOuvrage].map(([ouvrage, surlignages]) => ({ ouvrage, surlignages })),
  };
}
