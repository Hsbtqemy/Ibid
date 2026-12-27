// IMP-1 — le carnet de notes de l'APPLI Kindle, exporté en HTML ou en CSV.
//
// L'appli Kindle (téléphone, tablette, ordinateur) n'écrit pas de `My Clippings.txt` : ses
// surlignages vivent dans le compte Amazon. Ce qu'on peut en sortir, c'est l'export du
// carnet — « Exporter le carnet de notes » dans l'appli, qui l'envoie par courriel en
// HTML, et selon les versions un CSV à côté. Un livre par fichier.
//
// ─── Ce qui a été tranché le 13 décembre, sans fichier réel ─────────────────────
//
// Comme pour `kindle.ts`, la machine de l'auteur était éteinte : tout repose sur la forme
// PUBLIQUE de l'export, telle que des outils tiers la lisent depuis des années, et chaque
// supposition échoue BRUYAMMENT. Une ligne dont la sorte ou la position n'est pas
// reconnue est comptée et nommée, jamais devinée.
//
//   · LE HTML n'est pas un document bien formé — d'anciennes versions fermaient un `div`
//     par un `</h3>`. On ne le parcourt donc pas comme un arbre : on repère les éléments
//     par leur CLASSE (`bookTitle`, `authors`, `sectionHeading`, `noteHeading`,
//     `noteText`), dans l'ordre du fichier, et chacun s'arrête à la première fermeture de
//     bloc ou au prochain élément repéré.
//   · L'EN-TÊTE d'une entrée s'écrit « Highlight (yellow) - Page 12 · Location 145 », ou
//     « Highlight (yellow) - Chapitre 3 > Location 145 » quand l'appli nomme la section.
//     La sorte se lit avant le premier « - », avec les mots de `kindle.ts` ; la position
//     après le dernier « > », champ par champ, avec la même lecture que le
//     `My Clippings.txt`. Un nombre sans mot pour dire ce qu'il est fait une entrée non
//     reconnue.
//   · L'IDENTITÉ est celle de `kindle.ts` : l'ouvrage, le début de l'emplacement, le texte.
//     C'est voulu. Le carnet et le `My Clippings.txt` décrivent le MÊME compte Amazon ; ils
//     sont rangés sous le même appareil, `kindle`, et un surlignage déjà recueilli par la
//     liseuse est reconnu au lieu d'être doublé — QUAND les deux écrivent l'ouvrage de la
//     même façon, ce qu'on ne saura que sur de vrais fichiers. Sinon, deux citations : le
//     sens sûr de l'erreur, jamais un écrasement.
//   · LA NOTE se pose sur le surlignage du même ouvrage qui porte le MÊME emplacement,
//     qu'il la suive ou la précède : le premier vrai carnet (appli Kindle sur Mac,
//     décembre 2026) mettait la note AVANT son surlignage, les deux à l'emplacement 347.
//     À défaut, sur le surlignage qui la précède immédiatement ; sans lui, elle est
//     comptée et n'entre pas — une note n'est jamais un texte cité.
//   · LE TEXTE est celui que le HTML porte, entités décodées. Les blancs du source HTML
//     n'ont pas de sens (le navigateur les replie) : ils sont repliés de même, et un
//     `<br>` devient un saut de ligne. Rien d'autre n'est touché.

import { lireOctets } from "./clippings.ts";
import { sorteDe, position, cleKindle } from "./kindle.ts";
import type { Surlignage } from "./liseuse.ts";

export type LectureCarnet = {
  format: "html" | "csv";
  encodage: string;
  /** Les en-têtes d'entrée (HTML) ou les lignes de données (CSV) vus. */
  entrees: number;
  surlignages: Surlignage[];
  signets: number;
  notesSansSurlignage: number;
  nonReconnues: Array<{ rang: number; meta: string; pourquoi: string }>;
  ouvrages: string[];
};

