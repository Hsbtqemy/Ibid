// REN-1 — relire un document, et y retrouver ses citations.
//
// L'autre moitié du plan de cadrage du greffon : « apprendre à écrire un champ, ET à le
// relire ». Un document relu est un document dont on peut extraire les citations — dix
// ans de chapitres deviennent une base, ce qu'aucun gestionnaire de sources ne propose
// parce que leur unité est le document et non la citation.
//
// ─── Un INSTRUMENT, pas un import ────────────────────────────────────────────
//
// Cette commande n'écrit rien : ni en base, ni dans le document. C'est la même posture
// que `relever` pour les liseuses, et pour la même raison — on ne sait pas encore ce
// qu'on trouvera dans les documents réels, et l'importer avant de l'avoir regardé serait
// écrire contre une idée de la donnée plutôt que contre la donnée.
//
// ─── Ce qu'un champ Word oblige à faire ──────────────────────────────────────
//
// Un champ se découpe en quatre temps posés dans le flux des runs, pas en un élément qui
// contiendrait les autres. Son code est souvent RÉPARTI sur plusieurs `<w:instrText>` —
// Word coupe où il veut —, et il faut donc les recoller. Et les champs s'imbriquent : un
// champ peut vivre dans le résultat d'un autre. D'où une PILE, où chaque `begin` ouvre un
// accumulateur et chaque `end` en ferme un ; sans elle, un champ imbriqué ferait attribuer
// son code au champ qui l'entoure.

import { decoder } from "./docx.ts";
import { lireChamp, type ChampLu } from "./champ.ts";
import { lireZip } from "./zip.ts";

/** Les parties d'un document qui portent du texte courant, dans l'ordre où on les lit.
 *
 *  Une citation vit dans le corps, dans une note de bas de page ou dans une note de fin,
 *  et nulle part ailleurs — un en-tête ou un pied de page n'en porte pas. */
const PARTIES = ["word/document.xml", "word/footnotes.xml", "word/endnotes.xml"] as const;

export type Trouvaille = ChampLu & {
  /** La partie du document où le champ a été trouvé : le corps, une note. */
  partie: string;
  /** Son rang dans cette partie, à partir de 1. */
  rang: number;
};

export type Releve = {
  citations: Trouvaille[];
  /** Les champs qui ne sont PAS des citations — table des matières, renvois, numéros de
   *  page. Comptés et non listés : ce n'est pas une anomalie, c'est un document. */
  autresChamps: number;
  /** Les champs qui se donnent pour des citations et qu'on n'a pas su lire. Ceux-là
   *  comptent : un document qui en porte est un document dont on perdrait des citations
   *  sans le savoir. */
  illisibles: number;
  parties: string[];
  /** Ce que le document dit ranger ses citations dans : `Field`, `Bookmark`,
   *  `ReferenceMark`. Lu dans les préférences que Zotero laisse dans les propriétés
   *  personnalisées, et `null` quand il n'y en a pas — ce qui est le cas des documents
   *  que nous produisons, puisque nous ne revendiquons pas de session. */
  modeDeChamp: string | null;
  /** Les signets nommés `ZOTERO_…`. Zotero peut ranger ses citations dans des SIGNETS
   *  plutôt que dans des champs, pour les traitements de texte qui ne savent pas garder
   *  les seconds. Ce relevé ne sait pas les lire — et « 0 citation » sur un document qui
   *  en porte serait le pire des silences. Comptés pour pouvoir le DIRE. */
  signetsZotero: number;
};

// Les signets de Zotero, l'autre façon dont il range ses citations.
const SIGNET_ZOTERO = /<w:bookmarkStart[^>]*w:name="ZOTERO_[^"]*"/g;

/** Le mode de rangement que le document déclare, s'il en déclare un.
 *
 *  Les préférences vivent dans les propriétés personnalisées, sous `ZOTERO_PREF_1`,
 *  `ZOTERO_PREF_2`… — coupées en tranches parce qu'une propriété Word ne porte pas plus
 *  de 255 caractères. Les lire veut dire les RECOLLER dans l'ordre du suffixe : une
 *  tranche lue seule peut couper un attribut en deux. */
export function modeDeChamp(customXml: string): string | null {
  const tranches: Array<[number, string]> = [];
  for (const m of customXml.matchAll(
      /name="ZOTERO_PREF_(\d+)"[^>]*>\s*<vt:lpwstr>([\s\S]*?)<\/vt:lpwstr>/g))
    tranches.push([Number(m[1]), m[2] ?? ""]);
  if (tranches.length === 0) return null;
  const tout = decoder(tranches.sort((a, b) => a[0] - b[0]).map(([, t]) => t).join(""));
  return /<pref\s+name="fieldType"\s+value="([^"]*)"/.exec(tout)?.[1] ?? null;
}

