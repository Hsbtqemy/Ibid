// REN-1 — recenser les styles CSL installés dans Zotero.
//
// Lecture seule, hors processus Zotero, sans réseau : les styles sont des fichiers sur
// le disque, dans le dossier de données de Zotero. Les lire là plutôt que de les
// retélécharger depuis le dépôt de styles, c'est se servir de ceux que l'utilisateur a
// choisis — y compris ceux de son école, de sa revue ou de son directeur, qui ne sont
// pas forcément publics.
//
// Rien n'est écrit, nulle part. Ce module ne sert qu'à répondre à une question que
// seule la machine de l'utilisateur peut trancher : où sont-ils, et lesquels ?

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { Refusable } from "../refus.ts";

/** `format` est la seule chose qui décide vraiment : `note` veut des notes de bas de
 *  page, `author-date` un appel dans le texte, `numeric` un renvoi numéroté. Ce n'est
 *  pas une nuance de présentation — ça change ce que « copier une citation » doit
 *  produire, et donc ce qu'un profil de rendu doit porter. */
export type Style = {
  fichier: string;
  id: string | null;
  titre: string | null;
  format: string | null;
  /** La localisation que le style impose, quand il en impose une. */
  locale: string | null;
  /** `note` ou `in-text` : l'attribut que CSL rend OBLIGATOIRE sur `<style>`, là où
   *  `citation-format` vit dans une catégorie facultative. C'est lui qui décide où la
   *  citation se pose, et il est plus sûr que l'autre. */
  classe: string | null;
};
export type Installation = {
  dossier: string;
  styles: Style[];
  /** Les fichiers de localisation dont `citeproc` a besoin pour rendre en français. */
  locales: string[];
};

/** Les emplacements où Zotero range ses données, par ordre de vraisemblance. Un dossier
 *  personnalisé dans les préférences n'est pas devinable : d'où `--dossier`. */
export function candidats(home = homedir()): string[] {
  return [
    join(home, "Zotero"),
    join(home, "Library", "Application Support", "Zotero"),
    join(home, ".zotero", "zotero"),
  ];
}

const existe = (p: string): boolean => {
  try { return statSync(p).isDirectory(); } catch { return false; }
};

/** Le titre et l'identifiant d'un style, lus sans analyseur XML.
 *
 *  Une expression régulière suffit ici et nulle part ailleurs : on ne cherche qu'à
 *  DÉSIGNER le fichier dans une liste, pas à l'interpréter. Le jour où on rendra
 *  vraiment avec, c'est `citeproc` qui le lira, et lui sait lire du XML. */
export function entete(xml: string): Omit<Style, "fichier"> {
  const info = /<info\b[\s\S]*?<\/info>/i.exec(xml)?.[0] ?? xml.slice(0, 4000);
  // `<title\b` attrapait `<title-short>` : après « title », le tiret est une frontière
  // de mot, et `[^>]*` avalait « -short ». Un style dont le titre court précède le
  // titre rendait alors « Lyonnais</title-short><title>Le Lyonnais-ÉcrituresFR » —
  // affiché tel quel dans la liste, et impossible à désigner. D'où l'exigence d'une
  // espace ou du chevron immédiatement après le nom de la balise.
  const titre = /<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i.exec(info)?.[1]?.trim() ?? null;
  const id = /<id(?:\s[^>]*)?>([\s\S]*?)<\/id>/i.exec(info)?.[1]?.trim() ?? null;
  // `citation-format` vit sur `<category>`, qui apparaît plusieurs fois dans un
  // `<info>` — les autres portent un `field`. On ne prend que celle qui nous concerne.
  const format = /<category\b[^>]*\bcitation-format\s*=\s*"([^"]*)"/i.exec(info)?.[1] ?? null;
  // `default-locale` est sur `<style>`, hors de `<info>` : il faut le chercher ailleurs.
  const locale = /<style\b[^>]*\bdefault-locale\s*=\s*"([^"]*)"/i.exec(xml)?.[1] ?? null;
  const classe = /<style\b[^>]*\bclass\s*=\s*"([^"]*)"/i.exec(xml)?.[1] ?? null;
  return { id, titre, format, locale, classe };
}

/** Ce qu'on trouve dans un dossier de données Zotero. Un dossier absent rend `null`
 *  plutôt qu'une erreur : chercher à trois endroits et n'en trouver aucun est un
 *  résultat, pas une panne. */
export function recenser(dossier: string): Installation | null {
  if (!existe(dossier)) return null;

  const dStyles = join(dossier, "styles");
  const styles: Style[] = [];
  if (existe(dStyles)) {
    for (const f of readdirSync(dStyles).filter((f) => f.endsWith(".csl")).sort()) {
      // Un style illisible ne fait pas échouer le recensement : il se signale par un
      // titre absent, ce qui est plus utile qu'une pile d'appels.
      try {
        styles.push({ fichier: f, ...entete(readFileSync(join(dStyles, f), "utf8")) });
      } catch {
        styles.push({ fichier: f, id: null, titre: null, format: null, locale: null, classe: null });
      }
    }
  }

  // Les localisations ne sont pas toujours dans le dossier de données : Zotero en
  // embarque dans son application. On dit ce qu'on voit, on ne conclut pas.
  const locales: string[] = [];
  for (const sous of ["locale", join("locales", "csl"), "csl"]) {
    const d = join(dossier, sous);
    if (!existe(d)) continue;
    for (const f of readdirSync(d)) if (/^locales-.+\.xml$/i.test(f)) locales.push(join(sous, f));
  }

  return { dossier, styles, locales };
}