/** Ce qui ressemble à un carnet exporté — à distinguer d'un `My Clippings.txt`. */
export function formeDuCarnet(texte: string): "html" | "csv" | null {
  const debut = texte.replace(/^﻿/, "").trimStart();
  if (/^</.test(debut) && /class\s*=\s*["']?(noteHeading|bookTitle|noteText)\b/i.test(texte)) return "html";
  // Le séparateur de dix signes égal est la signature du `My Clippings.txt` : s'il est là,
  // ce n'est pas un carnet, même si la première ligne commence par un guillemet.
  if (/^={10}\s*$/m.test(texte)) return null;
  if (/^"/.test(debut) && lignesCsv(debut).some((l) => l.length >= 4)) return "csv";
  return null;
}

// ─── HTML ────────────────────────────────────────────────────────────────────

const CLASSES = ["bookTitle", "authors", "sectionHeading", "noteHeading", "noteText"] as const;
type Classe = (typeof CLASSES)[number];

const OUVRANT = new RegExp(
  `<([a-z][a-z0-9]*)\\b[^>]*\\bclass\\s*=\\s*["']?(${CLASSES.join("|")})\\b[^>]*>`, "gi");
/** La fin d'un élément : une fermeture de BLOC. Un `</span>` n'en est pas une — l'en-tête
 *  porte la couleur dans un `span`. */
const FIN = /<\/(div|h[1-6]|p|td|li)\s*>/i;

const ENTITES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  laquo: "«", raquo: "»", hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘",
  rdquo: "”", ldquo: "“", middot: "·",
};

export function decoderEntites(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : tout;
    }
    return ENTITES[e.toLowerCase()] ?? tout;
  });
}

/** Le texte d'un fragment HTML, tel qu'un navigateur l'afficherait. */
export function texteDuHtml(fragment: string): string {
  return decoderEntites(
    fragment.replace(/\s+/g, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, ""))
    .split("\n").map((l) => l.trim()).join("\n").trim();
}

function elements(html: string): Array<{ classe: Classe; texte: string }> {
  const trouves: Array<{ classe: Classe; debut: number; fin: number }> = [];
  let m: RegExpExecArray | null;
  OUVRANT.lastIndex = 0;
  while ((m = OUVRANT.exec(html))) {
    const classe = CLASSES.find((c) => c.toLowerCase() === m![2]!.toLowerCase())!;
    trouves.push({ classe, debut: m.index, fin: m.index + m[0].length });
  }
  return trouves.map((t, i) => {
    let corps = html.slice(t.fin, trouves[i + 1]?.debut ?? html.length);
    const f = FIN.exec(corps);
    if (f) corps = corps.slice(0, f.index);
    return { classe: t.classe, texte: texteDuHtml(corps) };
  });
}

/** Où finit la sorte dans un en-tête : au premier « - » entouré de blancs, et sinon au
 *  premier « | » ou « · ». Sans ce repli, un en-tête écrit « Highlight (yellow) | Location
 *  145 » gardait sa sorte mais perdait sa position en silence — et avec elle l'identité
 *  qui le fait reconnaître du `My Clippings.txt`. */
function finDeSorte(entete: string): number {
  const tiret = entete.search(/\s[-–]\s/);
  return tiret >= 0 ? tiret : entete.search(/\s[|·]\s/);
}

/** « Highlight (yellow) - Chapitre 3 > Page 12 · Location 145 » → sorte et position. */
export function lireEnTete(entete: string): { sorte: ReturnType<typeof sorteDe>; champs: string } {
  const i = finDeSorte(entete);
  const sorteTexte = i < 0 ? entete : entete.slice(0, i);
  let reste = i < 0 ? "" : entete.slice(i + 3);
  const chevron = reste.lastIndexOf(">");
  if (chevron >= 0) reste = reste.slice(chevron + 1);
  return { sorte: sorteDe(sorteTexte), champs: reste.split(/[·|]/).map((c) => c.trim()).join(" | ") };
}

// ─── l'assemblage commun aux deux formes ─────────────────────────────────────

type Ligne = { rang: number; ouvrage: string; auteur: string | null; entete: string; sorte: string; position: string; texte: string };