const MORCEAU = new RegExp([
  // Un champ COMPLEXE : quatre temps posés dans le flux des runs.
  '<w:fldChar[^>]*w:fldCharType="(begin|separate|end)"[^>]*/>',
  "<w:instrText[^>]*>([\\s\\S]*?)</w:instrText>",
  // Un champ SIMPLE, dont le code est un attribut. Zotero écrit des champs complexes,
  // mais un convertisseur peut produire celui-ci — et un champ qu'on ne regarde pas est
  // une citation perdue sans un mot.
  '<w:fldSimple[^>]*\\sw:instr="([^"]*)"',
].join("|"), "g");

/** Les codes de champ d'une partie, dans l'ordre, codes recollés et imbrications tenues. */
export function codesDeChamp(xml: string): string[] {
  const sortie: string[] = [];
  // Chaque étage porte SON drapeau. La version d'avant écartait un code déjà vu dans la
  // sortie : deux champs `PAGE` identiques n'en faisaient qu'un, et le compte des champs
  // d'un document en perdait — sans parler du coût quadratique sur un chapitre entier.
  const pile: Array<{ code: string; rendu: boolean }> = [];
  for (const m of xml.matchAll(MORCEAU)) {
    const type = m[1];
    if (type === "begin") { pile.push({ code: "", rendu: false }); continue; }
    if (type === "separate" || type === "end") {
      const haut = type === "end" ? pile.pop() : pile[pile.length - 1];
      if (!haut) continue;
      // `separate` ne ferme rien : il dit que le code est fini et que le résultat
      // commence. Un champ SANS `separate` n'a jamais montré de résultat — Word en
      // produit quand le champ n'a pas encore été calculé —, et son code vaut quand
      // même : c'est `end` qui le relève alors.
      if (!haut.rendu && haut.code.trim()) { sortie.push(haut.code); haut.rendu = true; }
      continue;
    }
    if (m[3] !== undefined) { sortie.push(decoder(m[3])); continue; }
    if (m[2] !== undefined && pile.length) pile[pile.length - 1]!.code += decoder(m[2]);
  }
  return sortie;
}

/** Ce qu'un document porte comme citations. N'écrit rien, nulle part. */
export function relire(octets: Uint8Array): Releve {
  const parts = lireZip(octets);
  const decodeur = new TextDecoder("utf-8");
  const citations: Trouvaille[] = [];
  const parties: string[] = [];
  let autresChamps = 0;
  let illisibles = 0;
  let signetsZotero = 0;
  const prefs = parts.get("docProps/custom.xml");

  for (const partie of PARTIES) {
    const brut = parts.get(partie);
    if (!brut) continue;
    parties.push(partie);
    const xml = decodeur.decode(brut);
    signetsZotero += [...xml.matchAll(SIGNET_ZOTERO)].length;
    let rang = 0;
    for (const code of codesDeChamp(xml)) {
      if (!/^\s*ADDIN\s+ZOTERO_ITEM\b/.test(code)) { autresChamps++; continue; }
      const lu = lireChamp(code);
      // Un champ qui se donne pour une citation et qu'on ne sait pas lire n'est pas un
      // autre champ : c'est une citation perdue, et elle se compte à part.
      if (!lu) { illisibles++; continue; }
      citations.push({ ...lu, partie, rang: ++rang });
    }
  }
  return {
    citations, autresChamps, illisibles, parties, signetsZotero,
    modeDeChamp: prefs ? modeDeChamp(decodeur.decode(prefs)) : null,
  };
}

