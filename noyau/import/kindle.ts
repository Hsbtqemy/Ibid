// IMP-1 — ce qu'un `My Clippings.txt` contient, entrée par entrée, pour l'import.
//
// Le relevé (`clippings.ts`) lit le fichier sans rien en conclure. Ce module-ci en
// conclut, et c'est pourquoi il tient une liste de MOTS là où le relevé s'y refusait :
// pour importer, il faut savoir qu'une entrée est un surlignage, une note ou un signet,
// et le fichier ne le dit que dans la langue de l'appareil.
//
// ─── Ce qui a été tranché le 13 décembre, sans fichier réel ─────────────────────
//
// L'import a été demandé avant que le relevé ait pu tourner sur un vrai fichier — la
// machine de l'auteur était éteinte. Tout ce qui suit repose donc sur la forme PUBLIQUE et
// connue du format, et chaque supposition échoue BRUYAMMENT plutôt qu'en silence : une
// entrée dont la forme n'est pas reconnue n'est ni devinée ni importée, elle est comptée
// et nommée par sa forme. Le relevé d'un vrai fichier dira ce qu'il faut ajouter.
//
//   · LA SORTE se lit dans le premier champ, par une liste de mots en sept langues.
//     Un mot inconnu fait une entrée « non reconnue » — jamais un surlignage par défaut.
//   · L'IDENTITÉ est fabriquée, puisque Kindle n'en donne aucune : l'ouvrage, le début
//     de l'emplacement et le texte. Le texte en fait partie parce que deux surlignages
//     différents peuvent commencer au même emplacement — le relevé le compte exprès.
//   · LE SURLIGNAGE ÉTENDU : Kindle le réécrit à la suite sans retirer l'ancien. Dans un
//     même fichier, quand deux surlignages du même ouvrage commencent au même emplacement
//     ET au même texte sur au moins vingt caractères, le PLUS RÉCENT (le dernier du
//     fichier, Kindle n'écrit qu'à la fin) l'emporte et l'autre est compté « remplacé ».
//     C'est le fichier qui le dit, pas une ressemblance : la même position et le même
//     début. Une citation déjà en base sous l'ancienne forme n'est JAMAIS touchée — elle
//     est signalée, et c'est à l'utilisateur de la retirer s'il le veut.
//   · LA LIMITE DE L'ÉDITEUR : quand un livre interdit d'en extraire davantage, Kindle
//     écrit à la place du texte une phrase entre chevrons — « <You have reached the
//     clipping limit for this item> ». Ce n'est pas un texte cité : compté à part, jamais
//     importé, et l'ouvrage est nommé.
//   · LA NOTE se rattache au surlignage du même ouvrage dont l'emplacement FINIT là où la
//     note est posée, ce que fait Kindle. Sans surlignage pour la porter, elle est
//     comptée « sans surlignage » et n'entre pas : une note n'est jamais un texte cité.

import { lireOctets, decouper, estUneDate, DEBUT_COMMUN, longueurDuDebutCommun } from "./clippings.ts";
import { createHash } from "node:crypto";

export type Sorte = "surlignage" | "note" | "signet";

/** Les mots qui disent la sorte, pliés : sans accents, en minuscules. Une liste fermée,
 *  et c'est voulu — un mot absent fait une entrée non reconnue, qu'on voit, au lieu d'un
 *  surlignage deviné, qu'on ne voit pas. */
const SORTES: ReadonlyArray<readonly [Sorte, readonly string[]]> = [
  // Le signet d'abord : en espagnol et en portugais, « marcador » est un signet, et un
  // surlignage ne s'y appelle jamais ainsi.
  ["signet", ["bookmark", "signet", "lesezeichen", "marcador", "segnalibro", "bladwijzer", "zakladka"]],
  ["note", ["note", "notiz", "nota", "notitie", "notatka"]],
  ["surlignage", ["highlight", "surlignement", "surlignage", "markierung", "subrayado",
                  "evidenziazione", "destaque", "markering", "zaznaczenie"]],
];

/** Le mot qui annonce un EMPLACEMENT, et celui qui annonce une PAGE. Un nombre que ni
 *  l'un ni l'autre ne précède ne se range nulle part : il n'est pas une position. */