function assembler(lignes: Ligne[], format: LectureCarnet["format"], encodage: string): LectureCarnet {
  const r: LectureCarnet = {
    format, encodage, entrees: lignes.length, surlignages: [], signets: 0, notesSansSurlignage: 0,
    nonReconnues: [], ouvrages: [],
  };
  let precedent: Surlignage | null = null;
  const parCle = new Map<string, Surlignage>();
  const notes: { ouvrage: string; emplacement: string | null; page: string | null;
                 texte: string; precedent: Surlignage | null }[] = [];
  for (const l of lignes) {
    const sorte = sorteDe(l.sorte);
    if (!sorte) {
      r.nonReconnues.push({ rang: l.rang, meta: l.entete, pourquoi: "sorte non reconnue" });
      precedent = null;
      continue;
    }
    if (sorte === "signet") { r.signets++; continue; }
    const pos = position(l.position);
    if (!pos) {
      r.nonReconnues.push({ rang: l.rang, meta: l.entete, pourquoi: "un nombre sans mot pour dire ce qu'il est" });
      precedent = null;
      continue;
    }
    if (sorte === "note") {
      if (!l.texte) continue;
      // Posée à la fin : le surlignage de même emplacement peut venir APRÈS elle.
      notes.push({ ouvrage: l.ouvrage, emplacement: pos.debut ?? null, page: pos.page ?? null,
                   texte: l.texte,
                   precedent: precedent && precedent.ouvrage === l.ouvrage ? precedent : null });
      continue;
    }
    if (!l.texte) {
      r.nonReconnues.push({ rang: l.rang, meta: l.entete, pourquoi: "un surlignage sans texte" });
      precedent = null;
      continue;
    }
    const debut = pos.debut ?? (pos.page ? `p${pos.page}` : "");
    const s: Surlignage = {
      cle: cleKindle(l.ouvrage, debut, l.texte), ouvrage: l.ouvrage, auteur: l.auteur, texte: l.texte, note: null,
      langue: null, page: pos.page, emplacement: pos.debut, position: null, ajouteLe: null,
    };
    // Le même surlignage deux fois dans un fichier : le dernier l'emporte, comme Kindle.
    parCle.delete(s.cle);
    parCle.set(s.cle, s);
    precedent = s;
    if (!r.ouvrages.includes(l.ouvrage)) r.ouvrages.push(l.ouvrage);
  }
  r.surlignages = [...parCle.values()];
  for (const n of notes) {
    const memeLieu = r.surlignages.find((s) => s.ouvrage === n.ouvrage &&
      (n.emplacement !== null ? s.emplacement === n.emplacement
                              : n.page !== null && s.emplacement === null && s.page === n.page));
    const cible = memeLieu ?? n.precedent;
    if (cible) cible.note = cible.note ? `${cible.note}\n\n${n.texte}` : n.texte;
    else r.notesSansSurlignage++;
  }
  return r;
}

const nommer = (titre: string, auteurs: string) =>
  auteurs ? `${titre} (${auteurs})` : titre;

function lireHtml(texte: string, encodage: string): LectureCarnet {
  let titre = "", auteurs = "";
  const lignes: Ligne[] = [];
  let entete: string | null = null;
  let rang = 0;
  for (const e of elements(texte)) {
    if (e.classe === "bookTitle") { titre = e.texte; auteurs = ""; continue; }
    if (e.classe === "authors") { auteurs = e.texte; continue; }
    if (e.classe === "sectionHeading") continue;
    if (e.classe === "noteHeading") {
      // Un en-tête sans texte qui le suit est un signet, ou une entrée vide : on le pousse
      // quand même, la sorte en décidera.
      if (entete !== null) pousser("");
      entete = e.texte;
      rang++;
      continue;
    }
    if (entete === null) continue;
    pousser(e.texte);
  }
  if (entete !== null) pousser("");
  return assembler(lignes, "html", encodage);

  function pousser(corps: string) {
    const { champs } = lireEnTete(entete!);
    const i = finDeSorte(entete!);
    lignes.push({ rang, ouvrage: nommer(titre || "(sans titre)", auteurs), auteur: auteurs || null, entete: entete!,
                  sorte: i < 0 ? entete! : entete!.slice(0, i), position: champs, texte: corps });
    entete = null;
  }
}