/** Le relevé, tel qu'on le lit. */
export function rendreReleve(r: Releve, chemin: string): string {
  const l: string[] = [`${chemin}`];
  l.push(`  parties lues : ${r.parties.map((p) => p.replace("word/", "")).join(", ") || "aucune"}`);
  l.push(`  ${r.citations.length} citation(s)` +
         (r.autresChamps ? `, ${r.autresChamps} autre(s) champ(s)` : "") +
         (r.illisibles ? `, ${r.illisibles} CHAMP(S) DE CITATION ILLISIBLE(S)` : ""));

  // Les ouvrages, et non les citations : c'est ce qu'on voudra rapprocher d'une notice.
  const ouvrages = new Map<string, number>();
  for (const c of r.citations)
    for (const i of c.items) {
      const d = i.itemData ?? {};
      const titre = String(d.title ?? d["container-title"] ?? `(sans titre, id ${String(i.id)})`);
      ouvrages.set(titre, (ouvrages.get(titre) ?? 0) + 1);
    }
  if (ouvrages.size) {
    l.push(`  ${ouvrages.size} ouvrage(s) distinct(s) :`);
    for (const [titre, n] of [...ouvrages].sort((a, b) => b[1] - a[1]))
      l.push(`    ${String(n).padStart(3)} × ${titre.length > 68 ? `${titre.slice(0, 67)}…` : titre}`);
  }

  if (r.modeDeChamp && r.modeDeChamp !== "Field")
    l.push(`  ce document déclare ranger ses citations en « ${r.modeDeChamp} » et non en\n` +
           "    champs : ce relevé ne sait lire que les champs.");
  if (r.signetsZotero)
    l.push(`  ${r.signetsZotero} SIGNET(S) « ZOTERO_… » : des citations rangées dans des signets,\n` +
           "    que ce relevé ne sait pas lire. Le compte ci-dessus les ignore.\n" +
           "    Dans Zotero : Préférences du document, « Champs » au lieu de « Signets ».");

  const sansNotice = r.citations.filter((c) => c.items.some((i) => !i.itemData)).length;
  if (sansNotice)
    l.push(`  ${sansNotice} citation(s) sans notice embarquée : le document ne suffirait pas\n` +
           "    à les reconstruire, il faudrait la bibliothèque qui l'a produit.");

  if (r.citations.length) {
    l.push("  dans l'ordre du document :");
    for (const c of r.citations) {
      const i = c.items[0];
      const lieu = i?.locator ? ` ${i.label ?? "page"} ${i.locator}` : "";
      l.push(`    ${c.partie.replace("word/", "").replace(".xml", "").padEnd(9)} ` +
             `note ${String(c.noteIndex).padStart(3)}${lieu}`);
      l.push(`      ${c.texte.length > 88 ? `${c.texte.slice(0, 87)}…` : c.texte}`);
    }
  }
  return l.join("\n");
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { readFileSync } = await import("node:fs");
  const args = process.argv.slice(2);
  const fichiers = args.filter((a) => !a.startsWith("--"));

  if (fichiers.length === 0) {
    console.error(
      "usage : relire DOCUMENT.docx [...] [--json]\n\n" +
      "  Retrouve les citations d'un document Word et rend compte de ce qu'il porte.\n" +
      "  N'écrit RIEN : ni en base, ni dans le document.\n\n" +
      "  Un champ de citation porte la notice entière : un document produit par Zotero,\n" +
      "  ou par nous, se relit donc sans la bibliothèque qui l'a fait.\n\n" +
      "  --json          la même chose en JSON, pour la joindre à une fiche");
    process.exit(2);
  }

  const json = args.includes("--json");
  const rendus: unknown[] = [];
  const morceaux: string[] = [];
  const { ArchiveIllisible } = await import("./zip.ts");
  for (const f of fichiers) {
    let octets: Uint8Array;
    try { octets = readFileSync(f); }
    catch (e) {
      console.error(`${f} ne se lit pas.\n(${(e as Error).message})`);
      process.exit(1);
    }
    try {
      const r = relire(octets);
      // Une archive sans aucune partie de texte n'est pas un document Word : un `.odt`,
      // un `.epub`, un `.xlsx` sont des archives aussi, et rendre « 0 citation » pour
      // l'un d'eux serait exact et muet. Ce qu'on veut dire est autre chose.
      if (r.parties.length === 0) {
        console.error(
          `${f} — cette archive ne porte aucune partie de texte Word.\n` +
          "Un .docx contient « word/document.xml » ; un .odt, un .epub et un .xlsx sont\n" +
          "des archives eux aussi, et ce relevé ne sait pas les lire.");
        process.exit(1);
      }
      rendus.push({ fichier: f, ...r });
      morceaux.push(rendreReleve(r, f));
    } catch (e) {
      // Un fichier qui n'est pas une archive est une donnée de l'utilisateur, pas une
      // panne : il a peut-être tapé le nom d'un `.doc`, qui n'en est pas une.
      if (!(e instanceof ArchiveIllisible)) throw e;
      console.error(`${f} — ${(e as Error).message}`);
      process.exit(1);
    }
  }
  console.log(json ? JSON.stringify(rendus.length === 1 ? rendus[0] : rendus, null, 2)
                   : morceaux.join("\n\n────────────────────────────────────────\n\n"));
}