const EMPLACEMENT = ["location", "loc", "emplacement", "position", "posicion", "posizione", "posicao",
                     "positie", "locatie", "pozycja"];
const PAGE = ["page", "seite", "pagina", "pag", "bladzijde", "strona"];

const plie = (s: string) => s.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase();
const mots = (s: string) => plie(s).split(/[^\p{L}]+/u).filter(Boolean);

/** La phrase que Kindle met à la place d'un texte qu'il refuse d'extraire : une seule
 *  ligne, entre chevrons. */
const LIMITE = /^<[^<>\n]+>$/;

export type SurlignageKindle = {
  cle: string;
  ouvrage: string;
  texte: string;
  note: string | null;
  page: string | null;
  /** L'emplacement, « 145-147 » ou « 145 ». */
  emplacement: string | null;
  ajouteLe: string | null;
  rang: number;
};

export type LectureKindle = {
  entrees: number;
  surlignages: SurlignageKindle[];
  signets: number;
  /** Les notes qu'aucun surlignage ne porte. Comptées, jamais importées. */
  notesSansSurlignage: Array<{ ouvrage: string; emplacement: string | null }>;
  /** Les entrées dont Kindle a refusé le texte — la limite de l'éditeur. */
  limites: Array<{ ouvrage: string; rang: number }>;
  /** Les anciennes formes d'un surlignage étendu depuis, avec la clé qu'elles auraient. */
  remplaces: Array<{ cle: string; ouvrage: string; par: string }>;
  /** Les entrées dont la sorte ou la position n'est pas reconnue, par forme. */
  nonReconnues: Array<{ rang: number; meta: string; pourquoi: string }>;
  malformees: number;
  encodage: string;
};

/** La clé d'un surlignage Kindle. Seize octets d'empreinte : de quoi ne jamais se
 *  rencontrer par hasard, et une clé qu'on peut encore lire. */
export function cleKindle(ouvrage: string, debut: string, texte: string): string {
  return createHash("sha256").update(`${ouvrage}\u0000${debut}\u0000${texte}`).digest("hex").slice(0, 32);
}

type Position = { page: string | null; debut: string | null; fin: string | null };

/** Lit la page et l'emplacement dans les champs d'une ligne de métadonnées, DATE EXCLUE.
 *  `null` quand un nombre se présente sans mot pour dire ce qu'il est. */
export function position(meta: string): Position | null {
  const p: Position = { page: null, debut: null, fin: null };
  for (const champ of meta.split("|")) {
    if (estUneDate(champ)) continue;
    // Chaque nombre est rangé selon le DERNIER mot qui le précède dans son champ :
    // « sur la page 12 », « Location 145-147 », « Loc. 1234-36 ».
    const re = /(\d+|\b[ivxlcdm]+\b)(?:\s*[-–]\s*(\d+|[ivxlcdm]+))?/giu;
    let m: RegExpExecArray | null;
    while ((m = re.exec(champ))) {
      const avant = mots(champ.slice(0, m.index));
      const mot = avant[avant.length - 1] ?? "";
      const romain = !/\d/.test(m[1]!);
      // Un mot romain n'est une page que s'il suit le mot « page » : sans cette borne,
      // le « i » d'une phrase ou le « d » d'une date passeraient pour des nombres.
      if (romain && !PAGE.includes(mot)) continue;
      if (EMPLACEMENT.includes(mot)) {
        p.debut = m[1]!;
        // L'ancien format abrège la borne haute : « 1234-36 » veut dire 1234 à 1236.
        let fin = m[2] ?? null;
        if (fin && fin.length < p.debut.length) fin = p.debut.slice(0, p.debut.length - fin.length) + fin;
        p.fin = fin;
      } else if (PAGE.includes(mot)) {
        p.page = m[2] ? `${m[1]}-${m[2]}` : m[1]!;
      } else {
        return null;
      }
    }
  }
  return p;
}

export const sorteDe = (meta: string): Sorte | null => {
  const premier = new Set(mots(meta.split("|")[0] ?? ""));
  for (const [sorte, liste] of SORTES) if (liste.some((m) => premier.has(m))) return sorte;
  return null;
};