// ─── CSV ─────────────────────────────────────────────────────────────────────

/** RFC 4180, sans plus : guillemets doublés, retours à la ligne dans un champ cité. */
export function lignesCsv(texte: string): string[][] {
  const lignes: string[][] = [];
  let ligne: string[] = [], champ = "", cite = false, i = 0;
  while (i < texte.length) {
    const c = texte[i]!;
    if (cite) {
      if (c === '"' && texte[i + 1] === '"') { champ += '"'; i += 2; continue; }
      if (c === '"') { cite = false; i++; continue; }
      champ += c; i++; continue;
    }
    if (c === '"') { cite = true; i++; continue; }
    if (c === ",") { ligne.push(champ); champ = ""; i++; continue; }
    if (c === "\r" || c === "\n") {
      ligne.push(champ); champ = "";
      lignes.push(ligne); ligne = [];
      i += c === "\r" && texte[i + 1] === "\n" ? 2 : 1;
      continue;
    }
    champ += c; i++;
  }
  if (champ || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  return lignes;
}

/** Le mot qui précède l'auteur dans l'en-tête du CSV, dans les langues de l'appli. */
const PAR = /^(by|par|de|von|di|door|por|przez)\s+/i;

function lireCsv(texte: string, encodage: string): LectureCarnet {
  const toutes = lignesCsv(texte);
  // La ligne des noms de colonnes : quatre champs au moins, dont DEUX remplis au moins.
  // L'export peut compléter chaque ligne d'en-tête à quatre colonnes vides —
  // « "Your Kindle Notes For:","","","" » — et le premier jet, qui ne comptait que les
  // champs, prenait alors la toute première ligne pour les noms de colonnes : l'ouvrage
  // devenait « (sans titre) » et le titre, l'auteur et le lien, des entrées non reconnues.
  const iEntete = toutes.findIndex((l) => l.length >= 4 && l.filter((c) => c.trim()).length >= 2);
  // L'en-tête du fichier : « Your Kindle Notes For: », le titre, « by Auteur », puis un
  // lien et des tirets. On prend les deux lignes qui suivent la première — leurs champs
  // REMPLIS seulement, pour que les colonnes vides n'y ajoutent pas de virgules.
  const tete = toutes.slice(0, iEntete < 0 ? 0 : iEntete)
    .map((l) => l.filter((c) => c.trim()).join(",").trim())
    .filter((l) => l && !/^-+$/.test(l) && !/^https?:/i.test(l));
  const titre = tete[1] ?? "(sans titre)";
  const auteurs = tete[2] && PAR.test(tete[2]) ? tete[2].replace(PAR, "").trim() : "";
  const ouvrage = nommer(titre, auteurs);
  const lignes: Ligne[] = [];
  if (iEntete >= 0) {
    toutes.slice(iEntete + 1).forEach((l, n) => {
      if (l.every((c) => !c.trim())) return;
      const [sorte = "", pos = "", , texteCite = ""] = l;
      lignes.push({ rang: n + 1, ouvrage, auteur: auteurs || null, entete: `${sorte} | ${pos}`, sorte,
                    position: pos.split(/[·|]/).join(" | "), texte: texteCite.trim() });
    });
  }
  return assembler(lignes, "csv", encodage);
}

export function lireCarnetKindle(octets: Buffer | string): LectureCarnet {
  const brut = typeof octets === "string" ? Buffer.from(octets, "utf8") : octets;
  const { texte, encodage } = lireOctets(brut);
  const forme = formeDuCarnet(texte);
  if (forme === "csv") return lireCsv(texte, encodage.lu);
  return lireHtml(texte, encodage.lu);
}