/** La première installation trouvée, ou rien. */
export function installation(dossiers = candidats()): Installation | null {
  for (const d of dossiers) {
    const i = recenser(d);
    if (i) return i;
  }
  return null;
}

export class StyleIntrouvable extends Refusable {}

/** Le XML d'un style désigné par le CHEMIN de son fichier, ou `null` si ce n'en est pas
 *  un. Aucune installation de Zotero n'est consultée.
 *
 *  Sans cette porte, `rendre --style` exigeait Zotero pour TOUT rendu en style CSL :
 *  « aucun dossier de données Zotero trouvé » devant un fichier `.csl` qu'on avait sous
 *  la main. Or l'invariant 4 dit que Zotero fait foi pour les MÉTADONNÉES ; il ne dit
 *  rien des styles, qui sont des fichiers publics, échangés par courriel entre
 *  doctorants d'un même laboratoire et distribués par le dépôt CSL.
 *
 *  C'est la convention que `profils.ts` suit déjà — « un profil reçu d'ailleurs se
 *  désigne par le chemin de son fichier ». Les styles ne la suivaient pas.
 *
 *  Reconnu par l'extension ET par l'existence du fichier : un style de Zotero se
 *  désigne aussi par son nom de fichier, « chicago-note-bibliography », et confondre les
 *  deux ferait chercher un fichier dans le dossier courant au lieu du style installé. */
export function styleDuFichier(designation: string): string | null {
  if (!/\.csl$/i.test(designation)) return null;
  try {
    return readFileSync(designation, "utf8");
  } catch {
    // Un chemin qui finit en `.csl` et qu'on ne peut pas lire n'est PAS un style de
    // Zotero : c'est un fichier qu'on a nommé et qui manque, et le dire vaut mieux que
    // d'aller chercher un style installé qui ne s'appelle pas comme ça.
    throw new StyleIntrouvable(
      `« ${designation} » ne se lit pas.\n` +
      "Un chemin qui finit par « .csl » est pris pour un fichier de style ; pour " +
      "désigner un style installé dans Zotero, donner son titre ou son nom sans le " +
      "chemin.");
  }
}

/** Le XML d'un style, désigné par son nom de fichier ou par son titre.
 *
 *  Les deux, parce que les deux servent : le nom de fichier est ce qu'on retape, le
 *  titre est ce qu'on lit dans la liste. Une correspondance ambiguë est refusée plutôt
 *  qu'arbitrée — choisir à la place de l'utilisateur produirait une bibliographie dans
 *  un style qu'il n'a pas demandé, ce qui ne se voit qu'à la relecture du mémoire. */
export function lireStyle(designation: string, i: Installation): string {
  const cherche = designation.toLowerCase().replace(/\.csl$/, "");
  const candidats = i.styles.filter((s) =>
    s.fichier.toLowerCase().replace(/\.csl$/, "") === cherche ||
    (s.titre ?? "").toLowerCase() === cherche);
  if (candidats.length === 0)
    throw new StyleIntrouvable(
      `aucun style « ${designation} » dans ${i.dossier}. Les lister : npm run styles -- --liste`);
  if (candidats.length > 1)
    throw new StyleIntrouvable(
      `« ${designation} » désigne ${candidats.length} styles : ` +
      candidats.map((s) => s.fichier).join(", "));
  // Les deux refus ci-dessus laissent passer exactement un candidat.
  return readFileSync(join(i.dossier, "styles", candidats[0]!.fichier), "utf8");
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const { lecteur, drapeau, refuserLesInconnues } = await import("../modele/entree.ts");
  refuserLesInconnues(args, ["dossier", "liste"],
    "les styles auraient été cherchés ailleurs.");
  const arg = lecteur(args);

  const choisi = arg("dossier");
  const aVoir = choisi ? [choisi] : candidats();
  const trouvees = aVoir.map(recenser).filter((x): x is Installation => x !== null);

  if (!trouvees.length) {
    console.error([
      "Aucun dossier de données Zotero trouvé. Cherché :",
      ...aVoir.map((d) => `  ${d}`),
      "",
      "Le dossier peut avoir été déplacé : Zotero → Paramètres → Avancé → Fichiers et",
      "dossiers → Emplacement du répertoire de données. Puis :",
      "  npm run styles -- --dossier CHEMIN",
    ].join("\n"));
    process.exit(1);
  }

  for (const i of trouvees) {
    console.log(`\n${i.dossier}`);
    console.log(`  styles    ${i.styles.length}`);
    console.log(`  locales   ${i.locales.length}${i.locales.length ? "" : "   — probablement embarquées dans l'application"}`);
    if (drapeau(args, "liste")) {
      console.log("");
      for (const s of i.styles)
        console.log(`    ${s.titre ?? "(illisible)"}\n      ${s.fichier}` +
                    `   [${s.format ?? "format inconnu"}${s.locale ? `, ${s.locale}` : ""}]`);
    }
  }
  if (!drapeau(args, "liste")) console.log("\nLes lister : npm run styles -- --liste");
}