export function lireKindle(octets: Buffer | string): LectureKindle {
  const brut = typeof octets === "string" ? Buffer.from(octets, "utf8") : octets;
  const { texte, encodage } = lireOctets(brut);
  const { entrees, malformees } = decouper(texte);

  const nonReconnues: LectureKindle["nonReconnues"] = [];
  const limites: LectureKindle["limites"] = [];
  type Brute = SurlignageKindle & { debut: string; fin: string | null };
  const surl: Brute[] = [];
  const notes: Array<{ ouvrage: string; texte: string; debut: string | null }> = [];
  let signets = 0;

  for (const e of entrees) {
    const sorte = sorteDe(e.meta);
    if (!sorte) {
      nonReconnues.push({ rang: e.rang, meta: e.meta, pourquoi: "sorte non reconnue" });
      continue;
    }
    if (sorte === "signet") { signets++; continue; }
    const pos = position(e.meta);
    if (!pos) {
      nonReconnues.push({ rang: e.rang, meta: e.meta, pourquoi: "un nombre sans mot pour dire ce qu'il est" });
      continue;
    }
    const date = e.meta.split("|").find(estUneDate)?.trim() ?? null;
    if (sorte === "note") {
      if (e.texte) notes.push({ ouvrage: e.titre, texte: e.texte, debut: pos.debut ?? pos.page });
      continue;
    }
    if (!e.texte) {
      nonReconnues.push({ rang: e.rang, meta: e.meta, pourquoi: "un surlignage sans texte" });
      continue;
    }
    if (LIMITE.test(e.texte.trim())) { limites.push({ ouvrage: e.titre, rang: e.rang }); continue; }
    // Sans emplacement, la page sert de début ; sans l'un ni l'autre, le début est vide
    // et l'identité repose sur l'ouvrage et le texte — ce qui reste juste.
    const debut = pos.debut ?? (pos.page ? `p${pos.page}` : "");
    surl.push({
      cle: cleKindle(e.titre, debut, e.texte), ouvrage: e.titre, texte: e.texte, note: null,
      page: pos.page, emplacement: pos.debut ? (pos.fin ? `${pos.debut}-${pos.fin}` : pos.debut) : null,
      ajouteLe: date, rang: e.rang, debut, fin: pos.fin,
    });
  }

  // LE SURLIGNAGE ÉTENDU, et les doublons exacts d'un fichier concaténé : le dernier du
  // fichier l'emporte. On parcourt à rebours, et on garde ce qu'on voit en premier.
  const remplaces: LectureKindle["remplaces"] = [];
  const gardes: Brute[] = [];
  for (let i = surl.length - 1; i >= 0; i--) {
    const s = surl[i]!;
    const plusRecent = gardes.find((g) => g.ouvrage === s.ouvrage && g.debut === s.debut && s.debut !== "" &&
      (g.texte === s.texte || longueurDuDebutCommun(g.texte, s.texte) >= Math.min(DEBUT_COMMUN, s.texte.length)));
    if (plusRecent) {
      if (plusRecent.cle !== s.cle) remplaces.push({ cle: s.cle, ouvrage: s.ouvrage, par: plusRecent.cle });
      continue;
    }
    gardes.push(s);
  }
  gardes.reverse();

  // LA NOTE se pose sur le surlignage qui FINIT là où elle est — c'est ce que fait Kindle.
  const notesSansSurlignage: LectureKindle["notesSansSurlignage"] = [];
  for (const n of notes) {
    const porteur = n.debut === null ? undefined : [...gardes].reverse().find((s) =>
      s.ouvrage === n.ouvrage && ((s.fin ?? s.debut.replace(/^p/, "")) === n.debut));
    if (porteur) porteur.note = porteur.note ? `${porteur.note}\n\n${n.texte}` : n.texte;
    else notesSansSurlignage.push({ ouvrage: n.ouvrage, emplacement: n.debut });
  }

  return {
    entrees: entrees.length,
    surlignages: gardes.map(({ debut: _d, fin: _f, ...s }) => s),
    signets, notesSansSurlignage, limites, remplaces, nonReconnues,
    malformees: malformees.length,
    encodage: encodage.lu,
  };
}
